const express = require("express");
const router = express.Router();
const weatherController = require("../controllers/weatherController");
const weatherService = require("../services/weatherService");
const mongoose = require("mongoose");

router.get("/weather/:city", weatherController.getCurrentWeather);
router.get("/summary/:city", weatherController.getDailySummary);
router.get("/summaries/:city", weatherController.getSummaries);
router.post("/setAlert", weatherController.setAlert);

// Health check endpoint
router.get('/health', async (req, res) => {
	try {
		const uptime = process.uptime();
		const dbState = mongoose.connection.readyState; // 1 = connected
		const dbStatus = dbState === 1 ? 'UP' : 'DOWN';
		const circuitBreakers = weatherService.getCircuitBreakerStats();
		const cacheStats = weatherService.getCacheStats ? weatherService.getCacheStats() : { hitRate: 'N/A', cacheSize: 0 };

		const checks = {
			server: 'UP',
			database: dbStatus,
			circuitBreakers,
			cache: cacheStats,
		};

		// Determine overall status: if DB down or any CB is OPEN -> 503
		const anyOpenCB = Object.values(circuitBreakers).some(cb => cb.state === 'OPEN');
		const healthy = dbStatus === 'UP' && !anyOpenCB;

		res.status(healthy ? 200 : 503).json({
			uptime: Math.floor(uptime),
			message: healthy ? 'OK' : 'DEGRADED',
			timestamp: new Date().toISOString(),
			checks,
		});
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
