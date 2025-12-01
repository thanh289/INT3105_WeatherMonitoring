const City = require("../models/City");
const { normalizeCityName } = require("../utils/utils");
const {
  getCachedOrFetch,
  invalidateCache,
  CACHE_TTL,
} = require("../config/cacheManager");

/**
 * @description Get all cities from database (user's cities only)
 * @route GET /api/cities
 * @returns {Array<Object>} Array of cities
 */
exports.getAllCities = async (req, res) => {
  try {
    const userId = req.user._id;
    const cacheKey = `cities:user:${userId}`; // User-specific cache key

    // Use Cache-Aside Pattern
    const cities = await getCachedOrFetch(
      cacheKey,
      async () => {
        return await City.find({ userId }).sort({ name: 1 });
      },
      CACHE_TTL.CITIES_USER // 60 minutes TTL for user-specific data
    );

    res.json(cities);
  } catch (error) {
    console.error("Error fetching cities:", error);
    res.status(500).json({ error: "Failed to fetch cities" });
  }
};

/**
 * @description Get only active cities (user's cities only)
 * @route GET /api/cities/active
 * @returns {Array<Object>} Array of active cities
 */
exports.getActiveCities = async (req, res) => {
  try {
    const userId = req.user._id;
    const cacheKey = `cities:active:user:${userId}`; // User-specific cache key

    // Use Cache-Aside Pattern
    const cities = await getCachedOrFetch(
      cacheKey,
      async () => {
        return await City.find({ userId, isActive: true }).sort({ name: 1 });
      },
      CACHE_TTL.CITIES_ACTIVE // 60 minutes TTL for user-specific data
    );

    res.json(cities);
  } catch (error) {
    console.error("Error fetching active cities:", error);
    res.status(500).json({ error: "Failed to fetch active cities" });
  }
};

/**
 * @description Add a new city (with quota check)
 * @route POST /api/cities
 * @returns {Object} Created city object
 */
exports.addCity = async (req, res) => {
  try {
    const { name } = req.body;
    const userId = req.user._id;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: "City name is required" });
    }

    // Check quota
    const cityCount = await City.countDocuments({ userId });
    if (cityCount >= req.user.cityQuota) {
      return res.status(403).json({
        error: `City quota exceeded. You can only add ${req.user.cityQuota} cities.`,
      });
    }

    const normalizedName = normalizeCityName(name);

    // Check if city already exists for this user
    const existingCity = await City.findOne({ userId, name: normalizedName });
    if (existingCity) {
      return res
        .status(409)
        .json({ error: "City already exists in your list" });
    }

    const city = new City({ name: normalizedName, userId });
    await city.save();

    // Invalidate user-specific cache after modification
    await invalidateCache(`cities:user:${userId}`);
    await invalidateCache(`cities:active:user:${userId}`);

    res.status(201).json(city);
  } catch (error) {
    console.error("Error adding city:", error);
    res.status(500).json({ error: "Failed to add city" });
  }
};

/**
 * @description Update a city (toggle active status or rename)
 * @route PUT /api/cities/:id
 * @returns {Object} Updated city object
 */
exports.updateCity = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, isActive } = req.body;
    const userId = req.user._id;

    const updateData = {};
    if (name !== undefined) {
      updateData.name = normalizeCityName(name);
    }
    if (isActive !== undefined) {
      updateData.isActive = isActive;
    }

    const city = await City.findOneAndUpdate({ _id: id, userId }, updateData, {
      new: true,
      runValidators: true,
    });

    if (!city) {
      return res
        .status(404)
        .json({ error: "City not found or you don't have permission" });
    }

    // Invalidate user-specific cache after modification
    await invalidateCache(`cities:user:${userId}`);
    await invalidateCache(`cities:active:user:${userId}`);

    res.json(city);
  } catch (error) {
    console.error("Error updating city:", error);
    res.status(500).json({ error: "Failed to update city" });
  }
};

/**
 * @description Delete a city (user's city only)
 * @route DELETE /api/cities/:id
 * @returns {Object} Success message
 */
exports.deleteCity = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;

    const city = await City.findOneAndDelete({ _id: id, userId });

    if (!city) {
      return res
        .status(404)
        .json({ error: "City not found or you don't have permission" });
    }

    // Invalidate user-specific cache after modification
    await invalidateCache(`cities:user:${userId}`);
    await invalidateCache(`cities:active:user:${userId}`);

    res.json({ message: "City deleted successfully" });
  } catch (error) {
    console.error("Error deleting city:", error);
    res.status(500).json({ error: "Failed to delete city" });
  }
};

/**
 * @description Validate if a city exists in OpenWeatherMap API
 * @route POST /api/cities/validate
 * @returns {Object} Validation result
 */
exports.validateCity = async (req, res) => {
  try {
    const { name } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: "City name is required" });
    }

    const normalizedName = normalizeCityName(name);

    // Try to fetch weather data to validate city exists
    const weatherService = require("../services/weatherService");
    try {
      await weatherService.fetchWeatherData(normalizedName);
      res.json({ valid: true, name: normalizedName });
    } catch (error) {
      if (error.message && error.message.includes("not found")) {
        return res.status(404).json({
          valid: false,
          error: `City "${normalizedName}" not found in OpenWeatherMap API`,
        });
      }
      throw error;
    }
  } catch (error) {
    console.error("Error validating city:", error);
    res.status(500).json({ error: "Failed to validate city" });
  }
};

/**
 * @description Initialize default cities for current user (for first-time setup)
 * @route POST /api/cities/initialize
 * @returns {Object} Success message with count
 */
exports.initializeDefaultCities = async (req, res) => {
  try {
    const userId = req.user._id;
    const defaultCities = [
      "Hanoi",
      "Ho Chi Minh City",
      "Haiphong",
      "Can Tho",
      "Bien Hoa",
      "Hue",
      "Nha Trang",
      "Buon Ma Thuot",
      "Vung Tau",
    ];

    const existingCount = await City.countDocuments({ userId });
    if (existingCount > 0) {
      return res.status(400).json({
        error: "Cities already initialized for your account",
        count: existingCount,
      });
    }

    // Check quota
    if (defaultCities.length > req.user.cityQuota) {
      return res.status(403).json({
        error: `Cannot initialize ${defaultCities.length} cities. Your quota is ${req.user.cityQuota}.`,
      });
    }

    const cities = defaultCities.map((name) => ({
      name: normalizeCityName(name),
      userId,
      isActive: true,
    }));

    await City.insertMany(cities);

    res.json({
      message: "Default cities initialized successfully",
      count: cities.length,
    });
  } catch (error) {
    console.error("Error initializing cities:", error);
    res.status(500).json({ error: "Failed to initialize cities" });
  }
};
