/**
 * Script to update cityQuota for all existing users to 20
 * Usage: node backend/scripts/updateCityQuota.js
 */

require("dotenv").config();
const mongoose = require("mongoose");
const User = require("../models/User");

const updateCityQuota = async () => {
    try {
        // Connect to MongoDB
        await mongoose.connect(process.env.MONGODB_URI);
        console.log("Connected to MongoDB");

        // Find all users with cityQuota less than 20
        const usersToUpdate = await User.find({
            $or: [
                { cityQuota: { $lt: 20 } },
                { cityQuota: { $exists: false } }
            ]
        });

        console.log(`Found ${usersToUpdate.length} users to update\n`);

        if (usersToUpdate.length === 0) {
            console.log("All users already have cityQuota = 20 or higher");
            process.exit(0);
        }

        // Update each user
        let updated = 0;
        for (const user of usersToUpdate) {
            const oldQuota = user.cityQuota || 0;
            user.cityQuota = 20;
            await user.save();

            console.log(`Updated ${user.email}: ${oldQuota} → 20`);
            updated++;
        }

        console.log(`\nSuccessfully updated ${updated} users to cityQuota = 20`);
        process.exit(0);
    } catch (error) {
        console.error("Error:", error.message);
        process.exit(1);
    }
};

updateCityQuota();
