const axios = require("axios");
const DailySummary = require("../models/DailySummary");
const Alert = require("../models/Alert");
const transporter = require("../utils/nodemailer");
const { getVietnamDate } = require("../utils/utils");
const { createCircuitBreaker } = require("../config/circuitBreaker");
const { retryAxios } = require("../config/retryConfig");
const {
  getCachedOrFetch,
  invalidateCache,
  CACHE_TTL,
} = require("../config/cacheManager");

const API_KEY = process.env.OPENWEATHERMAP_API_KEY;
const WEATHERAPI_KEY = process.env.WEATHERAPI_KEY;
const mailID = process.env.MAIL_ID;

const weatherCircuitBreaker = createCircuitBreaker(fetchWeatherDataCore, {
  name: "OpenWeatherMapAPI",
  timeout: 15000,
  volumeThreshold: 5,
  errorThresholdPercentage: 70,
});

const weatherAPICircuitBreaker = createCircuitBreaker(fetchWeatherAPICore, {
  name: "WeatherAPIService",
  timeout: 15000,
  volumeThreshold: 5,
  errorThresholdPercentage: 70,
});
async function fetchWeatherDataCore(city) {
  try {
    const response = await retryAxios.get(
      `http://api.openweathermap.org/data/2.5/weather?q=${city}&appid=${API_KEY}&units=metric`
    );
    return response.data;
  } catch (error) {
    if (error.response) {
      const status = error.response.status;
      if (status === 404) {
        return { error: "CITY_NOT_FOUND", city, status: 404 };
      } else if (status === 401) {
        return { error: "INVALID_API_KEY", status: 401 };
      } else if (status === 429) {
        throw new Error(
          "Rate limit exceeded - too many requests to OpenWeatherMap API"
        );
      } else {
        throw new Error(
          `OpenWeatherMap API error (${status}): ${error.message}`
        );
      }
    }
    throw error;
  }
}
exports.fetchWeatherDataCore = fetchWeatherDataCore;

async function fetchWeatherAPICore(city) {
  try {
    const response = await retryAxios.get(
      `http://api.weatherapi.com/v1/current.json?key=${WEATHERAPI_KEY}&q=${city}&aqi=no`
    );

    const data = response.data;
    const transformed = {
      name: data.location.name,
      sys: {
        country: data.location.country,
        sunrise: Math.floor(new Date().setHours(6, 0, 0, 0) / 1000),
        sunset: Math.floor(new Date().setHours(18, 0, 0, 0) / 1000),
      },
      main: {
        temp: data.current.temp_c,
        feels_like: data.current.feelslike_c,
        temp_min: data.current.temp_c - 2,
        temp_max: data.current.temp_c + 2,
        pressure: data.current.pressure_mb,
        humidity: data.current.humidity,
      },
      wind: {
        speed: data.current.wind_kph / 3.6,
        deg: data.current.wind_degree,
      },
      weather: [
        {
          main: data.current.condition.text,
          description: data.current.condition.text.toLowerCase(),
          icon: "01d",
        },
      ],
      clouds: { all: data.current.cloud },
      visibility: data.current.vis_km * 1000,
      dt: data.current.last_updated_epoch,
      timezone: data.location.tz_id,
      _source: "weatherapi.com",
    };

    return transformed;
  } catch (error) {
    if (error.response) {
      const status = error.response.status;
      if (status === 404 || status === 400) {
        return { error: "CITY_NOT_FOUND", city, status };
      } else if (status === 401 || status === 403) {
        return { error: "INVALID_API_KEY", status };
      } else if (status === 429) {
        throw new Error(
          "Rate limit exceeded - too many requests to WeatherAPI"
        );
      }
    }
    throw error;
  }
}
exports.fetchWeatherAPICore = fetchWeatherAPICore;

async function fetchWeatherDataFromWeatherAPI(city) {
  try {
    const data = await weatherAPICircuitBreaker.fire(city);

    if (data?.error === "CITY_NOT_FOUND") {
      throw new Error(`City "${city}" not found in WeatherAPI`);
    }
    if (data?.error === "INVALID_API_KEY") {
      throw new Error("Invalid WeatherAPI key");
    }

    return data;
  } catch (error) {
    if (error.message && error.message.includes("Breaker is open")) {
      throw new Error("WeatherAPI Service Unavailable (Circuit Open)");
    }
    throw error;
  }
}

exports.fetchWeatherData = async (city) => {
  const normalizedCity = city.toLowerCase().trim();
  const cacheKey = `weather:${normalizedCity}`;

  return await getCachedOrFetch(
    cacheKey,
    async () => {
      try {
        const data = await weatherCircuitBreaker.fire(city);

        if (data?.error === "CITY_NOT_FOUND") {
          console.log(`[Fallback] Trying WeatherAPI for "${city}"`);
          return await fetchWeatherDataFromWeatherAPI(city);
        }
        if (data?.error === "INVALID_API_KEY") {
          throw new Error("Invalid API key");
        }

        return data;
      } catch (error) {
        if (error.message && error.message.includes("Breaker is open")) {
          console.log(`[Fallback] Circuit open, trying WeatherAPI`);
          try {
            return await fetchWeatherDataFromWeatherAPI(city);
          } catch (fallbackError) {
            if (fallbackError.message?.includes("Breaker is open")) {
              throw new Error("All weather services temporarily unavailable");
            }
            throw fallbackError;
          }
        }
        throw error;
      }
    },
    CACHE_TTL.WEATHER
  );
};

async function sendEmail(mailOptions) {
  if (!mailID) {
    console.warn("Email not configured");
    return { response: "Email disabled" };
  }

  try {
    const info = await transporter.sendMail(mailOptions);
    return info;
  } catch (error) {
    console.error(`Failed to send email: ${error.message}`);
    return { response: "Email failed", error: error.message };
  }
}

exports.checkAlertsAndNotify = async (city, temperature, userId = null) => {
  try {
    // Find alerts for this city and temperature
    const query = { city, threshold: { $lte: temperature } };
    if (userId) {
      query.userId = userId;
    }
    const alerts = await Alert.find(query);

    for (const alert of alerts) {
      const mailOptions = {
        from: mailID,
        to: alert.email,
        subject: "Weather Alert",
        text: `The temperature in ${city} has exceeded your set threshold of ${alert.threshold}°C. Current temperature: ${temperature}°C.`,
        html: `
          <h2>Weather Alert</h2>
          <p>The temperature in <strong>${city}</strong> has exceeded your threshold.</p>
          <ul>
            <li><strong>Your threshold:</strong> ${alert.threshold}°C</li>
            <li><strong>Current temperature:</strong> ${temperature}°C</li>
            <li><strong>Time:</strong> ${new Date().toLocaleString()}</li>
          </ul>
          `,
      };

      try {
        await sendEmail(mailOptions);

        // Delete the alert after successful email delivery
        await Alert.findByIdAndDelete(alert._id);
      } catch (error) {
        console.log("Error sending email:", error.message);
      }
    }
  } catch (error) {
    console.error(`Error in checkAlertsAndNotify for ${city}:`, error.message);
  }
};

exports.calculateDailySummary = async (city, userId = null) => {
  const today = getVietnamDate();

  try {
    const weatherData = await exports.fetchWeatherData(city);
    if (!weatherData) return;

    await exports.checkAlertsAndNotify(city, weatherData.main.temp, userId);

    const currentCondition = weatherData.weather[0].main;
    const temp = weatherData.main.temp;
    const humidity = weatherData.main.humidity;
    const windSpeed = weatherData.wind.speed;

    const query = { city, date: today, userId: userId };

    const result = await DailySummary.findOneAndUpdate(
      query,
      [
        {
          $set: {
            dataPointsCount: {
              $add: [{ $ifNull: ["$dataPointsCount", 0] }, 1],
            },
            maxTemp: {
              $max: [{ $ifNull: ["$maxTemp", temp] }, temp],
            },
            minTemp: {
              $min: [{ $ifNull: ["$minTemp", temp] }, temp],
            },
            avgTemp: {
              $divide: [
                {
                  $add: [
                    {
                      $multiply: [
                        { $ifNull: ["$avgTemp", temp] },
                        { $ifNull: ["$dataPointsCount", 0] },
                      ],
                    },
                    temp,
                  ],
                },
                { $add: [{ $ifNull: ["$dataPointsCount", 0] }, 1] },
              ],
            },

            avgHumidity: {
              $divide: [
                {
                  $add: [
                    {
                      $multiply: [
                        { $ifNull: ["$avgHumidity", humidity] },
                        { $ifNull: ["$dataPointsCount", 0] },
                      ],
                    },
                    humidity,
                  ],
                },
                { $add: [{ $ifNull: ["$dataPointsCount", 0] }, 1] },
              ],
            },

            avgWindSpeed: {
              $divide: [
                {
                  $add: [
                    {
                      $multiply: [
                        { $ifNull: ["$avgWindSpeed", windSpeed] },
                        { $ifNull: ["$dataPointsCount", 0] },
                      ],
                    },
                    windSpeed,
                  ],
                },
                { $add: [{ $ifNull: ["$dataPointsCount", 0] }, 1] },
              ],
            },
            weatherConditions: {
              $mergeObjects: [
                { $ifNull: ["$weatherConditions", {}] },
                {
                  [currentCondition]: {
                    $add: [
                      {
                        $ifNull: [`$weatherConditions.${currentCondition}`, 0],
                      },
                      1,
                    ],
                  },
                },
              ],
            },
          },
        },
      ],
      {
        new: true,
        upsert: true,
        setDefaultsOnInsert: true,
      }
    );

    if (result?.weatherConditions) {
      let maxCount = 0;
      let dominantCondition = "";

      for (const [condition, count] of Object.entries(result.weatherConditions)) {
        if (count > maxCount) {
          maxCount = count;
          dominantCondition = condition;
        }
      }

      if (dominantCondition && result.dominantCondition !== dominantCondition) {
        await DailySummary.updateOne(
          { _id: result._id },
          { $set: { dominantCondition } }
        );
      }
    }
  } catch (error) {
    console.error(`Failed to calculate summary for ${city}:`, error.message);
  }
};

exports.getCircuitBreakerStats = () => {
  return {
    openWeatherMap: {
      state: weatherCircuitBreaker.opened
        ? "OPEN"
        : weatherCircuitBreaker.halfOpen
          ? "HALF_OPEN"
          : "CLOSED",
      stats: weatherCircuitBreaker.stats,
    },
    weatherAPI: {
      state: weatherAPICircuitBreaker.opened
        ? "OPEN"
        : weatherAPICircuitBreaker.halfOpen
          ? "HALF_OPEN"
          : "CLOSED",
      stats: weatherAPICircuitBreaker.stats,
    },
  };
};

exports.getCacheStats = async () => {
  const { getCacheMetrics, getCacheSize } = require("../config/cacheManager");
  const { isRedisAvailable } = require("../config/redis");

  if (!isRedisAvailable()) {
    return {
      hitRate: "Redis unavailable",
      cacheSize: 0,
      status: "DOWN",
    };
  }

  const metrics = getCacheMetrics();
  const actualSize = await getCacheSize();

  return {
    hitRate: metrics.hitRate,
    cacheSize: actualSize,
    hits: metrics.hits,
    misses: metrics.misses,
    sets: metrics.sets,
    totalRequests: metrics.totalRequests,
    status: "UP",
  };
};
