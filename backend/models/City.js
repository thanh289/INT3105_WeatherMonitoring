const mongoose = require("mongoose");

const CitySchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        unique: true,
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

// Add index for better performance
CitySchema.index({ isActive: 1 });

module.exports = mongoose.model("City", CitySchema);
