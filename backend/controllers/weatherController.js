const weatherService = require("../services/weatherService");
const DailySummary = require("../models/DailySummary");
const Alert = require("../models/Alert");
const {
  getVietnamDate,
  getVietnamDateString,
  normalizeCityName,
} = require("../utils/utils");
const { getCachedOrFetch, CACHE_TTL } = require("../config/cacheManager");

/**
 * @description Fetches the current weather data for a specific city
 * using the OpenWeatherMap API via weatherService.
 * Handles 404 (city not found) and general server errors.
 *
 * @route GET /api/weather/:city
 * @returns {Object} JSON response with current weather data or error message
 */
exports.getCurrentWeather = async (req, res) => {
  try {
    const normalizedCity = normalizeCityName(req.params.city);
    const weatherData = await weatherService.fetchWeatherData(normalizedCity);
    res.json(weatherData);
  } catch (error) {
    if (error.message && error.message.includes("not found")) {
      return res.status(404).json({
        error: "City not found. Please check the city name and try again.",
      });
    }
    console.error("Weather fetch error:", error.message);
    res.status(500).json({ error: "Failed to fetch weather data" });
  }
};

/**
 * @description Retrieves the weather summary for the current day (Vietnam time)
 * from the database for a specific city.
 *
 * @route GET /api/summary/:city
 * @returns {Object} JSON response with today's summary or error message
 */
exports.getDailySummary = async (req, res) => {
  try {
    const normalizedCity = normalizeCityName(req.params.city);
    const today = getVietnamDate(); // Keep Date object for DB query
    const todayString = getVietnamDateString(); // Use string for cache key
    const cacheKey = `summary:${normalizedCity}:${todayString}`; // Shared cache key with consistent date format

    // Use Cache-Aside Pattern for shared data
    const summary = await getCachedOrFetch(
      cacheKey,
      async () => {
        // Return shared summary (userId = null) - same data for all users
        return await DailySummary.findOne({
          city: normalizedCity,
          date: today,
          userId: null,
        });
      },
      CACHE_TTL.SUMMARY_TODAY // 10 minutes TTL for today's summary
    );

    res.json(summary);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch daily summary" });
  }
};

/**
 * @description Retrieves all stored daily summaries for a given city.
 * Useful for plotting weather trends or displaying historical data.
 *
 * @route GET /api/summaries/:city
 * @returns {Array<Object>} Array of daily summaries or error message
 */
exports.getSummaries = async (req, res) => {
  try {
    const normalizedCity = normalizeCityName(req.params.city);
    const cacheKey = `summaries:${normalizedCity}`; // Shared cache key

    // Use Cache-Aside Pattern for shared historical data
    const summaries = await getCachedOrFetch(
      cacheKey,
      async () => {
        // Return shared summaries (userId = null) - same data for all users
        return await DailySummary.find({
          city: normalizedCity,
          userId: null,
        })
          .sort({ date: -1 })
          .limit(30); // Last 30 days
      },
      CACHE_TTL.SUMMARIES_HISTORY // 30 minutes TTL for historical data
    );

    res.json(summaries);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch summaries" });
  }
};

/**
 * @description Creates a new weather alert for a user in the database.
 * The alert triggers an email notification when the temperature
 * exceeds the user-defined threshold for a specific city.
 *
 * @route POST /api/setAlert
 * @returns {Object} Success or error message
 */
exports.setAlert = async (req, res) => {
  try {
    const { city, threshold, email } = req.body;
    const userId = req.user._id;
    const alert = new Alert({ city, threshold, email, userId });
    await alert.save();
    res.status(200).json({ message: "Alert set successfully" });
  } catch (error) {
    res.status(500).json({ message: "Error setting alert" });
  }
};

/**
 * @description Get default cities for guest users who are not logged in
 * @route GET /api/guest/cities
 * @returns {Array} Array of default cities
 */
exports.getGuestCities = async (req, res) => {
  try {
    const defaultCities = [
      "Hanoi",
      "Ho Chi Minh City",
      "Chicago",
      "New York",
      "London",
      "Tokyo",
    ];
    res.json(defaultCities.map((city) => ({ name: city, isActive: true })));
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch guest cities" });
  }
};
