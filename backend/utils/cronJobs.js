const cron = require("node-cron");
const weatherService = require("../services/weatherService");
const City = require("../models/City");

const setupCronJobs = () => {
  cron.schedule("*/5 * * * *", async () => {
    console.log("Fetching weather data for all cities (in parallel)...");
    console.time("Parallel daily summary calculation time");

    try {
      // Get active cities from database
      const activeCities = await City.find({ isActive: true });

      if (activeCities.length === 0) {
        console.log("No active cities found. Skipping weather fetch.");
        return;
      }

      // Execute all city fetches in parallel using Promise.allSettled
      const results = await Promise.allSettled(
        activeCities.map((cityDoc) => 
          weatherService.calculateDailySummary(cityDoc.name)
        )
      );

      // Count successes and failures
      const successfulCount = results.filter(
        (result) => result.status === "fulfilled"
      ).length;
      const failedCount = results.filter(
        (result) => result.status === "rejected"
      ).length;

      // Log individual results
      results.forEach((result, index) => {
        const cityName = activeCities[index].name;
        if (result.status === "fulfilled") {
          console.log(`✓ Successfully calculated daily summary for ${cityName}`);
        } else {
          // No log if CB is open
          if (result.reason?.message?.includes('Service Unavailable')) {
            return;
          }
          console.error(
            `✗ Failed to calculate daily summary for ${cityName}:`,
            result.reason?.message || result.reason
          );
        }
      });

      // Summary log
      console.log(
        `Parallel daily summary calculation finished. Successful: ${successfulCount}, Failed: ${failedCount}`
      );
      console.timeEnd("Parallel daily summary calculation time");

    } catch (error) {
      console.error("Error fetching cities from database:", error.message);
      console.timeEnd("Parallel daily summary calculation time");
    }
  });
};

module.exports = setupCronJobs;
