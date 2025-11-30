const CircuitBreaker = require("opossum");

const defaultOptions = {
  timeout: 15000,
  errorThresholdPercentage: 50,
  resetTimeout: 30000,
  rollingCountTimeout: 60000,
  rollingCountBuckets: 10,
  volumeThreshold: 5,
  name: "defaultCircuit",
};

const breakers = new Set();

function createCircuitBreaker(asyncFunction, options = {}) {
  const config = { ...defaultOptions, ...options };
  const breaker = new CircuitBreaker(asyncFunction, config);

  const listeners = {
    open: () => {
      console.error(`Circuit Breaker OPENED: ${config.name}`);
    },
    halfOpen: () => {
      console.warn(`Circuit Breaker HALF-OPEN: ${config.name}`);
    },
    close: () => {
      console.log(`Circuit Breaker CLOSED: ${config.name}`);
    },
    timeout: () => {
      console.error(`Circuit Breaker TIMEOUT: ${config.name}`);
    },
    reject: () => {
      // console.error(`Circuit Breaker REJECTED: ${config.name}`);
    },
    success: () => {
      // console.log(`Circuit Breaker SUCCESS: ${config.name}`);
    },
    failure: (error) => {
      // console.error(`Circuit Breaker FAILURE: ${config.name} - ${error.message}`);
    },
  };

  Object.entries(listeners).forEach(([event, handler]) => {
    breaker.on(event, handler);
  });

  breaker.cleanup = () => {
    Object.entries(listeners).forEach(([event, handler]) => {
      breaker.removeListener(event, handler);
    });
  };

  breakers.add(breaker);
  try {
    breaker._cbName =
      config.name || config.name === undefined ? config.name : "unnamed";
  } catch (e) {
    breaker._cbName = config.name || "unnamed";
  }
  return breaker;
}

function getStats(breaker) {
  const stats = breaker.stats;
  return {
    state: breaker.opened ? "OPEN" : breaker.halfOpen ? "HALF_OPEN" : "CLOSED",
    totalRequests: stats.fires,
    successfulRequests: stats.successes,
    failedRequests: stats.failures,
    rejectedRequests: stats.rejects,
    timeouts: stats.timeouts,
    successRate:
      stats.fires > 0
        ? ((stats.successes / stats.fires) * 100).toFixed(2) + "%"
        : "N/A",
    lastFailure:
      breaker.stats.latencyTimes[breaker.stats.latencyTimes.length - 1] || null,
  };
}

function cleanupAllBreakers() {
  breakers.forEach((b) => b.cleanup());
}

function getBreakerByName(name) {
  for (const b of breakers) {
    if (b._cbName === name) return b;
  }
}

/**
 * Force a circuit breaker into OPEN state by name.
 * Returns true if breaker found and opened, false otherwise.
 */
function forceOpen(name) {
  const b = getBreakerByName(name);
  if (!b) return false;
  if (typeof b.open === "function") {
    b.open();
    return true;
  }
  return false;
}

/**
 * Force a circuit breaker into CLOSED state by name.
 * Returns true if breaker found and closed, false otherwise.
 */
function forceClose(name) {
  const b = getBreakerByName(name);
  if (!b) return false;
  if (typeof b.close === "function") {
    b.close();
    return true;
  }
  return false;
}

process.on("exit", cleanupAllBreakers);
process.on("SIGINT", () => process.exit());
process.on("SIGTERM", () => process.exit());

module.exports = {
  createCircuitBreaker,
  getStats,
  defaultOptions,
  breakers,
  getBreakerByName,
  forceOpen,
  forceClose,
};
