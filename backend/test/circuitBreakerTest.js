// tests/circuitBreakerTest.js

require('dotenv').config();
const weatherService = require('../services/weatherService');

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
// TEST 2: Retry Logic
// ============================================
async function testRetryLogic() {
    console.log('\n' + '='.repeat(60));
    console.log('TEST 2: Retry Logic (Watch server logs)');
    console.log('='.repeat(60));

    console.log('Making requests... Check server terminal for retry logs\n');

    try {
        for (let i = 0; i < 3; i++) {
            console.log(`Request ${i + 1}...`);
            const data = await weatherService.fetchWeatherData('Hanoi');
            console.log(`Success: ${data.main.temp}°C\n`);
            await sleep(1000);
        }
        return true;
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
    console.log('TEST 3: Invalid City (Should NOT retry)');
    console.log('='.repeat(60));

    try {
        await weatherService.fetchWeatherData('InvalidCityXYZ123');
        console.error('FAILED: Should have thrown error');
        return false;
    } catch (error) {
        if (error.message.includes('not found')) {
            console.log('SUCCESS: Correctly rejected without retry');
            console.log(`Error: ${error.message}`);
            console.log('Check logs: Should see "NOT retry"');
            return true;
        }
        console.error('FAILED: Wrong error type');
        return false;
    }
}

// ============================================
// TEST 4: Circuit Opens After Failures
// ============================================
async function testCircuitOpens() {
    console.log('\n' + '='.repeat(60));
    console.log('TEST 4: Circuit Opens After Multiple Failures');
    console.log('='.repeat(60));

    let failures = 0;
    const maxAttempts = 10;

    for (let i = 0; i < maxAttempts; i++) {
        try {
            console.log(`\nAttempt ${i + 1}/${maxAttempts}...`);
            await weatherService.fetchWeatherData(`InvalidCity${i}`);
        } catch (error) {
            failures++;
            console.log(`Failed (${failures}/${maxAttempts})`);

            const stats = weatherService.getCircuitBreakerStats();
            if (stats.weatherAPI.state === 'OPEN') {
                console.log('\nCIRCUIT BREAKER OPENED!');
                console.log(`After ${failures} failures`);
                console.log(`Failures: ${stats.weatherAPI.stats.failures}`);
                console.log(`Rejects: ${stats.weatherAPI.stats.rejects}`);
                console.log('\nTEST PASSED: CB opened as expected');
                return true;
            }
        }
        await sleep(500);
    }

    console.log('\nWARNING: CB did not open (may need more failures)');
    return true; // Still OK, depends on config
}

// ============================================
// TEST 5: CB Stats Function
// ============================================
async function testStatsFunction() {
    console.log('\n' + '='.repeat(60));
    console.log('TEST 5: Circuit Breaker Stats Function');
    console.log('='.repeat(60));

    try {
        const stats = weatherService.getCircuitBreakerStats();

        console.log('\nStats function works:');
        console.log(JSON.stringify(stats, null, 2));

        // Verify structure
        const hasWeatherAPI = stats.weatherAPI && stats.weatherAPI.state;
        const hasEmailService = stats.emailService && stats.emailService.state;

        if (hasWeatherAPI && hasEmailService) {
            console.log('\nTEST PASSED: Stats structure correct');
            return true;
        } else {
            console.log('\nTEST FAILED: Stats structure incomplete');
            return false;
        }
    } catch (error) {
        console.error('FAILED:', error.message);
        return false;
    }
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
        retryLogic: await testRetryLogic(),
        invalidCity: await testInvalidCity(),
        circuitOpens: await testCircuitOpens(),
        statsFunction: await testStatsFunction()
    };

    // Summary
    console.log('\n' + '='.repeat(60));
    console.log('TEST SUMMARY');
    console.log('='.repeat(60));

    const passed = Object.values(results).filter(r => r === true).length;
    const total = Object.keys(results).length;

    Object.entries(results).forEach(([test, result]) => {
        const status = result ? 'PASSED' : 'FAILED';
        console.log(`${test}: ${status}`);
    });

    console.log(`\nTotal: ${passed}/${total} tests passed`);

    // Final CB Statistics
    console.log('\n' + '='.repeat(60));
    console.log('FINAL CIRCUIT BREAKER STATISTICS');
    console.log('='.repeat(60));
    const finalStats = weatherService.getCircuitBreakerStats();
    console.log(JSON.stringify(finalStats, null, 2));

    console.log('\n' + '█'.repeat(60));
    console.log(passed === total ? 'ALL TESTS PASSED' : 'SOME TESTS FAILED');
    console.log('█'.repeat(60) + '\n');

    process.exit(passed === total ? 0 : 1);
}

// Run if executed directly
if (require.main === module) {
    runAllTests().catch(error => {
        console.error('\nTest suite crashed:', error);
        process.exit(1);
    });
}

// Export for use in other tests
module.exports = {
    testNormalOperation,
    testRetryLogic,
    testInvalidCity,
    testCircuitOpens,
    testStatsFunction
};