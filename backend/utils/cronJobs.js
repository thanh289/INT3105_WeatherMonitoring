const cron = require("node-cron");
const weatherService = require("../services/weatherService");

const CITIES = [
  "Hanoi",
  "Ho Chi Minh",
  "Haiphong",
  "Can Tho",
  "Bien Hoa",
  "Hue",
  "Nha Trang",
  "Buon Ma Thuot",
  "Vung Tau",
];
const setupCronJobs = () => {
  cron.schedule("*/5 * * * *", async () => {
    console.log("Fetching weather data for all cities (in parallel)...");
    console.time("Parallel daily summary calculation time");

    const results = await Promise.allSettled(
      CITIES.map((city) => weatherService.calculateDailySummary(city))
    );

    const successfulCount = results.filter(
      (result) => result.status === "fulfilled"
    ).length;
    const failedCount = results.filter(
      (result) => result.status === "rejected"
    ).length;

    results.forEach((result, index) => {
      if (result.status === "fulfilled") {
        console.log(
          `Successfully calculated daily summary for ${CITIES[index]}`
        );
      } else {
        console.error(
          `Failed to calculate daily summary for ${CITIES[index]}:`,
          result.reason
        );
      }
    });

    console.log(
      `Parallel daily summary calculation finished. Successful: ${successfulCount}, Failed: ${failedCount}`
    );
    console.timeEnd("Parallel daily summary calculation time");
  });
};

module.exports = setupCronJobs;
