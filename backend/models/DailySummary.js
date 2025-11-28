const mongoose = require("mongoose");

const DailySummarySchema = new mongoose.Schema({
  city: String,
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: false, // Optional: có thể null cho shared data
  },
  date: Date,
  avgTemp: Number,
  maxTemp: Number,
  minTemp: Number,
  avgHumidity: Number,
  avgWindSpeed: Number,
  dominantCondition: String,
  dataPointsCount: { type: Number, default: 0 },
  weatherConditions: {
    type: Map,
    of: Number,
    default: {},
  },
});

// add index for better performance
DailySummarySchema.index({ city: 1, date: -1 });
DailySummarySchema.index({ userId: 1, city: 1, date: -1 });
DailySummarySchema.index({ date: -1 });

module.exports = mongoose.model("DailySummary", DailySummarySchema);
