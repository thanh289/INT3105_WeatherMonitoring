const cron = require("node-cron");
const weatherService = require("../services/weatherService");
const City = require("../models/City");
const { invalidateCache } = require("../config/cacheManager");
const { getVietnamDateString, normalizeCityName } = require("./utils");

const setupCronJobs = () => {
  // Reduce frequency to every 15 minutes to stay within common free-tier API quotas.
  // This reduces overall API calls by 3x compared to 5-minute scheduling.
  cron.schedule("*/15 * * * *", async () => {
    console.time("Weather fetch");

    try {
      // Get all active cities from users
      const activeCities = await City.find({ isActive: true });

      // Always include guest cities to ensure they have summary data
      const guestCities = [
        "Hanoi",
        "Ho Chi Minh City",
        "Chicago",
        "New York",
        "London",
        "Tokyo",
      ];

      // Combine user cities and guest cities, then get unique names
      const allCityNames = [...activeCities.map((c) => c.name), ...guestCities];
      const uniqueCities = [...new Set(allCityNames)];

      // Execute all city fetches in parallel using Promise.allSettled
      // Pass null for userId to create shared summary for all users
      const results = await Promise.allSettled(
        uniqueCities.map((cityName) =>
          weatherService.calculateDailySummary(cityName, null)
        )
      );

      // Invalidate cache for updated cities
      const today = getVietnamDateString(); // Use consistent date string format
      for (const cityName of uniqueCities) {
        const normalizedCity = normalizeCityName(cityName); // Use same normalization as controller
        await invalidateCache(`summary:${normalizedCity}:${today}`);
        await invalidateCache(`summaries:${normalizedCity}`);
      }

      // Count successes and failures
      const successfulCount = results.filter(
        (result) => result.status === "fulfilled"
      ).length;
      const failedCount = results.filter(
        (result) => result.status === "rejected"
      ).length;

      // Only log if there are failures
      if (failedCount > 0) {
        const failedCities = results
          .map((result, index) =>
            result.status === "rejected" ? uniqueCities[index] : null
          )
          .filter(Boolean);
        console.error(`Weather fetch failed for: ${failedCities.join(", ")}`);
      }
      console.timeEnd("Weather fetch");
    } catch (error) {
      console.error("Cron job error:", error.message);
      console.timeEnd("Weather fetch");
    }
  });
};

module.exports = setupCronJobs;
