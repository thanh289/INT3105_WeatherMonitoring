const cron = require("node-cron");
const weatherService = require("../services/weatherService");
const City = require("../models/City");

const setupCronJobs = () => {
  cron.schedule("*/5 * * * *", async () => {
    console.time("Weather fetch");

    try {
      // Get all active cities
      const activeCities = await City.find({ isActive: true });

      if (activeCities.length === 0) {
        console.log("No active cities found. Skipping weather fetch.");
        return;
      }

      // Get unique city names (avoid duplicate API calls if multiple users track same city)
      const uniqueCities = [...new Set(activeCities.map(c => c.name))];

      // Execute all city fetches in parallel using Promise.allSettled
      // Pass null for userId to create shared summary for all users
      const results = await Promise.allSettled(
        uniqueCities.map((cityName) =>
          weatherService.calculateDailySummary(cityName, null)
        )
      );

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
          .map((result, index) => result.status === "rejected" ? uniqueCities[index] : null)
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
