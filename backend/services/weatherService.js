const axios = require("axios");
const DailySummary = require("../models/DailySummary");
const Alert = require("../models/Alert");
const transporter = require("../utils/nodemailer");
const { getVietnamDate } = require("../utils/utils");

const API_KEY = process.env.OPENWEATHERMAP_API_KEY;
const mailID = process.env.MAIL_ID;

/**
 * @description Utility function to compute a running average
 * without storing all historical values.
 *
 * @param {number} avg - Current average value
 * @param {number} cnt - Total number of recorded entries (including the new one)
 * @param {number} curr - New data value to be included
 * @returns {number} The updated average
 *
 * @example
 * // Current avg = 30 after 4 samples, new value = 34
 * calcAvg(30, 5, 34) -> 30.8
 */
const calcAvg = (avg, cnt, curr) => (avg * (cnt - 1) + curr) / cnt;

/**
 * @description Fetches the current weather data for a given city
 * using the OpenWeatherMap API.
 */
exports.fetchWeatherData = async (city) => {
  try {
    const response = await axios.get(
      `http://api.openweathermap.org/data/2.5/weather?q=${city}&appid=${API_KEY}&units=metric`
    );
    return response.data;
  } catch (error) {
    console.error(`Error fetching data for ${city}:`, error);
    throw error;
  }
};

/**
 * @description Fetches new weather data for a city, calculates daily averages,
 * updates the corresponding DailySummary record for today (Vietnam time),
 * and checks for alert thresholds.
 *
 * Called periodically by node-cron (every 5 minutes).
 */
exports.calculateDailySummary = async (city) => {
  const today = getVietnamDate();

  const weatherData = await this.fetchWeatherData(city);
  if (!weatherData) return;

  const existingSummary = await DailySummary.findOne({ city, date: today });

  this.checkAlertsAndNotify(city, weatherData.main.temp);

  if (existingSummary) {
    // Increment count for running average (use __v as counter)
    // Ensure __v is a valid number, default to 0 if undefined or NaN
    const updateCount = (existingSummary.__v || 0) + 1;
    existingSummary.__v = updateCount;

    existingSummary.avgTemp = calcAvg(
      existingSummary.avgTemp,
      updateCount,
      weatherData.main.temp
    );
    existingSummary.avgHumidity = calcAvg(
      existingSummary.avgHumidity,
      updateCount,
      weatherData.main.humidity
    );
    existingSummary.avgWindSpeed = calcAvg(
      existingSummary.avgWindSpeed,
      updateCount,
      weatherData.wind.speed
    );

    existingSummary.maxTemp = Math.max(
      existingSummary.maxTemp,
      weatherData.main.temp_max
    );
    existingSummary.minTemp = Math.min(
      existingSummary.minTemp,
      weatherData.main.temp_min
    );

    // Update weather conditions count
    const currentCondition = weatherData.weather[0].main;
    const currentCount =
      existingSummary.weatherConditions.get(currentCondition) || 0;
    existingSummary.weatherConditions.set(currentCondition, currentCount + 1);

    // Recalculate dominant condition
    let maxCount = 0;
    let dominantCondition = "";
    for (const [condition, count] of existingSummary.weatherConditions) {
      if (count > maxCount) {
        maxCount = count;
        dominantCondition = condition;
      }
    }

    existingSummary.dominantCondition = dominantCondition;

    await existingSummary.save();
  } else {
    const newSummary = new DailySummary({
      city,
      date: today,
      avgTemp: weatherData.main.temp,
      maxTemp: weatherData.main.temp_max,
      minTemp: weatherData.main.temp_min,
      avgHumidity: weatherData.main.humidity,
      avgWindSpeed: weatherData.wind.speed,
      dominantCondition: weatherData.weather[0].main,
      weatherConditions: new Map([[weatherData.weather[0].main, 1]]),
    });
    await newSummary.save();
  }
};

/**
 * @description Checks for any existing alerts for the specified city
 * that are triggered by the current temperature (≥ threshold).
 * Sends email notifications to users and removes the alert after delivery.
 */
exports.checkAlertsAndNotify = async (city, temperature) => {
  const alerts = await Alert.find({ city, threshold: { $lte: temperature } });

  for (const alert of alerts) {
    const mailOptions = {
      from: mailID,
      to: alert.email,
      subject: "Weather Alert",
      text: `The temperature in ${city} has exceeded your set threshold of ${alert.threshold}°C. Current temperature: ${temperature}°C.`,
    };

    try {
      const info = await transporter.sendMail(mailOptions);
      console.log("Email sent:", info.response);

      // Delete the alert after successful email delivery
      await Alert.findByIdAndDelete(alert._id);
      console.log("Alert deleted for:", alert.email);
    } catch (error) {
      console.log("Error sending email:", error);
    }
  }
};
