const mongoose = require('mongoose');
const weatherService = require('../services/weatherService');

/**
 * Get basic health status for regular users
 * Returns minimal information without technical details
 */
function getBasicHealth() {
  const dbState = mongoose.connection.readyState;
  const dbStatus = dbState === 1 ? 'UP' : 'DOWN';

  const circuitBreakers = typeof weatherService.getCircuitBreakerStats === 'function'
    ? weatherService.getCircuitBreakerStats()
    : {};

  // Check if any circuit breaker is open
  const anyOpenCB = Object.values(circuitBreakers || {}).some(cb => cb.state === 'OPEN');
  const healthy = dbStatus === 'UP' && !anyOpenCB;

  let status = 'operational';
  let message = 'All systems operational';

  if (dbStatus === 'DOWN') {
    status = 'maintenance';
    message = 'System is currently under maintenance';
  } else if (anyOpenCB) {
    status = 'degraded';
    message = 'Some services are experiencing issues';
  }

  return {
    statusCode: healthy ? 200 : 503,
    body: {
      status,
      message,
      timestamp: new Date().toISOString(),
    },
  };
}

/**
 * Get full health report with detailed metrics for admin
 * Returns complete system information including circuit breakers, cache, uptime
 */
async function getFullHealth() {
  const uptime = process.uptime();
  const dbState = mongoose.connection.readyState;
  const dbStatus = dbState === 1 ? 'UP' : 'DOWN';

  const circuitBreakers = typeof weatherService.getCircuitBreakerStats === 'function'
    ? weatherService.getCircuitBreakerStats()
    : {};

  const cacheStats = typeof weatherService.getCacheStats === 'function'
    ? await weatherService.getCacheStats()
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
  getBasicHealth,
  getFullHealth,
};
