const CircuitBreaker = require('opossum');


const defaultOptions = {
    timeout: 10000,                    // 10 seconds - if API doesn't respond, fail
    errorThresholdPercentage: 50,      // Open circuit if 50% of requests fail
    resetTimeout: 30000,               // After 30s, try again (half-open)
    rollingCountTimeout: 60000,        // Look at last 60 seconds of data
    rollingCountBuckets: 10,           // Divide 60s into 10 buckets (6s each)
    volumeThreshold: 5,                // Need at least 5 requests before opening
    name: 'defaultCircuit'
};

/**
 * Create a circuit breaker for a specific function
 * @param {Function} asyncFunction - The async function to protect
 * @param {Object} options - Circuit breaker options (optional)
 * @returns {CircuitBreaker} Configured circuit breaker
 */
function createCircuitBreaker(asyncFunction, options = {}) {
    const config = { ...defaultOptions, ...options };
    const breaker = new CircuitBreaker(asyncFunction, config);

    // Event listeners for monitoring
    breaker.on('open', () => {
        console.error(`Circuit Breaker OPENED: ${config.name}`);
        console.error(`Reason: Too many failures detected`);
    });

    breaker.on('halfOpen', () => {
        console.warn(`Circuit Breaker HALF-OPEN: ${config.name}`);
        console.warn(`Testing if service recovered...`);
    });

    breaker.on('close', () => {
        console.log(`Circuit Breaker CLOSED: ${config.name}`);
        console.log(`Service recovered and working normally`);
    });

    breaker.on('timeout', () => {
        console.error(`Circuit Breaker TIMEOUT: ${config.name}`);
    });

    breaker.on('reject', () => {
        console.error(`Circuit Breaker REJECTED (circuit open): ${config.name}`);
    });

    // for dev only, will check later
    // breaker.on('success', (result) => {
    //     console.log(`Circuit Breaker SUCCESS: ${config.name}`);
    // });

    breaker.on('failure', (error) => {
        console.error(`Circuit Breaker FAILURE: ${config.name} - ${error.message}`);
    });

    return breaker;
}

/**
 * Get circuit breaker statistics
 * @param {CircuitBreaker} breaker - The circuit breaker instance
 * @returns {Object} Statistics object
 */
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

module.exports = {
    createCircuitBreaker,
    getStats,
    defaultOptions
};