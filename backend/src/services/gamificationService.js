const mongoose = require("mongoose");
const GamificationProfile = require("../models/GamificationProfile");
const Session = require("../models/Session");
const socketService = require("./socketService");

const RANK_TITLES = [
  "Pool Rookie",
  "Water Enthusiast",
  "Lane Warrior",
  "Stroke Specialist",
  "Endurance Cruiser",
  "Aqua Master",
  "Olympic Contender",
];

const AVAILABLE_BADGES = [
  {
    badgeId: "first_splash",
    name: "First Splash",
    description: "Completed your first recorded swimming workout session.",
    icon: "Waves",
  },
  {
    badgeId: "centurion_1k",
    name: "1K Club",
    description: "Reached over 1,000 meters of cumulative swimming volume.",
    icon: "Target",
  },
  {
    badgeId: "symmetry_master",
    name: "Symmetry Master",
    description: "Maintained over 95% bilateral arm symmetry in a recorded session.",
    icon: "Zap",
  },
  {
    badgeId: "speed_demon",
    name: "Speed Demon",
    description: "Achieved an average lap velocity of 1.6 m/s or higher.",
    icon: "Flame",
  },
  {
    badgeId: "iron_swimmer",
    name: "Iron Swimmer",
    description: "Completed a continuous training workout of 15 minutes or longer.",
    icon: "Trophy",
  },
  {
    badgeId: "high_tempo",
    name: "High Tempo",
    description: "Maintained a stroke turnover cadence of 40 SPM or higher.",
    icon: "Activity",
  },
];

class GamificationService {
  constructor() {
    this.inMemoryProfiles = new Map();
  }

  isDbConnected() {
    return mongoose.connection.readyState === 1;
  }

  calculateSessionXP(session) {
    const m = session.metrics || {};
    let xp = 50; // Base completion reward

    // Distance XP: 10 XP per 100m
    const dist = m.totalDistanceMeters || session.totalDistance || 0;
    xp += Math.floor(dist / 100) * 10;

    // Cadence consistency bonus
    if (m.avgStrokeRate && m.avgStrokeRate >= 28) {
      xp += 25;
    }

    // Bilateral arm symmetry bonus
    if (m.symmetryScore && m.symmetryScore >= 90) {
      xp += 35;
    }

    // Perfect data transmission quality bonus
    if ((m.qualityScore ?? 100) >= 98) {
      xp += 15;
    }

    return xp;
  }

  calculateLevelInfo(totalXP) {
    // Level L = floor(sqrt(totalXP / 100)) + 1
    const level = Math.max(1, Math.floor(Math.sqrt(totalXP / 100)) + 1);
    const xpBaseForCurrentLevel = (level - 1) ** 2 * 100;
    const xpNeededForNextLevel = level ** 2 * 100;

    const currentLevelXP = Math.max(0, totalXP - xpBaseForCurrentLevel);
    const nextLevelXP = xpNeededForNextLevel - xpBaseForCurrentLevel;

    const rankIdx = Math.min(RANK_TITLES.length - 1, level - 1);
    const rankTitle = RANK_TITLES[rankIdx];

    return {
      level,
      rankTitle,
      currentLevelXP,
      nextLevelXP,
    };
  }

  _createDefaultProfile(swimmerId) {
    return {
      swimmerId: Number(swimmerId),
      athleteName: `Swimmer ${swimmerId}`,
      rankTitle: "Pool Rookie",
      level: 1,
      totalXP: 0,
      currentLevelXP: 0,
      nextLevelXP: 100,
      totalDistanceMeters: 0,
      totalDurationSeconds: 0,
      totalSessions: 0,
      streakDays: 0,
      badges: [],
      personalRecords: {
        longestDistanceMeters: 0,
        maxVelocityMs: 0,
        bestSymmetryScore: 0,
        highestCadenceSPM: 0,
        longestDurationSeconds: 0,
      },
    };
  }

  async getProfile(swimmerId = 2) {
    const sId = Number(swimmerId);

    if (this.isDbConnected()) {
      try {
        let profile = await GamificationProfile.findOne({ swimmerId: sId });
        if (!profile) {
          profile = await this.recalculateProfile(sId);
        }
        if (profile) {
          const obj = profile.toObject ? profile.toObject() : profile;
          this.inMemoryProfiles.set(sId, obj);
          return obj;
        }
      } catch (err) {
        console.warn("[GAMIFICATION] DB find profile failed, using memory:", err.message);
      }
    }

    let memProfile = this.inMemoryProfiles.get(sId);
    if (!memProfile) {
      memProfile = this._createDefaultProfile(sId);
      this.inMemoryProfiles.set(sId, memProfile);
    }
    return memProfile;
  }

  async evaluateSession(session) {
    if (!session || !session.swimmerId) return null;
    const sId = Number(session.swimmerId);

    let profile = await this.getProfile(sId);
    if (!profile) {
      profile = this._createDefaultProfile(sId);
    }

    const m = session.metrics || {};
    const earnedXP = this.calculateSessionXP(session);

    profile.totalXP = (profile.totalXP || 0) + earnedXP;
    profile.totalSessions = (profile.totalSessions || 0) + 1;
    profile.totalDistanceMeters = (profile.totalDistanceMeters || 0) + (m.totalDistanceMeters || session.totalDistance || 0);
    profile.totalDurationSeconds = (profile.totalDurationSeconds || 0) + (session.durationSeconds || 0);

    // Recalculate level
    const levelInfo = this.calculateLevelInfo(profile.totalXP);
    profile.level = levelInfo.level;
    profile.rankTitle = levelInfo.rankTitle;
    profile.currentLevelXP = levelInfo.currentLevelXP;
    profile.nextLevelXP = levelInfo.nextLevelXP;

    // Evaluate Personal Records (PRs)
    profile.personalRecords = profile.personalRecords || {};
    const dist = m.totalDistanceMeters || session.totalDistance || 0;
    const vel = m.avgVelocity || session.averageVelocity || 0;
    const symm = m.symmetryScore || 0;
    const cadence = m.avgStrokeRate || 0;
    const dur = session.durationSeconds || 0;

    if (dist > (profile.personalRecords.longestDistanceMeters || 0)) {
      profile.personalRecords.longestDistanceMeters = dist;
    }
    if (vel > (profile.personalRecords.maxVelocityMs || 0)) {
      profile.personalRecords.maxVelocityMs = Number(vel.toFixed(2));
    }
    if (symm > (profile.personalRecords.bestSymmetryScore || 0)) {
      profile.personalRecords.bestSymmetryScore = symm;
    }
    if (cadence > (profile.personalRecords.highestCadenceSPM || 0)) {
      profile.personalRecords.highestCadenceSPM = cadence;
    }
    if (dur > (profile.personalRecords.longestDurationSeconds || 0)) {
      profile.personalRecords.longestDurationSeconds = dur;
    }

    // Evaluate Achievement Badges
    profile.badges = profile.badges || [];
    const existingBadgeIds = new Set(profile.badges.map((b) => b.badgeId));
    const newBadges = [];

    if (!existingBadgeIds.has("first_splash") && profile.totalSessions >= 1) {
      newBadges.push(AVAILABLE_BADGES.find((b) => b.badgeId === "first_splash"));
    }
    if (!existingBadgeIds.has("centurion_1k") && profile.totalDistanceMeters >= 1000) {
      newBadges.push(AVAILABLE_BADGES.find((b) => b.badgeId === "centurion_1k"));
    }
    if (!existingBadgeIds.has("symmetry_master") && symm >= 95) {
      newBadges.push(AVAILABLE_BADGES.find((b) => b.badgeId === "symmetry_master"));
    }
    if (!existingBadgeIds.has("speed_demon") && vel >= 1.6) {
      newBadges.push(AVAILABLE_BADGES.find((b) => b.badgeId === "speed_demon"));
    }
    if (!existingBadgeIds.has("iron_swimmer") && dur >= 900) {
      newBadges.push(AVAILABLE_BADGES.find((b) => b.badgeId === "iron_swimmer"));
    }
    if (!existingBadgeIds.has("high_tempo") && cadence >= 40) {
      newBadges.push(AVAILABLE_BADGES.find((b) => b.badgeId === "high_tempo"));
    }

    for (const b of newBadges) {
      if (b) {
        profile.badges.push({
          badgeId: b.badgeId,
          name: b.name,
          description: b.description,
          icon: b.icon,
          earnedAt: new Date(),
        });
      }
    }

    profile.lastWorkoutDate = new Date();
    profile.updatedAt = new Date();

    // Cache in memory
    this.inMemoryProfiles.set(sId, profile);

    // Save in DB if connected
    if (this.isDbConnected()) {
      try {
        let dbDoc = await GamificationProfile.findOne({ swimmerId: sId });
        if (!dbDoc) {
          dbDoc = new GamificationProfile(profile);
        } else {
          Object.assign(dbDoc, profile);
        }
        await dbDoc.save();
      } catch (err) {
        console.warn("[GAMIFICATION] DB save failed during evaluateSession:", err.message);
      }
    }

    socketService.broadcast("gamification:updated", {
      swimmerId: sId,
      earnedXP,
      profile,
      newBadges,
    });

    return { profile, earnedXP, newBadges };
  }

  async recalculateProfile(swimmerId = 2) {
    const sId = Number(swimmerId);

    if (this.isDbConnected()) {
      try {
        const sessions = await Session.find({ swimmerId: sId, status: "completed" }).sort({ startedAt: 1 });
        let profile = await GamificationProfile.findOne({ swimmerId: sId });
        if (!profile) {
          profile = new GamificationProfile({
            swimmerId: sId,
            athleteName: sessions.length > 0 ? sessions[0].athleteName : `Swimmer ${sId}`,
          });
        } else {
          profile.totalXP = 0;
          profile.totalSessions = 0;
          profile.totalDistanceMeters = 0;
          profile.totalDurationSeconds = 0;
          profile.badges = [];
          profile.personalRecords = {
            longestDistanceMeters: 0,
            maxVelocityMs: 0,
            bestSymmetryScore: 0,
            highestCadenceSPM: 0,
            longestDurationSeconds: 0,
          };
        }

        for (const session of sessions) {
          await this.evaluateSession(session);
        }

        const updated = await GamificationProfile.findOne({ swimmerId: sId });
        if (updated) {
          const obj = updated.toObject();
          this.inMemoryProfiles.set(sId, obj);
          return obj;
        }
      } catch (err) {
        console.warn("[GAMIFICATION] DB recalculate failed:", err.message);
      }
    }

    // In-memory recalculation
    const profile = this._createDefaultProfile(sId);
    this.inMemoryProfiles.set(sId, profile);
    return profile;
  }
}

// Singleton
const gamificationService = new GamificationService();
module.exports = gamificationService;
