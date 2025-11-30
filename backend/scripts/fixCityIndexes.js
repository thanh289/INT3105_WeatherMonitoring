// Script to fix City indexes - Remove old unique constraint on name
const mongoose = require("mongoose");
require("dotenv").config();

async function fixCityIndexes() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log("Connected to MongoDB");

    const db = mongoose.connection.db;
    const collection = db.collection("cities");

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

    console.log("\nDropping indexes:", indexesToDrop);
    for (const indexName of indexesToDrop) {
      await collection.dropIndex(indexName);
      console.log(`✓ Dropped: ${indexName}`);
    }

    // Recreate correct indexes
    console.log("\nCreating new indexes...");
    await collection.createIndex({ userId: 1, name: 1 }, { unique: true });
    console.log("✓ Created: userId_1_name_1 (unique)");

    await collection.createIndex({ userId: 1, isActive: 1 });
    console.log("✓ Created: userId_1_isActive_1");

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

    console.log("\n✅ Indexes fixed successfully!");
    process.exit(0);
  } catch (error) {
    console.error("Error:", error);
    process.exit(1);
  }
}

fixCityIndexes();
