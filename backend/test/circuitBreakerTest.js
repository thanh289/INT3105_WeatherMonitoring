// tests/circuitBreakerTest.js

require('dotenv').config();
const weatherService = require('../services/weatherService');
const { retryAxios } = require('../config/retryConfig');

/**
 * UNIT TESTS for Circuit Breaker + Retry
 * Quick validation during development
 */

// ============================================
// TEST 1: Normal Operation (Circuit CLOSED)
// ============================================
async function testNormalOperation() {
    console.log('\n' + '='.repeat(60));
    console.log('TEST 1: Normal Operation (CB CLOSED)');
    console.log('='.repeat(60));

    try {
        const data = await weatherService.fetchWeatherData('Hanoi');
        console.log('SUCCESS: Weather data fetched');
        console.log(`Temperature: ${data.main.temp}°C`);
        console.log(`Condition: ${data.weather[0].main}`);

        const stats = weatherService.getCircuitBreakerStats();
        console.log(`CB State: ${stats.weatherAPI.state}`);
        console.log(`Success Rate: ${stats.weatherAPI.stats.successRate}`);

        return stats.weatherAPI.state === 'CLOSED';
    } catch (error) {
        console.error('FAILED:', error.message);
        return false;
    }
}


// ============================================
// TEST 3: Invalid City (No Retry on 404)
// ============================================
async function testInvalidCity() {
    console.log('\n' + '='.repeat(60));
    console.log('TEST 3: Invalid City (Should NOT retry, CB should Ignore)');
    console.log('='.repeat(60));

    try {
        await weatherService.fetchWeatherData('InvalidCityXYZ123');
        console.error('FAILED: Should have thrown error');
        return false;
    } catch (error) {
        if (error.message.includes('not found')) {
            if (error.message.includes('not found')) {
                console.log('SUCCESS: Correctly rejected');

                // Check stats: Failures should not increase (filter 404)
                const stats = weatherService.getCircuitBreakerStats();
                console.log(`CB State: ${stats.weatherAPI.state} (Should be CLOSED)`);

                return true;
            }
            console.error('FAILED: Wrong error type');
            return false;
        }
    }
}


// ============================================
// TEST 4: Circuit Opens After SYSTEM Failures (500)
// ============================================
async function testCircuitOpens() {
    console.log('\n' + '='.repeat(60));
    console.log('TEST 4: Circuit Opens After SYSTEM Failures (Mocking 500)');
    console.log('='.repeat(60));

    // 1. LƯU LẠI HÀM GỐC   
    const originalGet = retryAxios.get;

    // 2. Ghi đè hàm get để luôn trả về lỗi 500 (Server Error)
    retryAxios.get = async () => {
        const error = new Error('Mocked Internal Server Error');
        error.response = { status: 500 };
        throw error;
    };

    let failures = 0;
    const maxAttempts = 10;
    let testPassed = false;

    try {
        for (let i = 0; i < maxAttempts; i++) {
            try {
                process.stdout.write(`Attempt ${i + 1}... `);
                await weatherService.fetchWeatherData(`MockCity`);
            } catch (error) {
                failures++;
                console.log(`Failed as expected (${error.message})`);

                const stats = weatherService.getCircuitBreakerStats();

                if (stats.weatherAPI.state === 'OPEN') {
                    console.log('\n>>> CIRCUIT BREAKER OPENED SUCCESS! <<<');
                    console.log(`Opened after ${failures} failures`);
                    testPassed = true;
                    break;
                }
            }

            await sleep(100);
        }
    } finally {
        // clean up
        retryAxios.get = originalGet;
        console.log('\n(Restored original Axios behavior)');
    }

    if (testPassed) return true;

    console.log('\nWARNING: CB did not open. Check threshold configuration.');
    return false;
}



// ============================================
// Helper Function
// ============================================
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// ============================================
// RUN ALL TESTS
// ============================================
async function runAllTests() {
    console.log('\n' + '█'.repeat(60));
    console.log('CIRCUIT BREAKER + RETRY - UNIT TESTS');
    console.log('█'.repeat(60));

    const results = {
        normalOperation: await testNormalOperation(),
        invalidCity: await testInvalidCity(),
        circuitOpens: await testCircuitOpens(), // Test này giờ đã mock 500
    };

    // Summary
    console.log('\n' + '='.repeat(60));
    console.log('TEST SUMMARY');
    Object.entries(results).forEach(([test, result]) => {
        console.log(`${test}: ${result ? 'PASSED' : 'FAILED'}`);
    });
}

// Run if executed directly
if (require.main === module) {
    runAllTests().catch(error => {
        console.error('\nTest suite crashed:', error);
        process.exit(1);
    });
}

// Export for use in other tests
// module.exports = {
//     testNormalOperation,
//     testInvalidCity,
//     testCircuitOpens,
// };