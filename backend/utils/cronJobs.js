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
      await weatherService.calculateDailySummary(city);
    }
  });
};

module.exports = setupCronJobs;
