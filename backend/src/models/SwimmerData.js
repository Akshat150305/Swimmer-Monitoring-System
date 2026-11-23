
const mongoose = require("mongoose");

const swimmerDataSchema = new mongoose.Schema(
    {
        swimmerId: {
            type: Number,
            required: true,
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

        topic: {
            type: String,
            required: true
        },

        receivedAt: {
            type: Date,
            default: Date.now,
            index: true
        },

        deviceTimestamp: Number,

        data: {
            type: mongoose.Schema.Types.Mixed,
            required: true
        }
    },
    {
        timestamps: true
    }
);

swimmerDataSchema.index({
    swimmerId: 1,
    receivedAt: -1
});

module.exports = mongoose.model(
    "SwimmerData",
    swimmerDataSchema
);
