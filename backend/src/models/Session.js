const mongoose = require("mongoose");
const crypto = require("crypto");

const sessionSchema = new mongoose.Schema(
  {
    sessionId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      default: () => crypto.randomUUID(),
    },

    swimmerId: {
      type: Number,
      required: true,
      index: true,
    },

    athleteName: {
      type: String,
      default: "Athlete",
      trim: true,
    },

    poolLengthMeters: {
      type: Number,
      default: 25,
      min: 10,
      max: 100,
    },

    strokeType: {
      type: String,
      enum: ["freestyle", "breaststroke", "backstroke", "butterfly", "mixed", "unknown"],
      default: "freestyle",
    },

    status: {
      type: String,
      enum: ["active", "completed", "cancelled"],
      default: "active",
      index: true,
    },

    startedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },

    endedAt: {
      type: Date,
    },

    durationSeconds: {
      type: Number,
      default: 0,
    },

    totalDistance: {
      type: Number,
      default: 0,
    },

    totalLaps: {
      type: Number,
      default: 0,
    },

    averageHeartRate: {
      type: Number,
    },

    maxHeartRate: {
      type: Number,
    },

    averageVelocity: {
      type: Number,
    },

    notes: {
      type: String,
      default: "",
    },

    // Extended computed metrics
    metrics: {
      totalPackets: { type: Number, default: 0 },
      totalDistanceMeters: { type: Number, default: 0 },
      laps: { type: Number, default: 0 },
      avgHeartRate: { type: Number },
      maxHeartRate: { type: Number },
      avgSpO2: { type: Number },
      avgVelocity: { type: Number },
      strokeCount: { type: Number, default: 0 },
      avgStrokeRate: { type: Number, default: 0 }, // strokes per minute
      turnCount: { type: Number, default: 0 },
      symmetryScore: { type: Number }, // 0 to 100 for Swimmer 2
      qualityScore: { type: Number, default: 100 },
    },

    // AI Performance Analysis (Phase 11 integration)
    aiAnalysis: {
      executiveSummary: { type: String },
      biomechanicalAssessment: {
        pacingAndCadence: { type: String },
        strokeEfficiency: { type: String },
        bilateralSymmetryAnalysis: { type: String },
      },
      strengths: [{ type: String }],
      areasForImprovement: [{ type: String }],
      recommendedDrills: [
        {
          drillName: { type: String },
          purpose: { type: String },
          recommendedSets: { type: String },
        },
      ],
      energySystemFocus: { type: String },
      provider: { type: String },
      generatedAt: { type: Date },
    },

    // Labeled segments for ML collection mode (Phase 4 integration)
    labeledSegments: [
      {
        id: { type: String, default: () => crypto.randomUUID() },
        startTime: { type: Date, required: true },
        endTime: { type: Date, required: true },
        stroke: {
          type: String,
          enum: ["freestyle", "breaststroke", "backstroke", "butterfly", "kickboard", "rest"],
          required: true,
        },
        cadence: { type: Number }, // target or counted strokes/min
        rpe: { type: Number, min: 1, max: 10 }, // Rate of Perceived Exertion
        notes: { type: String, default: "" },
      },
    ],
  },
  {
    timestamps: true,
    bufferCommands: false,
  }
);

// Compound index for querying swimmer's active sessions quickly
sessionSchema.index({ swimmerId: 1, status: 1 });
sessionSchema.index({ startedAt: -1 });

module.exports = mongoose.model("Session", sessionSchema);
