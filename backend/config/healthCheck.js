const mongoose = require('mongoose');
const weatherService = require('../services/weatherService');

/**
 * Build a health report object used by the /api/health endpoint.
 * Returns an object with { statusCode, body } so routes can respond directly.
 */
function getHealthReport() {
  const uptime = process.uptime();
  const dbState = mongoose.connection.readyState; // 1 = connected
  const dbStatus = dbState === 1 ? 'UP' : 'DOWN';

  const circuitBreakers = typeof weatherService.getCircuitBreakerStats === 'function'
    ? weatherService.getCircuitBreakerStats()
    : {};

  const cacheStats = typeof weatherService.getCacheStats === 'function'
    ? weatherService.getCacheStats()
    : { hitRate: 'N/A', cacheSize: 0 };

  const checks = {
    server: 'UP',
    database: dbStatus,
    circuitBreakers,
    cache: cacheStats,
  };

  // Consider unhealthy if DB is down or any circuit breaker is OPEN
  const anyOpenCB = Object.values(circuitBreakers || {}).some(cb => cb.state === 'OPEN');
  const healthy = dbStatus === 'UP' && !anyOpenCB;

  const body = {
    uptime: Math.floor(uptime),
    message: healthy ? 'OK' : 'DEGRADED',
    timestamp: new Date().toISOString(),
    checks,
  };

  return {
    healthy,
    statusCode: healthy ? 200 : 503,
    body,
  };
}

module.exports = {
  getHealthReport,
};
