const axios = require('axios');
const axiosRetry = require('axios-retry');

/**
 * Configure axios with retry logic
 * 
 * 1st attempt: Immediate
 * 2nd attempt: Wait ~1 second (exponential backoff)
 * 3rd attempt: Wait ~2 seconds
 * 4th attempt: Wait ~4 seconds (if retries = 3)
 */


const retryAxios = axios.create({
    timeout: 10000, // 10 second timeout per request
});

// Configure retry behavior
axiosRetry.default(retryAxios, {
    retries: 3, // Total of 4 attempts (1 original + 3 retries)

    // Exponential backoff: delay doubles each time
    retryDelay: (retryCount, error) => {
        // Use full jitter strategy for better retry
        const baseDelay = Math.pow(2, retryCount) * 1000; // 1s, 2s, 4s, 8s
        const maxDelay = baseDelay;

        // Full jitter: random từ 0 đến maxDelay
        const delay = Math.random() * maxDelay;

        console.log(`Retry ${retryCount} after ${delay.toFixed(0)}ms (max: ${maxDelay}ms)`);
        return delay;
    },


    retryCondition: (error) => {
        // Retry on network errors
        if (axiosRetry.isNetworkOrIdempotentRequestError(error)) {
            console.log('Network error detected - retry');
            return true;
        }

        // Retry on specific HTTP status codes
        if (error.response) {
            const status = error.response.status;

            // Rate limiting (OpenWeatherMap returns 429)
            if (status === 429) {
                console.log('Rate limited (429) - retry with backoff');
                return true;
            }

            // Server errors (5xx) - server might be temporarily down
            if (status >= 500 && status < 600) {
                console.log(`Server error (${status}) - retry`);
                return true;
            }

            // Too Many Requests
            if (status === 503) {
                console.log('Service unavailable (503) - retry');
                return true;
            }
        }

        // No retry on 4xx errors
        // 404 = City not found
        // 401 = Invalid API key
        if (error.response && error.response.status >= 400 && error.response.status < 500) {
            console.log(`Client error (${error.response.status}) - NOT retry`);
            return false;
        }

        return false;
    },

    // After all retries
    onRetry: (retryCount, error, requestConfig) => {
        console.warn(`Retry ${retryCount} for ${requestConfig.url}`);

        if (retryCount === 3) {
            console.error('Max retries reached');
        }
    },

    shouldResetTimeout: true // Reset timeout between retries
});


/**
 * Retry configuration for different scenarios
 */
const retryConfigs = {
    // For critical API calls (weather data)
    critical: {
        retries: 5,
        retryDelay: axiosRetry.exponentialDelay,
        retryCondition: (error) => {
            return axiosRetry.isNetworkOrIdempotentRequestError(error) ||
                (error.response && [429, 503, 500, 502, 504].includes(error.response.status));
        }
    },

    // For less critical calls (optional data)
    standard: {
        retries: 3,
        retryDelay: axiosRetry.exponentialDelay,
        retryCondition: axiosRetry.isNetworkOrIdempotentRequestError
    },

    // For non-critical calls 
    minimal: {
        retries: 1,
        retryDelay: (retryCount) => 1000, // Fixed 1s delay
        retryCondition: (error) => {
            return error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT';
        }
    }
};

/**
 * Create axios instance with custom retry config
 * @param {string} configType - Type of retry config (critical/standard/minimal)
 * @returns {axios} Configured axios instance
 */
function createRetryAxios(configType = 'standard') {
    const instance = axios.create({
        timeout: 10000,
    });

    const config = retryConfigs[configType] || retryConfigs.standard;
    axiosRetry(instance, config);

    return instance;
}

module.exports = {
    retryAxios,           // Default configured axios
    createRetryAxios,     // Factory for custom configs
    retryConfigs          // Available configurations
};