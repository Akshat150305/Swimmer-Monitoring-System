const sessionService = require("../services/sessionService");

// 1. POST /api/sessions/start - Start a new session
const startSession = async (req, res) => {
  try {
    const { swimmerId, athleteName, poolLengthMeters, strokeType, notes } = req.body;

    if (!swimmerId) {
      return res.status(400).json({ success: false, error: "swimmerId is required" });
    }

    const session = await sessionService.startSession({
      swimmerId,
      athleteName,
      poolLengthMeters,
      strokeType,
      notes,
    });

    res.status(201).json({
      success: true,
      message: `Session started for Swimmer ${swimmerId}`,
      session,
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// 2. POST /api/sessions/:id/stop - Stop session and compute metrics
const stopSession = async (req, res) => {
  try {
    const session = await sessionService.stopSession(req.params.id);
    res.json({
      success: true,
      message: "Session stopped and metrics calculated",
      session,
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// 3. GET /api/sessions - List sessions
const listSessions = async (req, res) => {
  try {
    const { swimmerId, status, limit, skip } = req.query;
    const { total, sessions } = await sessionService.listSessions({
      swimmerId,
      status,
      limit,
      skip,
    });

    res.json({
      success: true,
      total,
      count: sessions.length,
      sessions,
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// 4. GET /api/sessions/active - List all currently active sessions
const getActiveSessions = async (req, res) => {
  try {
    const active = sessionService.getAllActiveSessions();
    res.json({
      success: true,
      count: active.length,
      sessions: active,
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// 5. GET /api/sessions/:id - Get session details
const getSessionById = async (req, res) => {
  try {
    const session = await sessionService.getSessionById(req.params.id);
    if (!session) {
      return res.status(404).json({ success: false, error: "Session not found" });
    }
    res.json({
      success: true,
      session,
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// 6. DELETE /api/sessions/:id - Delete session
const deleteSession = async (req, res) => {
  try {
    const session = await sessionService.deleteSession(req.params.id);
    if (!session) {
      return res.status(404).json({ success: false, error: "Session not found" });
    }
    res.json({
      success: true,
      message: "Session deleted successfully",
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// 7. POST /api/sessions/:id/labels - Add labeled segment for ML data collection
const addSegmentLabel = async (req, res) => {
  try {
    const { startTime, endTime, stroke, cadence, rpe, notes } = req.body;
    if (!startTime || !endTime || !stroke) {
      return res.status(400).json({
        success: false,
        error: "startTime, endTime, and stroke are required for labeling",
      });
    }

    const session = await sessionService.addSegmentLabel(req.params.id, {
      startTime,
      endTime,
      stroke,
      cadence,
      rpe,
      notes,
    });

    res.status(201).json({
      success: true,
      message: "Labeled segment added",
      session,
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

module.exports = {
  startSession,
  stopSession,
  listSessions,
  getActiveSessions,
  getSessionById,
  deleteSession,
  addSegmentLabel,
};
