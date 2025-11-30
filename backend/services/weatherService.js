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

/**
 * @description Core function to fetch weather data with city.
 * Will be wrapped by circuit breaker, and use retryAxios instead for retry pattern
 */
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
}
exports.fetchWeatherAPICore = fetchWeatherAPICore;

/**
 * @description Fetch weather data with cache-aside pattern (delegated to cacheManager)
 *
 * Flow:
 * 1. Check cache (Redis L1 → MongoDB L2)
 * 2. If cache MISS → call API via circuit breaker
 * 3. Write to cache (both L1 and L2)
 * 4. On circuit breaker OPEN → fallback to cache
 */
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
          console.warn(`OpenWeatherMap circuit open, trying WeatherAPI.com fallback...`);

          try {
            const fallbackData = await weatherAPICircuitBreaker.fire(city);

            if (fallbackData?.error === "CITY_NOT_FOUND") {
              throw new Error(`City "${city}" not found in fallback API`);
            }
            if (fallbackData?.error === "INVALID_API_KEY") {
              throw new Error("Fallback API key invalid");
            }

            console.log(`✅ Using WeatherAPI.com fallback for ${city}`);
            return fallbackData;
          } catch (fallbackError) {
            console.error(`Fallback API also failed: ${fallbackError.message}`);
            throw primaryError;
          }
        }
        throw primaryError;
      }
    });

    return data;
  } catch (error) {
    if (error.message && error.message.includes("Breaker is open")) {
      console.warn(
        `All APIs down for ${keyCity}, trying cache fallback...`
      );

      const cachedData = await cacheManager.getFromCache(keyCity);
      if (cachedData) {
        cachedData._circuit_breaker_fallback = true;
        console.log(`✅ [CB Fallback] Cache: ${keyCity}`);
        return cachedData;
      }

      console.error(`❌ No cache available for ${keyCity} during CB open`);
      throw new Error("Service Unavailable (All APIs Down, No Cache Available)");
    }

    throw error;
  }
};

/**
 * Provide basic cache statistics for admin/health checks
 */
exports.getCacheStats = () => {
  try {
    const cacheManager = require("../config/cacheManager");
    return cacheManager.getCacheMetrics();
  } catch (e) {
    return { hitRate: "N/A", cacheSize: 0 };
  }
};

/**
 * @description Send email directly without circuit breaker
 * Email alerts are low-volume background tasks that don't need circuit breaker protection
 */
async function sendEmail(mailOptions) {
  console.log(`Sending email to: ${mailOptions.to}`);

  if (!mailID || mailID === "") {
    console.warn("Email not configured - skipping alert");
    return { response: "Email disabled" };
  }

  try {
    const info = await transporter.sendMail(mailOptions);
    console.log(`Email sent successfully: ${info.response}`);
    return info;
  } catch (error) {
    console.error(`Failed to send email: ${error.message}`);
    // Don't throw - just log and continue (email is non-critical)
    return { response: "Email failed", error: error.message };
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

      const result = await sendEmail(mailOptions);

      // Delete the alert after attempted email delivery (even if failed)
      // This prevents repeated attempts that could spam users
      if (result && !result.error) {
        await Alert.findByIdAndDelete(alert._id);
        console.log(`Alert deleted for: ${alert.email}`);
      } else {
        console.warn(`Email failed but keeping alert for retry: ${alert._id}`);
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
  };
};
