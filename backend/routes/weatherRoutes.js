const express = require("express");
const router = express.Router();
const weatherController = require("../controllers/weatherController");
const weatherService = require("../services/weatherService");
const mongoose = require("mongoose");
const healthCheck = require("../config/healthCheck");
const { authenticate, optionalAuth, requireAdmin } = require("../middleware/auth");

// Weather data routes - allow guest access with optional auth
// Rate limiting handled by generalLimiter (500 req/15min for guests)
// and authenticatedLimiter (1000 req/15min for authenticated users)
router.get("/weather/:city", optionalAuth, weatherController.getCurrentWeather);
router.get("/summary/:city", optionalAuth, weatherController.getDailySummary);
router.get("/summaries/:city", optionalAuth, weatherController.getSummaries);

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
router.get('/health/full', authenticate, requireAdmin, async (req, res) => {
  try {
    const report = await healthCheck.getFullHealth();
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
