const City = require("../models/City");
const { normalizeCityName } = require("../utils/utils");
const cacheManager = require("../config/cacheManager");

exports.getAllCities = async (req, res) => {
  try {
    const userId = req.user._id;
    const cacheKey = `cities:all:${userId}`;

    const cities = await cacheManager.getCachedOrFetch(
      cacheKey,
      async () => {
        return await City.find({ userId }).sort({ name: 1 });
      }
    );
    res.json(cities);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch cities" });
  }
};

exports.getActiveCities = async (req, res) => {
  try {
    const userId = req.user._id;
    const cacheKey = `cities:active:${userId}`;

    const cities = await cacheManager.getCachedOrFetch(
      cacheKey,
      async () => {
        return await City.find({ userId, isActive: true }).sort({ name: 1 });
      }
    );
    res.json(cities);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch active cities" });
  }
};

exports.addCity = async (req, res) => {
  try {
    const { name } = req.body;
    const userId = req.user._id;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: "City name is required" });
    }

    const normalizedName = normalizeCityName(name);

    const cityCount = await City.countDocuments({ userId });
    if (cityCount >= req.user.cityQuota) {
      return res.status(400).json({
        error: `City quota exceeded. You can only add ${req.user.cityQuota} cities.`
      });
    }

    const existingCity = await City.findOne({ name: normalizedName, userId });
    if (existingCity) {
      return res.status(409).json({ error: "City already exists in your list" });
    }

    const city = new City({ name: normalizedName, userId });
    await city.save();

    await cacheManager.invalidateCache(`cities:all:${userId}`);
    await cacheManager.invalidateCache(`cities:active:${userId}`);

    res.status(201).json(city);
  } catch (error) {
    res.status(500).json({ error: "Failed to add city" });
  }
};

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

    const city = await City.findOneAndUpdate(
      { _id: id, userId },
      updateData,
      {
        new: true,
        runValidators: true,
      }
    );

    if (!city) {
      return res.status(404).json({ error: "City not found or you don't have permission" });
    }

    // Invalidate user-specific cities cache
    await cacheManager.invalidateCache(`cities:all:${userId}`);
    await cacheManager.invalidateCache(`cities:active:${userId}`);

    res.json(city);
  } catch (error) {
    res.status(500).json({ error: "Failed to update city" });
  }
};

exports.deleteCity = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;

    const city = await City.findOneAndDelete({ _id: id, userId });

    if (!city) {
      return res.status(404).json({ error: "City not found or you don't have permission" });
    }

    // Invalidate user-specific cities cache
    await cacheManager.invalidateCache(`cities:all:${userId}`);
    await cacheManager.invalidateCache(`cities:active:${userId}`);

    res.json({ message: "City deleted successfully" });
  } catch (error) {
    res.status(500).json({ error: "Failed to delete city" });
  }
};

exports.validateCity = async (req, res) => {
  try {
    const { name } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: "City name is required" });
    }

    const normalizedName = normalizeCityName(name);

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
    res.status(500).json({ error: "Failed to validate city" });
  }
};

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

    const cities = defaultCities.map((name) => ({
      name: normalizeCityName(name),
      userId,
      isActive: true,
    }));

    await City.insertMany(cities);

    await cacheManager.invalidateCache(`cities:all:${userId}`);
    await cacheManager.invalidateCache(`cities:active:${userId}`);

    res.json({
      message: "Default cities initialized successfully",
      count: cities.length,
    });
  } catch (error) {
    res.status(500).json({ error: "Failed to initialize cities" });
  }
};
