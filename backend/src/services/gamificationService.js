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

  async getProfile(swimmerId = 2) {
    const sId = Number(swimmerId);
    let profile = await GamificationProfile.findOne({ swimmerId: sId });

    if (!profile) {
      profile = await this.recalculateProfile(sId);
    }

    return profile ? profile.toObject() : null;
  }

  async evaluateSession(session) {
    if (!session || !session.swimmerId) return null;
    const sId = Number(session.swimmerId);

    let profile = await GamificationProfile.findOne({ swimmerId: sId });
    if (!profile) {
      profile = new GamificationProfile({
        swimmerId: sId,
        athleteName: session.athleteName || `Swimmer ${sId}`,
      });
    }

    const m = session.metrics || {};
    const earnedXP = this.calculateSessionXP(session);

    profile.totalXP += earnedXP;
    profile.totalSessions += 1;
    profile.totalDistanceMeters += m.totalDistanceMeters || session.totalDistance || 0;
    profile.totalDurationSeconds += session.durationSeconds || 0;

    // Recalculate level
    const levelInfo = this.calculateLevelInfo(profile.totalXP);
    profile.level = levelInfo.level;
    profile.rankTitle = levelInfo.rankTitle;
    profile.currentLevelXP = levelInfo.currentLevelXP;
    profile.nextLevelXP = levelInfo.nextLevelXP;

    // Evaluate Personal Records (PRs)
    const dist = m.totalDistanceMeters || session.totalDistance || 0;
    const vel = m.avgVelocity || session.averageVelocity || 0;
    const symm = m.symmetryScore || 0;
    const cadence = m.avgStrokeRate || 0;
    const dur = session.durationSeconds || 0;

    if (dist > profile.personalRecords.longestDistanceMeters) {
      profile.personalRecords.longestDistanceMeters = dist;
    }
    if (vel > profile.personalRecords.maxVelocityMs) {
      profile.personalRecords.maxVelocityMs = Number(vel.toFixed(2));
    }
    if (symm > profile.personalRecords.bestSymmetryScore) {
      profile.personalRecords.bestSymmetryScore = symm;
    }
    if (cadence > profile.personalRecords.highestCadenceSPM) {
      profile.personalRecords.highestCadenceSPM = cadence;
    }
    if (dur > profile.personalRecords.longestDurationSeconds) {
      profile.personalRecords.longestDurationSeconds = dur;
    }

    // Evaluate Achievement Badges
    const existingBadgeIds = new Set(profile.badges.map((b) => b.badgeId));
    const newBadges = [];

    // Badge 1: First Splash
    if (!existingBadgeIds.has("first_splash") && profile.totalSessions >= 1) {
      newBadges.push(AVAILABLE_BADGES.find((b) => b.badgeId === "first_splash"));
    }
    // Badge 2: 1K Club
    if (!existingBadgeIds.has("centurion_1k") && profile.totalDistanceMeters >= 1000) {
      newBadges.push(AVAILABLE_BADGES.find((b) => b.badgeId === "centurion_1k"));
    }
    // Badge 3: Symmetry Master
    if (!existingBadgeIds.has("symmetry_master") && symm >= 95) {
      newBadges.push(AVAILABLE_BADGES.find((b) => b.badgeId === "symmetry_master"));
    }
    // Badge 4: Speed Demon
    if (!existingBadgeIds.has("speed_demon") && vel >= 1.6) {
      newBadges.push(AVAILABLE_BADGES.find((b) => b.badgeId === "speed_demon"));
    }
    // Badge 5: Iron Swimmer
    if (!existingBadgeIds.has("iron_swimmer") && dur >= 900) {
      newBadges.push(AVAILABLE_BADGES.find((b) => b.badgeId === "iron_swimmer"));
    }
    // Badge 6: High Tempo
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
    await profile.save();

    const result = profile.toObject();
    socketService.broadcast("gamification:updated", {
      swimmerId: sId,
      earnedXP,
      profile: result,
      newBadges,
    });

    return { profile: result, earnedXP, newBadges };
  }

  async recalculateProfile(swimmerId = 2) {
    const sId = Number(swimmerId);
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
    return updated || profile;
  }
}

// Singleton
const gamificationService = new GamificationService();
module.exports = gamificationService;
