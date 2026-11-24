const gamificationService = require("../services/gamificationService");
const GamificationProfile = require("../models/GamificationProfile");

/**
 * Controller for Gamification & Athlete Progression
 */
const gamificationController = {
  /**
   * GET /api/gamification
   * List all gamification profiles
   */
  async getAllProfiles(req, res) {
    try {
      let profiles = [];
      try {
        profiles = await GamificationProfile.find().sort({ swimmerId: 1 }).lean();
      } catch (dbErr) {
        // Fallback to in-memory profiles
        const p2 = await gamificationService.getProfile(2);
        const p1 = await gamificationService.getProfile(1);
        profiles = [p2, p1].filter(Boolean);
      }
      if (profiles.length === 0) {
        const p2 = await gamificationService.getProfile(2);
        profiles = p2 ? [p2] : [];
      }
      res.json({
        success: true,
        count: profiles.length,
        profiles,
      });
    } catch (err) {
      console.error("[GAMIFICATION] getAllProfiles error:", err.message);
      res.status(500).json({ success: false, error: "Failed to fetch gamification profiles" });
    }
  },

  /**
   * GET /api/gamification/:swimmerId
   * Get athlete profile by swimmer ID
   */
  async getProfile(req, res) {
    try {
      const swimmerId = Number(req.params.swimmerId) || 2;
      const profile = await gamificationService.getProfile(swimmerId);

      if (!profile) {
        return res.status(404).json({ success: false, error: "Profile not found" });
      }

      res.json({
        success: true,
        profile,
      });
    } catch (err) {
      console.error("[GAMIFICATION] getProfile error:", err.message);
      res.status(500).json({ success: false, error: "Failed to fetch athlete profile" });
    }
  },

  /**
   * POST /api/gamification/:swimmerId/recalculate
   * Recalculate profile metrics, XP, and badges from all historical completed sessions
   */
  async recalculateProfile(req, res) {
    try {
      const swimmerId = Number(req.params.swimmerId) || 2;
      const profile = await gamificationService.recalculateProfile(swimmerId);

      res.json({
        success: true,
        message: `Profile for Swimmer ${swimmerId} recalculated successfully`,
        profile,
      });
    } catch (err) {
      console.error("[GAMIFICATION] recalculateProfile error:", err.message);
      res.status(500).json({ success: false, error: "Failed to recalculate profile" });
    }
  },
};

module.exports = gamificationController;
