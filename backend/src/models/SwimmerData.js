const mongoose = require("mongoose");

const swimmerDataSchema = new mongoose.Schema(
    {
        swimmerId: {
            type: Number,
            required: true,
            index: true
        },

        sessionId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Session",
            default: null,
            index: true
        },

        dataType: {
            type: String,
            required: true,
            enum: [
                "simulated",
                "left_imu",
                "right_imu",
                "bilateral_processed"
            ],
            index: true
        },

        source: {
            type: String,
            default: "real"
        },

        topic: {
            type: String,
            required: true
        },

        receivedAt: {
            type: Date,
            default: Date.now,
            index: true
        },

        deviceTimestamp: {
            type: Number,
            index: true
        },

        data: {
            type: mongoose.Schema.Types.Mixed,
            required: true
        },

        // Document TTL expiration (null = retain indefinitely)
        expiresAt: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true,
        bufferCommands: false
    }
);

// High-performance compound indexes for telemetry history queries
swimmerDataSchema.index({ swimmerId: 1, dataType: 1, receivedAt: -1 });
swimmerDataSchema.index({ sessionId: 1, dataType: 1, receivedAt: 1 });
swimmerDataSchema.index({ swimmerId: 1, receivedAt: -1 });

// TTL index: MongoDB automatically purges documents when current time exceeds expiresAt
swimmerDataSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("SwimmerData", swimmerDataSchema);
