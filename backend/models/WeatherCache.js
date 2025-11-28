const mongoose = require("mongoose");

const WeatherCacheSchema = new mongoose.Schema({
  city: { type: String, required: true, index: true },
  data: { type: mongoose.Schema.Types.Mixed, required: true },
  updatedAt: { type: Date, default: Date.now },
  // expiresAt is used by MongoDB TTL index to automatically remove stale cache documents
  expiresAt: { type: Date, required: true, index: true },
});

// TTL index - documents expire when `expiresAt` is reached
WeatherCacheSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("WeatherCache", WeatherCacheSchema);
