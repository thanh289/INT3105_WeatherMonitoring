/**
 * Script to list all admin users
 * Usage: node backend/scripts/listAdmins.js
 */

require("dotenv").config();
const mongoose = require("mongoose");
const User = require("../models/User");

const listAdmins = async () => {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI);
    console.log("Connected to MongoDB");

    // Find all admin users
    const admins = await User.find({ role: "admin" }).select("-password");

    if (admins.length === 0) {
      console.log("No admin users found");
      process.exit(0);
    }

    console.log(`\n📋 Found ${admins.length} admin user(s):\n`);
    admins.forEach((admin, index) => {
      console.log(`${index + 1}. ${admin.name || "No name"}`);
      console.log(`   Email: ${admin.email}`);
      console.log(`   Role: ${admin.role}`);
      console.log(`   City Quota: ${admin.cityQuota}`);
      console.log(`   Created: ${admin.createdAt.toLocaleDateString()}`);
      console.log("");
    });

    process.exit(0);
  } catch (error) {
    console.error("Error:", error.message);
    process.exit(1);
  }
};

listAdmins();
