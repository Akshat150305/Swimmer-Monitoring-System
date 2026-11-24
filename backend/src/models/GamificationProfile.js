const mongoose = require("mongoose");

const gamificationProfileSchema = new mongoose.Schema(
  {
    swimmerId: {
      type: Number,
      required: true,
      unique: true,
      index: true,
    },

    athleteName: {
      type: String,
      default: "Athlete",
    },

    rankTitle: {
      type: String,
      default: "Pool Rookie",
    },

    level: {
      type: Number,
      default: 1,
    },

    totalXP: {
      type: Number,
      default: 0,
    },

    currentLevelXP: {
      type: Number,
      default: 0,
    },

    nextLevelXP: {
      type: Number,
      default: 100,
    },

    totalDistanceMeters: {
      type: Number,
      default: 0,
    },

    totalDurationSeconds: {
      type: Number,
      default: 0,
    },

    totalSessions: {
      type: Number,
      default: 0,
    },

    streakDays: {
      type: Number,
      default: 0,
    },

    lastWorkoutDate: {
      type: Date,
    },

    badges: [
      {
        badgeId: { type: String, required: true },
        name: { type: String, required: true },
        description: { type: String, required: true },
        icon: { type: String, default: "Trophy" },
        earnedAt: { type: Date, default: Date.now },
      },
    ],

    personalRecords: {
      longestDistanceMeters: { type: Number, default: 0 },
      maxVelocityMs: { type: Number, default: 0 },
      bestSymmetryScore: { type: Number, default: 0 },
      highestCadenceSPM: { type: Number, default: 0 },
      longestDurationSeconds: { type: Number, default: 0 },
    },
  },
  {
    timestamps: true,
    bufferCommands: false,
  }
);

module.exports = mongoose.model("GamificationProfile", gamificationProfileSchema);
