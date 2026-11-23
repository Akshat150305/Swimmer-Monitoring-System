
const mongoose = require("mongoose");

const sessionSchema = new mongoose.Schema(
    {
        swimmerId: {
            type: Number,
            required: true,
            index: true
        },

        status: {
            type: String,
            enum: ["active", "completed"],
            default: "active"
        },

        startedAt: {
            type: Date,
            default: Date.now
        },

        endedAt: Date,

        durationSeconds: {
            type: Number,
            default: 0
        },

        totalDistance: {
            type: Number,
            default: 0
        },

        totalLaps: {
            type: Number,
            default: 0
        },

        averageHeartRate: Number,
        maxHeartRate: Number,
        averageVelocity: Number
    },
    {
        timestamps: true
    }
);

module.exports = mongoose.model("Session", sessionSchema);
