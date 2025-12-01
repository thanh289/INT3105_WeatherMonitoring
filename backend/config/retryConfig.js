const axios = require('axios');
const axiosRetry = require('axios-retry');


const retryAxios = axios.create({
    timeout: 10000, // 10 second timeout per request
});


axiosRetry.default(retryAxios, {
    retries: 2, // Total of 3 attempts (1 initial + 2 retries)

    retryDelay: (retryCount) => {
        // Simple fixed 1 second delay - sufficient for small apps
        const delay = 1000;
        console.log(`[Retry ${retryCount}/2] Waiting ${delay}ms`);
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

module.exports = {
    retryAxios,           // Default configured axios with retry
};