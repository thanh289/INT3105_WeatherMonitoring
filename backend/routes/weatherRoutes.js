const express = require("express");
const router = express.Router();
const weatherController = require("../controllers/weatherController");
const weatherService = require("../services/weatherService");
const mongoose = require("mongoose");
const healthCheck = require("../config/healthCheck");
const { authenticate, optionalAuth } = require("../middleware/auth");

// Weather data routes - allow guest access with optional auth
router.get("/weather/:city", optionalAuth, weatherController.getCurrentWeather);
router.get("/summary/:city", optionalAuth, weatherController.getDailySummary);
router.get("/summaries/:city", optionalAuth, weatherController.getSummaries);

// Public route for default cities (guest mode)
router.get("/guest/cities", weatherController.getGuestCities);

// Alert route requires authentication
router.post("/setAlert", authenticate, weatherController.setAlert);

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
