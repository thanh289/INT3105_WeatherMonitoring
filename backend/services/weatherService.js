const axios = require("axios");
const DailySummary = require("../models/DailySummary");
const Alert = require("../models/Alert");
const transporter = require("../utils/nodemailer");
const { getVietnamDate, canonicalCityKey } = require("../utils/utils");
const { createCircuitBreaker } = require("../config/circuitBreaker");
const { retryAxios } = require("../config/retryConfig");
const cacheManager = require("../config/cacheManager");

const API_KEY = process.env.OPENWEATHERMAP_API_KEY;
const WEATHERAPI_KEY = process.env.WEATHERAPI_KEY;
const mailID = process.env.MAIL_ID;

const weatherCircuitBreaker = createCircuitBreaker(fetchWeatherDataCore, {
  name: "OpenWeatherMapAPI",
  timeout: 15000,
  volumeThreshold: 10,
  errorThresholdPercentage: 70,
});

const weatherAPICircuitBreaker = createCircuitBreaker(fetchWeatherAPICore, {
  name: "WeatherAPIService",
  timeout: 15000,
  volumeThreshold: 10,
  errorThresholdPercentage: 70,
});

async function fetchWeatherDataCore(city) {
  try {
    const response = await retryAxios.get(
      `https://api.openweathermap.org/data/2.5/weather?q=${city}&appid=${API_KEY}&units=metric`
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

/**
 * @description Core function to fetch weather data from WeatherAPI.com (fallback)
 */
async function fetchWeatherAPICore(city) {
  if (!WEATHERAPI_KEY) {
    throw new Error("WEATHERAPI_KEY not configured");
  }

  try {
    const response = await retryAxios.get(
      `https://api.weatherapi.com/v1/current.json?key=${WEATHERAPI_KEY}&q=${city}`
    );

    const data = response.data;
    return {
      coord: { lon: data.location.lon, lat: data.location.lat },
      weather: [{ main: data.current.condition.text, description: data.current.condition.text }],
      main: {
        temp: data.current.temp_c,
        feels_like: data.current.feelslike_c,
        temp_min: data.current.temp_c,
        temp_max: data.current.temp_c,
        pressure: data.current.pressure_mb,
        humidity: data.current.humidity,
      },
      wind: { speed: data.current.wind_kph / 3.6 },
      clouds: { all: data.current.cloud },
      dt: data.location.localtime_epoch,
      sys: { country: data.location.country },
      name: data.location.name,
      _source: "WeatherAPI.com"
    };
  } catch (error) {
    if (error.response) {
      const status = error.response.status;
      if (status === 404 || status === 400) {
        return { error: "CITY_NOT_FOUND", city, status };
      } else if (status === 401 || status === 403) {
        return { error: "INVALID_API_KEY", status };
      }
    }
    throw error;
  }
};
exports.fetchWeatherAPICore = fetchWeatherAPICore;

exports.fetchWeatherData = async (city) => {
  const keyCity = canonicalCityKey(String(city));

  try {
    const data = await cacheManager.getCachedOrFetch(keyCity, async () => {
      try {
        const apiData = await weatherCircuitBreaker.fire(city);

        if (apiData?.error === "CITY_NOT_FOUND") {
          throw new Error(`City "${city}" not found in OpenWeatherMap`);
        }
        if (apiData?.error === "INVALID_API_KEY") {
          throw new Error("Invalid API key");
        }

        return apiData;
      } catch (primaryError) {
        if (primaryError.message && primaryError.message.includes("Breaker is open")) {
          try {
            const fallbackData = await weatherAPICircuitBreaker.fire(city);

            if (fallbackData?.error === "CITY_NOT_FOUND") {
              throw new Error(`City "${city}" not found in fallback API`);
            }
            if (fallbackData?.error === "INVALID_API_KEY") {
              throw new Error("Fallback API key invalid");
            }

            return fallbackData;
          } catch (fallbackError) {
            throw primaryError;
          }
        }
        throw primaryError;
      }
    });

    return data;
  } catch (error) {
    if (error.message && error.message.includes("Breaker is open")) {
      const cachedData = await cacheManager.getFromCache(keyCity);
      if (cachedData) {
        cachedData._circuit_breaker_fallback = true;
        return cachedData;
      }

      throw new Error("Service Unavailable (All APIs Down, No Cache Available)");
    }

    throw error;
  }
};

exports.getCacheStats = () => {
  try {
    const cacheManager = require("../config/cacheManager");
    return cacheManager.getCacheMetrics();
  } catch (e) {
    return { hitRate: "N/A", cacheSize: 0 };
  }
};

async function sendEmail(mailOptions) {
  if (!mailID || mailID === "") {
    return { response: "Email disabled" };
  }

  try {
    const info = await transporter.sendMail(mailOptions);
    return info;
  } catch (error) {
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

      const result = await sendEmail(mailOptions);

      if (result && !result.error) {
        await Alert.findByIdAndDelete(alert._id);
      }
    }
  } catch (error) {
  }
};

exports.calculateDailySummary = async (city, userId = null) => {
  const today = getVietnamDate();

  try {
    const weatherData = await exports.fetchWeatherData(city);
    if (!weatherData) return;

    // Check alerts for all users with this city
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
            // Increment data points count
            dataPointsCount: {
              $add: [{ $ifNull: ["$dataPointsCount", 0] }, 1],
            },

            // Update max/min temps
            maxTemp: {
              $max: [{ $ifNull: ["$maxTemp", temp] }, temp],
            },
            minTemp: {
              $min: [{ $ifNull: ["$minTemp", temp] }, temp],
            },

            // Calculate running averages using MongoDB aggregation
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

            // Update weather condition count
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

    // Calculate dominant condition from the atomically updated document
    if (result && result.weatherConditions) {
      let maxCount = 0;
      let dominantCondition = "";

      for (const [condition, count] of Object.entries(
        result.weatherConditions
      )) {
        if (count > maxCount) {
          maxCount = count;
          dominantCondition = condition;
        }
      }

      // Only update if dominant condition changed
      if (dominantCondition && result.dominantCondition !== dominantCondition) {
        await DailySummary.updateOne(
          { _id: result._id },
          { $set: { dominantCondition } }
        );
      }
    }
  } catch (error) {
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
