const axios = require('axios');
const axiosRetry = require('axios-retry');

const retryAxios = axios.create({
    timeout: 10000,
});

axiosRetry.default(retryAxios, {
    retries: 2,
    retryDelay: (retryCount) => {
        const delay = 1000;
        console.log(`[Retry ${retryCount}/2] Waiting ${delay}ms`);
        return delay;
    },

    retryCondition: (error) => {
        if (axiosRetry.isNetworkOrIdempotentRequestError(error)) return true;

        if (error.response) {
            const status = error.response.status;
            if (status >= 400 && status < 500) {
                return status === 429;
            }
            if (status >= 500 && status < 600) return true;
        }
        return false;
    },
    onRetry: (retryCount) => {
        if (retryCount === 2) {
            console.error('[Max Retries] Failed to fetch data');
        }
    },
    shouldResetTimeout: true
});

module.exports = {
    retryAxios,           // Default configured axios with retry
};