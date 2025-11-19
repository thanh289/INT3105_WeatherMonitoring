require('dotenv').config();
const mongoose = require('mongoose');
const DailySummary = require('../models/DailySummary');
const { normalizeCityName } = require('../utils/utils');

const testCases = [
    // Standard
    { input: 'Hanoi', expected: 'Hanoi' },
    { input: 'hanoi', expected: 'Hanoi' },
    { input: 'HANOI', expected: 'Hanoi' },
    { input: '  hanoi  ', expected: 'Hanoi' },

    // Multi-word
    { input: 'ho chi minh', expected: 'Ho Chi Minh' },
    { input: 'HO CHI MINH', expected: 'Ho Chi Minh' },
    { input: 'Ho Chi Minh', expected: 'Ho Chi Minh' },
    { input: '  ho chi minh  ', expected: 'Ho Chi Minh' },

    // Other cities
    { input: 'haiphong', expected: 'Haiphong' },
    { input: 'can tho', expected: 'Can Tho' },
    { input: 'BIEN HOA', expected: 'Bien Hoa' },
    { input: 'nha trang', expected: 'Nha Trang' },
    { input: 'buon ma thuot', expected: 'Buon Ma Thuot' },
    { input: 'vung tau', expected: 'Vung Tau' },
];


function findWithRegExp(city) {
    return new RegExp(`^${city}$`, "i");
}

function findWithNormalization(city) {
    return normalizeCityName(city);
}



// ==========================================
// TEST 1: Performance Benchmark
// ==========================================
function testPerformance() {
    console.log('\n' + '='.repeat(70));
    console.log('TEST 1: PERFORMANCE - Speed comparison (10,000 iterations)');
    console.log('='.repeat(70));

    const iterations = 10000;
    const testInputs = testCases.map(t => t.input);

    // Warm-up (avoid JIT compilation affecting results)
    for (let i = 0; i < 100; i++) {
        findWithRegExp(testInputs[i % testInputs.length]);
        findWithNormalization(testInputs[i % testInputs.length]);
    }

    // Test RegExp method
    const regexpStart = performance.now();
    for (let i = 0; i < iterations; i++) {
        const city = testInputs[i % testInputs.length];
        findWithRegExp(city);
    }
    const regexpTime = performance.now() - regexpStart;

    // Test Normalization method
    const normalizeStart = performance.now();
    for (let i = 0; i < iterations; i++) {
        const city = testInputs[i % testInputs.length];
        findWithNormalization(city);
    }
    const normalizeTime = performance.now() - normalizeStart;

    console.log(`\nRegExp Method:         ${regexpTime.toFixed(2)}ms`);
    console.log(`Normalization Method:   ${normalizeTime.toFixed(2)}ms`);

    const diff = ((regexpTime - normalizeTime) / regexpTime * 100).toFixed(1);
    if (normalizeTime < regexpTime) {
        console.log(`\nNormalization is ${diff}% FASTER`);
    } else {
        console.log(`\nRegExp is ${Math.abs(diff)}% FASTER`);
    }

    return { regexpTime, normalizeTime };
}


// ==========================================
// TEST 2: Memory Usage
// ==========================================
function testMemoryUsage() {
    console.log('\n' + '='.repeat(70));
    console.log('TEST 2: MEMORY - Object creation overhead');
    console.log('='.repeat(70));

    const iterations = 10000;
    const testInput = 'ho chi minh';

    // Test RegExp (creates new RegExp object each time)
    const startMem = process.memoryUsage().heapUsed;
    const regexps = [];
    for (let i = 0; i < iterations; i++) {
        regexps.push(findWithRegExp(testInput));
    }
    const endMem = process.memoryUsage().heapUsed;
    const regexpUsed = Math.max(0, endMem - startMem);

    regexps.length = 0;
    if (global.gc) global.gc();

    // Test Normalization (returns string)
    const startMemNorm = process.memoryUsage().heapUsed;
    const normalized = [];
    for (let i = 0; i < iterations; i++) {
        normalized.push(findWithNormalization(testInput));
    }
    const endMemNorm = process.memoryUsage().heapUsed;
    const normUsed = Math.max(0, endMemNorm - startMemNorm);

    console.log(`\nRegExp Allocation:        ${(regexpUsed / 1024 / 1024).toFixed(2)} MB`);
    console.log(`Normalization Allocation: ${(normUsed / 1024 / 1024).toFixed(2)} MB`);

    const memDiff = ((regexpUsed - normUsed) / regexpUsed * 100).toFixed(1);
    if (normUsed < regexpUsed) {
        console.log(`\n→ Normalization uses ${memDiff}% less memory`);
    } else {
        console.log(`\n→ RegExp uses ${Math.abs(memDiff)}% less memory`);
    }
}


// ==========================================
// TEST 4: Database Query Performance
// ==========================================
async function testDatabaseQueries() {
    console.log('\n' + '='.repeat(70));
    console.log('TEST 4: DATABASE - Query performance comparison');
    console.log('='.repeat(70));

    await mongoose.connect(process.env.MONGODB_URI);

    const testCity = 'hanoi';
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Ensure test data exists
    await DailySummary.deleteMany({ city: /hanoi/i });
    await DailySummary.create({
        city: 'Hanoi',
        date: today,
        avgTemp: 25,
        dataPointsCount: 1
    });

    const iterations = 100;

    // Test RegExp query
    const regexpStart = performance.now();
    for (let i = 0; i < iterations; i++) {
        await DailySummary.findOne({
            city: new RegExp(`^${testCity}$`, "i"),
            date: today
        });
    }
    const regexpTime = performance.now() - regexpStart;

    // Test Normalized query
    const normalizedCity = normalizeCityName(testCity);
    const normalizeStart = performance.now();
    for (let i = 0; i < iterations; i++) {
        await DailySummary.findOne({
            city: normalizedCity,
            date: today
        });
    }
    const normalizeTime = performance.now() - normalizeStart;

    console.log(`\nRegExp Query:     ${regexpTime.toFixed(2)}ms (${iterations} queries)`);
    console.log(`Normalized Query:  ${normalizeTime.toFixed(2)}ms (${iterations} queries)`);

    const dbDiff = ((regexpTime - normalizeTime) / regexpTime * 100).toFixed(1);
    if (normalizeTime < regexpTime) {
        console.log(`\nNormalized queries are ${dbDiff}% FASTER`);
    }

    // Cleanup
    await DailySummary.deleteMany({ city: /hanoi/i });
    await mongoose.connection.close();
}




// ==========================================
// MAIN: Run All Tests
// ==========================================
async function runAllTests() {
    console.log('\n' + '█'.repeat(70));
    console.log('CITY NORMALIZATION vs REGEXP - COMPREHENSIVE BENCHMARK');
    console.log('█'.repeat(70));



    // Run all tests
    testPerformance();
    testMemoryUsage();
    await testDatabaseQueries();

}


// Run if executed directly
if (require.main === module) {
    runAllTests()
        .then(() => {
            console.log('All tests completed');
            process.exit(0);
        })
        .catch(error => {
            console.error('\nTest suite failed:', error);
            process.exit(1);
        });
}

