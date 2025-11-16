const axios = require("axios");
const DailySummary = require("../models/DailySummary");
const Alert = require("../models/Alert");
const transporter = require("../utils/nodemailer");
const { getVietnamDate } = require("../utils/utils");
const { createCircuitBreaker } = require("../config/circuitBreaker");
const { retryAxios } = require("../config/retryConfig");

const API_KEY = process.env.OPENWEATHERMAP_API_KEY;
const mailID = process.env.MAIL_ID;

const weatherCircuitBreaker = createCircuitBreaker(
  fetchWeatherDataCore,
  {
    name: 'OpenWeatherMapAPI',
    timeout: 15000,
    volumeThreshold: 3,
  }
);

const emailCircuitBreaker = createCircuitBreaker(
  sendEmailCore,
  {
    timeout: 10000,
    errorThresholdPercentage: 60,
    resetTimeout: 60000,
    rollingCountTimeout: 120000,
    volumeThreshold: 2,
    name: 'EmailService'
  }
);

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
 * @description Core function to fetch weather data with city. 
 * Will be wrapped by circuit breaker, and use retryAxios instead for retry pattern
 */
async function fetchWeatherDataCore(city) {
  console.log(`Fetching weather data for: ${city}`);
  try {
    const response = await retryAxios.get(
      `http://api.openweathermap.org/data/2.5/weather?q=${city}&appid=${API_KEY}&units=metric`
    );
    console.log(`Successfully fetched data for ${city}`);
    return response.data;
  } catch (error) {
    if (error.response) {
      const status = error.response.status;
      if (status === 404) {
        throw new Error(`City "${city}" not found in OpenWeatherMap`);
      } else if (status === 401) {
        throw new Error('Invalid API key');
      } else if (status === 429) {
        throw new Error('Rate limit exceeded - too many requests to OpenWeatherMap API');
      } else {
        throw new Error(`OpenWeatherMap API error (${status}): ${error.message}`);
      }
    }
    throw error;
  }
};
exports.fetchWeatherDataCore = fetchWeatherDataCore;

/**
 * @description Fetch weather data with CB + retry
 */
exports.fetchWeatherData = async (city) => {
  try {
    const data = await weatherCircuitBreaker.fire(city)
    return data
  } catch (error) {
    if (error.message && error.message.includes('Breaker is open')) {
      const retryAfter = weatherCircuitBreaker.options.resetTimeout / 1000
      console.error(`Circuit is OPEN for OpenWeatherMap API`);
      console.error(`Will retry in ${retryAfter} seconds...`);
      throw new Error('Weather service temporarily unavailable.');
    }
    // Re=throw other error
    throw error;
  }
}


/**
 * @description Core function to send email 
 * will be wrapped by circuit breaker
 */
async function sendEmailCore(mailOptions) {
  console.log(`Sending email to: ${mailOptions.to}`);

  if (!mailID || mailID === '') {
    throw new Error('EMAIL_NOT_CONFIGURED');
  }

  try {
    const info = await transporter.sendMail(mailOptions);
    console.log(`Email sent successfully: ${info.response}`);
    return info;
  } catch (error) {
    console.error(`Failed to send email: ${error.message}`);
    throw error;
  }
}

/**
 * @description Send email with circuit breaker protection
 */
async function sendEmailWithCB(mailOptions) {
  try {
    return await emailCircuitBreaker.fire(mailOptions);
  } catch (error) {
    if (error.message === 'EMAIL_NOT_CONFIGURED') {
      console.warn('Email not configured');
      return { response: 'Email disabled' };
    }
    if (error.message && error.message.includes('Breaker is open')) {
      console.error(`Circuit is OPEN for Email Service`);
      return { response: 'Email service temporarily unavailable' };
    }
    throw error;
  }
}

/**
 * @description Checks for any existing alerts for the specified city
 * that are triggered by the current temperature (≥ threshold).
 * Sends email notifications to users and removes the alert after delivery.
 */
exports.checkAlertsAndNotify = async (city, temperature) => {
  try {
    const alerts = await Alert.find({ city, threshold: { $lte: temperature } });

    for (const alert of alerts) {
      const mailOptions = {
        from: mailID,
        to: alert.email,
        subject: "Weather Alert",
        text: `The temperature in ${city} has exceeded your set threshold of ${alert.threshold}°C. Current temperature: ${temperature}°C.`,
        html: `
          <h2>Weather Alert</h2>
          <p>The temperature in <strong>${city}</strong> has exceeded your threshold.</p>
          <ul>
            <li><strong>Your threshold:</strong> ${alert.threshold}°C</li>
            <li><strong>Current temperature:</strong> ${temperature}°C</li>
            <li><strong>Time:</strong> ${new Date().toLocaleString()}</li>
          </ul>
          `
      };

      try {
        await sendEmailWithCB(mailOptions);

        // Delete the alert after successful email delivery
        await Alert.findByIdAndDelete(alert._id);
        console.log("Alert deleted for:", alert.email);
      } catch (error) {
        console.log("Error sending email:", error.message);
      }
    }
  } catch (error) {
    console.error(`Error in checkAlertsAndNotify for ${city}:`, error.message);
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

  try {
    const weatherData = await exports.fetchWeatherData(city);
    if (!weatherData) return;

    const existingSummary = await DailySummary.findOne({ city, date: today });

    await exports.checkAlertsAndNotify(city, weatherData.main.temp);

    if (existingSummary) {
      existingSummary.__v += 1;

      existingSummary.avgTemp = calcAvg(
        existingSummary.avgTemp,
        existingSummary.__v,
        weatherData.main.temp
      );
      existingSummary.avgHumidity = calcAvg(
        existingSummary.avgHumidity,
        existingSummary.__v,
        weatherData.main.humidity
      );
      existingSummary.avgWindSpeed = calcAvg(
        existingSummary.avgWindSpeed,
        existingSummary.__v,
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

      const currentCondition = weatherData.weather[0].main;
      const currentCount =
        existingSummary.weatherConditions.get(currentCondition) || 0;
      existingSummary.weatherConditions.set(currentCondition, currentCount + 1);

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
      console.log(`Updated summary for ${city} (${existingSummary.__v} data points)`);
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
      console.log(`Created new summary for ${city}`);
    }
  } catch (error) {
    console.error(`Failed to calculate summary for ${city}:`, error.message);
    // We will not throw here, let cron job continue with other cities
  }
};


/**
 *  @description Get circuit breaker statistics for monitoring
 */
exports.getCircuitBreakerStats = () => {
  return {
    weatherAPI: {
      state: weatherCircuitBreaker.opened ? 'OPEN' :
        weatherCircuitBreaker.halfOpen ? 'HALF_OPEN' : 'CLOSED',
      stats: weatherCircuitBreaker.stats
    },
    emailService: {
      state: emailCircuitBreaker.opened ? 'OPEN' :
        emailCircuitBreaker.halfOpen ? 'HALF_OPEN' : 'CLOSED',
      stats: emailCircuitBreaker.stats
    }
  };
};