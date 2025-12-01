const mongoose = require("mongoose");
const path = require("path");
const User = require("../models/User");
require("dotenv").config({ path: path.join(__dirname, "../../.env") });

const updateCityQuota = async () => {
    try {
        console.log("Connecting to MongoDB...");
        await mongoose.connect(process.env.MONGODB_URI);
        console.log("MongoDB Connected");

        const result = await User.updateMany(
            { cityQuota: { $gt: 20 } },
            { $set: { cityQuota: 20 } }
        );

        console.log(`\nUpdated ${result.modifiedCount} users to cityQuota = 20`);

        const allUsers = await User.find({}, "email cityQuota role").sort({
            role: -1,
        });
        console.log("\nAll users after update:");
        allUsers.forEach((user) => {
            console.log(
                `   ${user.email} - Quota: ${user.cityQuota} (${user.role})`
            );
        });

        await mongoose.connection.close();
        console.log("\nConnection closed");
        process.exit(0);
    } catch (error) {
        console.error("Error:", error);
        await mongoose.connection.close();
        process.exit(1);
    }
};

updateCityQuota();
