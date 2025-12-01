const CircuitBreaker = require('opossum');

const defaultOptions = {
    timeout: 10000,
    errorThresholdPercentage: 70,
    resetTimeout: 30000,
    rollingCountTimeout: 60000,
    rollingCountBuckets: 10,
    volumeThreshold: 5,
    name: 'defaultCircuit'
};

const breakers = new Set();
function createCircuitBreaker(asyncFunction, options = {}) {
    const config = { ...defaultOptions, ...options };
    const breaker = new CircuitBreaker(asyncFunction, config);

    const listeners = {
        open: () => console.error(`Circuit Breaker OPENED: ${config.name}`),
        halfOpen: () => console.warn(`Circuit Breaker HALF-OPEN: ${config.name}`),
        close: () => console.log(`Circuit Breaker CLOSED: ${config.name}`),
        timeout: () => console.error(`Circuit Breaker TIMEOUT: ${config.name}`),
    };


    Object.entries(listeners).forEach(([event, handler]) => breaker.on(event, handler));

    breaker.cleanup = () => {
        Object.entries(listeners).forEach(([event, handler]) => breaker.removeListener(event, handler));
    };

    breakers.add(breaker);
    return breaker;
}
function getStats(breaker) {
    const stats = breaker.stats;
    return {
        state: breaker.opened ? 'OPEN' : breaker.halfOpen ? 'HALF_OPEN' : 'CLOSED',
        totalRequests: stats.fires,
        successfulRequests: stats.successes,
        failedRequests: stats.failures,
        rejectedRequests: stats.rejects,
        timeouts: stats.timeouts,
        successRate: stats.fires > 0
            ? ((stats.successes / stats.fires) * 100).toFixed(2) + '%'
            : 'N/A',
        lastFailure: breaker.stats.latencyTimes[breaker.stats.latencyTimes.length - 1] || null
    };
}

// Cleanup all breakers on process exit
function cleanupAllBreakers() {
    breakers.forEach(b => b.cleanup());
}

process.on('exit', cleanupAllBreakers);
process.on('SIGINT', () => process.exit());
process.on('SIGTERM', () => process.exit());

module.exports = {
    createCircuitBreaker,
    getStats,
    defaultOptions,
    breakers
};