const axios = require("axios");
const DailySummary = require("../models/DailySummary");
const Alert = require("../models/Alert");
const transporter = require("../utils/nodemailer");
const { getVietnamDate } = require("../utils/utils");
const { createCircuitBreaker } = require("../config/circuitBreaker");
const { retryAxios } = require("../config/retryConfig");

const API_KEY = process.env.OPENWEATHERMAP_API_KEY;
const mailID = process.env.MAIL_ID;
const WeatherCache = require("../models/WeatherCache");
const CACHE_TTL_SECONDS = parseInt(process.env.CACHE_TTL_SECONDS || "300", 10); // default 5 minutes
const cacheMetrics = require("../utils/cacheMetrics");

const weatherCircuitBreaker = createCircuitBreaker(fetchWeatherDataCore, {
  name: "OpenWeatherMapAPI",
  timeout: 15000,
  volumeThreshold: 3,
});

const emailCircuitBreaker = createCircuitBreaker(sendEmailCore, {
  timeout: 10000,
  errorThresholdPercentage: 60,
  resetTimeout: 60000,
  rollingCountTimeout: 120000,
  volumeThreshold: 2,
  name: "EmailService",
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
    // console.log(`[API Success] ${city}: ${response.data.main.temp}°C`);
    return response.data;
  } catch (error) {
    if (error.response) {
      const status = error.response.status;
      console.log(`[API Error ${status}] ${city}`);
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
 * @description Fetch weather data with CB + retry and cache-aside fallback.
 * If circuit breaker is OPEN, attempt to return cached data (shared across users).
 * On successful upstream response, update the cache.
 */
exports.fetchWeatherData = async (city) => {
  const keyCity = String(city).toLowerCase();

  try {
    const data = await weatherCircuitBreaker.fire(city);

    if (data?.error === "CITY_NOT_FOUND") {
      throw new Error(`City "${city}" not found in OpenWeatherMap`);
    }
    if (data?.error === "INVALID_API_KEY") {
      throw new Error("Invalid API key");
    }

    // Cache successful responses (avoid caching errors like CITY_NOT_FOUND or INVALID_API_KEY)
    try {
      await WeatherCache.findOneAndUpdate(
        { city: keyCity },
        {
          city: keyCity,
          data,
          updatedAt: new Date(),
          expiresAt: new Date(Date.now() + CACHE_TTL_SECONDS * 1000),
        },
        { upsert: true }
      );
    } catch (cacheErr) {
      console.warn("Failed to update weather cache:", cacheErr.message);
    }

    return data;
  } catch (error) {
    // Circuit breaker open -> try to return cache-aside fallback
    if (error.message && error.message.includes("Breaker is open")) {
      try {
        const cached = await WeatherCache.findOne({ city: keyCity });
        if (cached && cached.data) {
          // record cache hit
          try {
            cacheMetrics.incrementHit();
          } catch (e) {
            /* ignore */
          }
          // mark that this was served from cache
          const fallback = Object.assign({}, cached.data);
          fallback._from_cache = true;
          fallback._cachedAt = cached.updatedAt;
          return fallback;
        }
        // record cache miss when cb is open but no cache
        try {
          cacheMetrics.incrementMiss();
        } catch (e) {
          /* ignore */
        }
      } catch (cacheErr) {
        console.warn(
          "Failed to read weather cache during circuit open:",
          cacheErr.message
        );
      }

      // No cache available
      throw new Error("Service Unavailable (Circuit Open)");
    }

    // Re-throw other errors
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
exports.checkAlertsAndNotify = async (city, temperature) => {
  try {
    const alerts = await Alert.find({ city, threshold: { $lte: temperature } });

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
        console.log("Alert deleted for:", alert.email);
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
 */
exports.calculateDailySummary = async (city) => {
  const today = getVietnamDate();

  try {
    const weatherData = await exports.fetchWeatherData(city);
    if (!weatherData) return;

    await exports.checkAlertsAndNotify(city, weatherData.main.temp);

    const currentCondition = weatherData.weather[0].main;
    const temp = weatherData.main.temp;
    const humidity = weatherData.main.humidity;
    const windSpeed = weatherData.wind.speed;

    // FIX: Use FULLY ATOMIC MongoDB aggregation pipeline
    // This prevents race conditions by doing ALL calculations in MongoDB
    const result = await DailySummary.findOneAndUpdate(
      { city, date: today },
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
      `Updated summary for ${city} (${
        result?.dataPointsCount || 0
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
    weatherAPI: {
      state: weatherCircuitBreaker.opened
        ? "OPEN"
        : weatherCircuitBreaker.halfOpen
        ? "HALF_OPEN"
        : "CLOSED",
      stats: weatherCircuitBreaker.stats,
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
