const mongoose = require("mongoose");
// Alert model
const AlertSchema = new mongoose.Schema({
  city: String,
  threshold: Number,
  email: String,
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

// Add index for better performance
AlertSchema.index({ userId: 1, city: 1 });
module.exports = mongoose.model("Alert", AlertSchema);
