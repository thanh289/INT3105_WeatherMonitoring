const axios = require('axios');
const axiosRetry = require('axios-retry');


const retryAxios = axios.create({
    timeout: 10000, // 10 second timeout per request
});


axiosRetry.default(retryAxios, {
    retries: 2, // Total of 3 attempts (reduced from 4 to avoid excessive wait)

    retryDelay: (retryCount, error) => {
        // Use full jitter strategy for better retry
        const baseDelay = Math.pow(2, retryCount) * 1000; // 1s, 2s, 4s, 8s
        const maxDelay = baseDelay;

        // Full jitter: random từ 0 đến maxDelay
        const delay = Math.random() * maxDelay;

        console.log(`[Retry ${retryCount}/2] Waiting ${delay.toFixed(0)}ms`);
        return delay;
    },


    retryCondition: (error) => {
        if (axiosRetry.isNetworkOrIdempotentRequestError(error)) {
            // console.log('Network error detected - retry');
            return true;
        }

        if (error.response) {
            const status = error.response.status;

            if (status >= 400 && status < 500) {
                if (status === 429) {
                    // console.log('Rate limited (429) - will retry with backoff');
                    return true;
                }

                // Other 4xx - NO retry (404, 401, etc.)
                // console.log(`Client error (${status}) - will NOT retry`);
                return false;
            }

            if (status >= 500 && status < 600) {
                if (status === 503) {
                    // console.log('Service unavailable (503) - retry');
                    return true;
                }
                // console.log(`Server error (${status}) - will retry`);
                return true;
            }

        }



        return false;
    },

    // After all retries
    onRetry: (retryCount, error, requestConfig) => {
        if (retryCount === 2) {
            console.error('[Max Retries] Failed to fetch data');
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