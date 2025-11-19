const mongoose = require('mongoose');
const DailySummary = require('../models/DailySummary');
require('dotenv').config();

// ==========================================
// Race condition
// (Read -> Calculate in JS -> Write)
// ==========================================
async function updateRaceCondition(city, date, newTemp) {
    await new Promise(r => setTimeout(r, Math.random() * 1000));
    const doc = await DailySummary.findOne({ city, date });

    if (doc) {
        // Calculate in js
        const currentTotal = doc.avgTemp * doc.dataPointsCount;
        const newCount = doc.dataPointsCount + 1;
        const newAvg = (currentTotal + newTemp) / newCount;

        // Now write in db
        await DailySummary.updateOne(
            { city, date },
            {
                $set: {
                    avgTemp: newAvg,
                    dataPointsCount: newCount
                }
            }
        );
    }
}

// ==========================================
// Atomic update
// (Send the formation to DB and let it calculate for us)
// ==========================================
async function updateWithAtomic(city, date, newTemp) {
    await DailySummary.findOneAndUpdate(
        { city, date },
        [
            {
                $set: {
                    dataPointsCount: { $add: [{ $ifNull: ["$dataPointsCount", 0] }, 1] },

                    avgTemp: {
                        $divide: [
                            {
                                $add: [
                                    { $multiply: [{ $ifNull: ["$avgTemp", newTemp] }, { $ifNull: ["$dataPointsCount", 0] }] },
                                    newTemp
                                ]
                            },
                            { $add: [{ $ifNull: ["$dataPointsCount", 0] }, 1] }
                        ]
                    },
                    maxTemp: { $max: [{ $ifNull: ["$maxTemp", newTemp] }, newTemp] },
                    minTemp: { $min: [{ $ifNull: ["$minTemp", newTemp] }, newTemp] },
                }
            }
        ],
        { new: true, upsert: true }
    );
}


async function runComparisonTest() {
    await mongoose.connect(process.env.MONGODB_URI);

    const city = 'RaceTestCity';
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const NUM_CONCURRENT_REQUESTS = 20; // 20 request at the same time
    const EXPECTED_COUNT = 1 + NUM_CONCURRENT_REQUESTS;

    // --- SCENARIO 2: RACE CONDITION---
    console.log('='.repeat(60));
    console.log(`RACE CONDITION`);
    console.log(`Simulating ${NUM_CONCURRENT_REQUESTS} concurrent requests...`);

    await DailySummary.deleteMany({ city });
    await DailySummary.create({ city, date: today, avgTemp: 20, dataPointsCount: 1 });

    const raceCondition = [];
    for (let i = 0; i < NUM_CONCURRENT_REQUESTS; i++) {
        raceCondition.push(updateRaceCondition(city, today, 25));
    }
    await Promise.all(raceCondition);


    const raceConditionResult = await DailySummary.findOne({ city, date: today });


    console.log(`Expected Count: ${EXPECTED_COUNT}`);
    console.log(`Actual Count:   ${raceConditionResult.dataPointsCount}`);
    if (raceConditionResult.dataPointsCount !== EXPECTED_COUNT) {
        console.log(`FAIL! Loss ${EXPECTED_COUNT - raceConditionResult.dataPointsCount} request.`);
    } else {
        console.log(`Luckily 🤡`);
    }


    // --- SCENARIO 2: ATOMIC ---
    console.log('\n' + '='.repeat(60));
    console.log(`ATOMIC`);
    console.log(`Simulating ${NUM_CONCURRENT_REQUESTS} concurrent requests...`);

    await DailySummary.deleteMany({ city });
    await DailySummary.create({ city, date: today, avgTemp: 20, dataPointsCount: 1 });

    const atomic = [];
    for (let i = 0; i < NUM_CONCURRENT_REQUESTS; i++) {
        atomic.push(updateWithAtomic(city, today, 25));
    }
    await Promise.all(atomic);


    const atomicResult = await DailySummary.findOne({ city, date: today });

    console.log(`Expected Count: ${EXPECTED_COUNT}`);
    console.log(`Actual Count:   ${atomicResult.dataPointsCount}`);

    if (atomicResult.dataPointsCount === EXPECTED_COUNT) {
        console.log(`SUCCESS!`);
    } else {
        console.log(`FAIL! Loss ${EXPECTED_COUNT - atomicResult.dataPointsCount} request.`);
    }
    console.log('='.repeat(60) + '\n');

    await mongoose.connection.close();
    process.exit();
}


runComparisonTest().catch(err => {
    console.error(err);
    process.exit(1);
});