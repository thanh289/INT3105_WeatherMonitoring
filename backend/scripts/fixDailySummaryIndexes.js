// Script to fix DailySummary indexes - Add userId field
const mongoose = require("mongoose");
require("dotenv").config();

async function fixDailySummaryIndexes() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log("Connected to MongoDB");

    const db = mongoose.connection.db;
    const collection = db.collection("dailysummaries");

    // List current indexes
    const indexes = await collection.indexes();
    console.log("\nCurrent indexes:");
    indexes.forEach((idx) => {
      console.log(
        `- ${idx.name}:`,
        JSON.stringify(idx.key),
        idx.unique ? "(UNIQUE)" : ""
      );
    });

    // Drop old indexes (keep _id)
    const indexesToDrop = indexes
      .filter((idx) => idx.name !== "_id_")
      .map((idx) => idx.name);

    if (indexesToDrop.length > 0) {
      console.log("\nDropping old indexes:", indexesToDrop);
      for (const indexName of indexesToDrop) {
        await collection.dropIndex(indexName);
        console.log(`✓ Dropped: ${indexName}`);
      }
    }

    // Add userId field to existing documents (null for shared data)
    console.log("\nUpdating existing documents...");
    const updateResult = await collection.updateMany(
      { userId: { $exists: false } },
      { $set: { userId: null } }
    );
    console.log(
      `✓ Updated ${updateResult.modifiedCount} documents with userId=null`
    );

    // Create new indexes
    console.log("\nCreating new indexes...");
    await collection.createIndex({ city: 1, date: -1 });
    console.log("✓ Created: city_1_date_-1");

    await collection.createIndex({ userId: 1, city: 1, date: -1 });
    console.log("✓ Created: userId_1_city_1_date_-1");

    await collection.createIndex({ date: -1 });
    console.log("✓ Created: date_-1");

    // Verify
    const newIndexes = await collection.indexes();
    console.log("\nNew indexes:");
    newIndexes.forEach((idx) => {
      console.log(
        `- ${idx.name}:`,
        JSON.stringify(idx.key),
        idx.unique ? "(UNIQUE)" : ""
      );
    });

    console.log("\n✅ DailySummary indexes fixed successfully!");
    process.exit(0);
  } catch (error) {
    console.error("Error:", error);
    process.exit(1);
  }
}

fixDailySummaryIndexes();
