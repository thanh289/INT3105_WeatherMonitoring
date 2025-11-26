const cron = require("node-cron");
const weatherService = require("../services/weatherService");
const City = require("../models/City");

const setupCronJobs = () => {
  cron.schedule("*/5 * * * *", async () => {
    console.log("Fetching weather data for all cities...");

    try {
      // Get active cities from database
      const activeCities = await City.find({ isActive: true });

      if (activeCities.length === 0) {
        console.log("No active cities found. Skipping weather fetch.");
        return;
      }

      for (const cityDoc of activeCities) {
        try {
          await weatherService.calculateDailySummary(cityDoc.name);
        } catch (error) {
          // No log if CB is open
          if (error.message && error.message.includes('Service Unavailable')) {
            return;
          }
          console.error(`Failed to fetch for ${cityDoc.name}:`, error.message);
        }
      }
    } catch (error) {
      console.error("Error fetching cities from database:", error.message);
    }
  });
};

module.exports = setupCronJobs;
