const express = require("express");
const router = express.Router();
const weatherController = require("../controllers/weatherController");
const { authenticate, optionalAuth } = require("../middleware/auth");

// Weather data routes - require authentication
router.get("/weather/:city", authenticate, weatherController.getCurrentWeather);
router.get("/summary/:city", authenticate, weatherController.getDailySummary);
router.get("/summaries/:city", authenticate, weatherController.getSummaries);

// Alert route requires authentication
router.post("/setAlert", authenticate, weatherController.setAlert);

module.exports = router;
