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
    console.log("Fetching weather data for all cities...");
    for (const city of CITIES) {
      try {
        await weatherService.calculateDailySummary(city);
      } catch (error) {
        // No log if CB is open
        if (error.message && error.message.includes('Service Unavailable')) {
          return;
        }
        console.error(`Failed to fetch for ${city}:`, error.message);
      }
    }
  });
};

module.exports = setupCronJobs;
