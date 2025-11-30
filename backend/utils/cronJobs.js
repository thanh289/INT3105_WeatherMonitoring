const cron = require("node-cron");
const weatherService = require("../services/weatherService");
const City = require("../models/City");

const setupCronJobs = () => {
  cron.schedule("*/15 * * * *", async () => {
    try {
      const activeCities = await City.find({ isActive: true });
      const guestCities = [
        "Hanoi",
        "Ho Chi Minh City",
        "Chicago",
        "New York",
        "London",
        "Tokyo",
      ];

      const allCityNames = [
        ...activeCities.map(c => c.name),
        ...guestCities
      ];
      const uniqueCities = [...new Set(allCityNames)];

      const results = await Promise.allSettled(
        uniqueCities.map((cityName) =>
          weatherService.calculateDailySummary(cityName, null)
        )
      );

      const successfulCount = results.filter(
        (result) => result.status === "fulfilled"
      ).length;
      const failedCount = results.filter(
        (result) => result.status === "rejected"
      ).length;

      if (failedCount > 0) {
        const failedCities = results
          .map((result, index) => result.status === "rejected" ? uniqueCities[index] : null)
          .filter(Boolean);

        await new Promise(resolve => setTimeout(resolve, 2000));

        const retryResults = await Promise.allSettled(
          failedCities.map((cityName) =>
            weatherService.calculateDailySummary(cityName, null)
          )
        );
      }
    } catch (error) {
    }
  });
};

module.exports = setupCronJobs;
