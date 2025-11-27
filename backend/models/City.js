const mongoose = require("mongoose");

const CitySchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  isActive: {
    type: Boolean,
    default: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

// Add indexes for better performance
CitySchema.index({ userId: 1, name: 1 }, { unique: true });
CitySchema.index({ userId: 1, isActive: 1 });

module.exports = mongoose.model("City", CitySchema);
