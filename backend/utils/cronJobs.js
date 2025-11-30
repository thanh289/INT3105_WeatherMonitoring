const cron = require("node-cron");
const weatherService = require("../services/weatherService");
const City = require("../models/City");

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
      const allCityNames = [
        ...activeCities.map(c => c.name),
        ...guestCities
      ];
      const uniqueCities = [...new Set(allCityNames)];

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

      // Retry failed cities once
      if (failedCount > 0) {
        const failedCities = results
          .map((result, index) => result.status === "rejected" ? uniqueCities[index] : null)
          .filter(Boolean);

        console.warn(`Weather fetch failed for ${failedCount} cities. Retrying: ${failedCities.join(", ")}`);

        // Wait 2 seconds before retrying
        await new Promise(resolve => setTimeout(resolve, 2000));

        // Retry failed cities
        const retryResults = await Promise.allSettled(
          failedCities.map((cityName) =>
            weatherService.calculateDailySummary(cityName, null)
          )
        );

        const retrySuccessCount = retryResults.filter(r => r.status === "fulfilled").length;
        const retryFailCount = retryResults.filter(r => r.status === "rejected").length;

        if (retryFailCount > 0) {
          const stillFailed = retryResults
            .map((result, index) => result.status === "rejected" ? failedCities[index] : null)
            .filter(Boolean);
          console.error(`Weather fetch still failed after retry for: ${stillFailed.join(", ")}`);
        }

        if (retrySuccessCount > 0) {
          console.log(`Successfully retried ${retrySuccessCount} cities`);
        }

        console.log(`Final: ${successfulCount + retrySuccessCount}/${uniqueCities.length} cities updated`);
      } else {
        console.log(`Successfully updated ${successfulCount}/${uniqueCities.length} cities`);
      }

      console.timeEnd("Weather fetch");
    } catch (error) {
      console.error("Cron job error:", error.message);
      console.timeEnd("Weather fetch");
    }
  });
};

module.exports = setupCronJobs;
