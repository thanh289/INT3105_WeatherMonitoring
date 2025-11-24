const express = require("express");
const router = express.Router();
const weatherController = require("../controllers/weatherController");
const weatherService = require("../services/weatherService");
const mongoose = require("mongoose");
const healthCheck = require('../config/healthCheck');

router.get("/weather/:city", weatherController.getCurrentWeather);
router.get("/summary/:city", weatherController.getDailySummary);
router.get("/summaries/:city", weatherController.getSummaries);
router.post("/setAlert", weatherController.setAlert);

// Health check endpoint
router.get('/health', (req, res) => {
	try {
		const report = healthCheck.getHealthReport();
		res.status(report.statusCode).json(report.body);
	} catch (error) {
		res.status(503).json({
			uptime: Math.floor(process.uptime()),
			message: 'ERROR',
			timestamp: new Date().toISOString(),
			error: error.message,
		});
	}
});

module.exports = router;
