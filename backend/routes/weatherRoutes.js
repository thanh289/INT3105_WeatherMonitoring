const express = require("express");
const router = express.Router();
const weatherController = require("../controllers/weatherController");
const { authenticate, optionalAuth } = require("../middleware/auth");

// Weather data routes - allow guest access with optional auth
router.get("/weather/:city", optionalAuth, weatherController.getCurrentWeather);
router.get("/summary/:city", optionalAuth, weatherController.getDailySummary);
router.get("/summaries/:city", optionalAuth, weatherController.getSummaries);

// Public route for default cities (guest mode)
router.get("/guest/cities", weatherController.getGuestCities);

// Alert route requires authentication
router.post("/setAlert", authenticate, weatherController.setAlert);

module.exports = router;
