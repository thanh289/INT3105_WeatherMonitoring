const axios = require("axios");
const DailySummary = require("../models/DailySummary");
const Alert = require("../models/Alert");
const transporter = require("../utils/nodemailer");
const { getVietnamDate } = require("../utils/utils");
const { createCircuitBreaker } = require("../config/circuitBreaker");
const { retryAxios } = require("../config/retryConfig");

const API_KEY = process.env.OPENWEATHERMAP_API_KEY;
const WEATHERAPI_KEY = process.env.WEATHERAPI_KEY;
const mailID = process.env.MAIL_ID;

const weatherCircuitBreaker = createCircuitBreaker(fetchWeatherDataCore, {
  name: "OpenWeatherMapAPI",
  timeout: 15000,
  volumeThreshold: 10,  // Increased from 3 to 10 to handle traffic spikes
  errorThresholdPercentage: 70,
});

const emailCircuitBreaker = createCircuitBreaker(sendEmailCore, {
  timeout: 10000,
  errorThresholdPercentage: 60,
  resetTimeout: 60000,
  rollingCountTimeout: 120000,
  volumeThreshold: 5,  // Increased from 2 to 5
  name: "EmailService",
});

const weatherAPICircuitBreaker = createCircuitBreaker(fetchWeatherAPICore, {
  name: "WeatherAPIService",
  timeout: 15000,
  volumeThreshold: 10,  // Increased from 3 to 10
  errorThresholdPercentage: 70,
});

/**
 * @description Core function to fetch weather data with city.
 * Will be wrapped by circuit breaker, and use retryAxios instead for retry pattern
 */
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
        // No throw here -> don't trigger cb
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
 * @description Core function to fetch weather data from WeatherAPI.com
 * Will be wrapped by circuit breaker
 */
async function fetchWeatherAPICore(city) {
  try {
    const response = await retryAxios.get(
      `http://api.weatherapi.com/v1/current.json?key=${WEATHERAPI_KEY}&q=${city}&aqi=no`
    );

    const data = response.data;
    // Transform WeatherAPI.com format to OpenWeatherMap format
    const transformed = {
      name: data.location.name,
      sys: {
        country: data.location.country,
        sunrise: Math.floor(new Date().setHours(6, 0, 0, 0) / 1000), // Approximate
        sunset: Math.floor(new Date().setHours(18, 0, 0, 0) / 1000),
      },
      main: {
        temp: data.current.temp_c,
        feels_like: data.current.feelslike_c,
        temp_min: data.current.temp_c - 2, // Approximate
        temp_max: data.current.temp_c + 2,
        pressure: data.current.pressure_mb,
        humidity: data.current.humidity,
      },
      wind: {
        speed: data.current.wind_kph / 3.6, // Convert kph to m/s
        deg: data.current.wind_degree,
      },
      weather: [
        {
          main: data.current.condition.text,
          description: data.current.condition.text.toLowerCase(),
          icon: "01d", // Default icon
        },
      ],
      clouds: { all: data.current.cloud },
      visibility: data.current.vis_km * 1000, // Convert to meters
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

/**
 * @description Fetch weather data from WeatherAPI with CB + retry
 */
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

/**
 * @description Fetch weather data with CB + retry + fallback to WeatherAPI.com
 */
exports.fetchWeatherData = async (city) => {
  try {
    const data = await weatherCircuitBreaker.fire(city);

    if (data?.error === "CITY_NOT_FOUND") {
      // Try fallback to WeatherAPI.com
      console.log(
        `[Fallback] OpenWeatherMap didn't find "${city}", trying WeatherAPI.com...`
      );
      return await fetchWeatherDataFromWeatherAPI(city);
    }
    if (data?.error === "INVALID_API_KEY") {
      throw new Error("Invalid API key");
    }

    return data;
  } catch (error) {
    if (error.message && error.message.includes("Breaker is open")) {
      // console.error(`Circuit is OPEN for OpenWeatherMap API`);
      throw new Error("Service Unavailable (Circuit Open)");
    }
    // Re=throw other error
    throw error;
  }
};

/**
 * @description Core function to send email
 * will be wrapped by circuit breaker
 */
async function sendEmailCore(mailOptions) {
  console.log(`Sending email to: ${mailOptions.to}`);

  if (!mailID || mailID === "") {
    throw new Error("EMAIL_NOT_CONFIGURED");
  }

  try {
    const info = await transporter.sendMail(mailOptions);
    console.log(`Email sent successfully: ${info.response}`);
    return info;
  } catch (error) {
    console.error(`Failed to send email: ${error.message}`);
    throw error;
  }
}

/**
 * @description Send email with circuit breaker protection
 */
async function sendEmailWithCB(mailOptions) {
  try {
    return await emailCircuitBreaker.fire(mailOptions);
  } catch (error) {
    if (error.message === "EMAIL_NOT_CONFIGURED") {
      console.warn("Email not configured");
      return { response: "Email disabled" };
    }
    if (error.message && error.message.includes("Breaker is open")) {
      console.error(`Circuit is OPEN for Email Service`);
      return { response: "Email service temporarily unavailable" };
    }
    throw error;
  }
}

/**
 * @description Checks for any existing alerts for the specified city
 * that are triggered by the current temperature (≥ threshold).
 * Sends email notifications to users and removes the alert after delivery.
 */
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
        await sendEmailWithCB(mailOptions);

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

/**
 * @description Fetches new weather data for a city, calculates daily averages,
 * updates the corresponding DailySummary record for today (Vietnam time),
 * and checks for alert thresholds.
 *
 * Called periodically by node-cron (every 5 minutes).
 * @param {string} city - City name
 * @param {ObjectId} userId - Optional userId for personal summary (null for shared)
 */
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

    // FIX: Use FULLY ATOMIC MongoDB aggregation pipeline
    // This prevents race conditions by doing ALL calculations in MongoDB
    // Each user has their own daily summary per city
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

    console.log(
      `Updated summary for ${city} (${result?.dataPointsCount || 0
      } data points)`
    );
  } catch (error) {
    console.error(`Failed to calculate summary for ${city}:`, error.message);
  }
};

/**
 *  @description Get circuit breaker statistics for monitoring
 */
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
    emailService: {
      state: emailCircuitBreaker.opened
        ? "OPEN"
        : emailCircuitBreaker.halfOpen
          ? "HALF_OPEN"
          : "CLOSED",
      stats: emailCircuitBreaker.stats,
    },
  };
};
/**
 * @description Provide basic cache statistics for health checks.
 * Currently the app does not use an application cache, so return placeholder values.
 */
exports.getCacheStats = () => {
  return {
    hitRate: "N/A",
    cacheSize: 0,
  };
};
