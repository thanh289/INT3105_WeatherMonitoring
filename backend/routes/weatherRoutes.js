const express = require("express");
const router = express.Router();
const weatherController = require("../controllers/weatherController");
const weatherService = require("../services/weatherService");
const mongoose = require("mongoose");
const healthCheck = require("../config/healthCheck");
const { authenticate, optionalAuth } = require("../middleware/auth");
const { guestWeatherLimiter } = require("../config/rateLimiter");

// Weather data routes - allow guest access with optional auth
// Apply guest-specific rate limiter (50 req/10min for guests, unlimited for authenticated)
router.get("/weather/:city", guestWeatherLimiter, optionalAuth, weatherController.getCurrentWeather);
router.get("/summary/:city", guestWeatherLimiter, optionalAuth, weatherController.getDailySummary);
router.get("/summaries/:city", guestWeatherLimiter, optionalAuth, weatherController.getSummaries);

// Public route for default cities (guest mode)
router.get("/guest/cities", weatherController.getGuestCities);

// Alert route requires authentication
router.post("/setAlert", authenticate, weatherController.setAlert);

// Health check endpoints
// Basic health - public endpoint (no auth required to avoid deadlock)
router.get('/health', (req, res) => {
	try {
		const report = healthCheck.getBasicHealth();
		res.status(report.statusCode).json(report.body);
	} catch (error) {
		res.status(503).json({
			status: 'error',
			message: 'Unable to retrieve system status',
			timestamp: new Date().toISOString(),
		});
	}
});

// Full health details for admin only
router.get('/health/full', authenticate, (req, res) => {
	try {
		// Check if user is admin
		if (req.user.role !== 'admin') {
			return res.status(403).json({
				error: 'Access denied. Admin privileges required.',
			});
		}

		const report = healthCheck.getFullHealth();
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
