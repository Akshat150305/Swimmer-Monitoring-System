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

// 8. DELETE /api/sessions/:id/labels/:labelId - Delete a labeled segment
const deleteSegmentLabel = async (req, res) => {
  try {
    const { id, labelId } = req.params;
    const session = await sessionService.deleteSegmentLabel(id, labelId);
    res.json({
      success: true,
      message: "Labeled segment removed",
      session,
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// 9. GET /api/sessions/:id/export-dataset - Export ML dataset with aligned stroke labels
const exportLabeledDataset = async (req, res) => {
  try {
    const { id } = req.params;
    const { format = "csv", labeledOnly = "false" } = req.query;

    const { session, records } = await sessionService.exportLabeledDataset(id, {
      format,
      labeledOnly: labeledOnly === "true",
    });

    const timestampStr = new Date().toISOString().replace(/[:.]/g, "-");

    if (format === "csv") {
      res.setHeader("Content-Type", "text/csv");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="ml_dataset_session_${session.sessionId}_${timestampStr}.csv"`
      );

      if (records.length === 0) {
        return res.send("No records found\n");
      }

      const headers = [
        "receivedAt",
        "swimmerId",
        "dataType",
        "label",
        "cadence",
        "rpe",
        "segmentId",
        "seq",
        "timestamp_ms",
        "ax_g",
        "ay_g",
        "az_g",
        "gx_dps",
        "gy_dps",
        "gz_dps",
        "accel_magnitude_g",
        "arrival_delta_ms",
        "accel_symmetry_ratio",
      ];
      res.write(headers.join(",") + "\n");

      records.forEach((r) => {
        const d = r.data || {};
        const row = [
          r.receivedAt ? new Date(r.receivedAt).toISOString() : "",
          r.swimmerId,
          r.dataType,
          `"${r.label || "unlabeled"}"`,
          r.cadence ?? "",
          r.rpe ?? "",
          `"${r.segmentId || ""}"`,
          d.seq ?? "",
          d.timestamp_ms ?? "",
          d.ax_g ?? (d.imu ? d.imu.ax : ""),
          d.ay_g ?? (d.imu ? d.imu.ay : ""),
          d.az_g ?? (d.imu ? d.imu.az : ""),
          d.gx_dps ?? (d.imu ? d.imu.gx : ""),
          d.gy_dps ?? (d.imu ? d.imu.gy : ""),
          d.gz_dps ?? (d.imu ? d.imu.gz : ""),
          d.accel_magnitude_g ?? "",
          d.arrival_delta_ms ?? "",
          d.accel_symmetry_ratio ?? "",
        ];
        res.write(row.join(",") + "\n");
      });

      return res.end();
    }

    // Default JSON
    res.setHeader("Content-Type", "application/json");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="ml_dataset_session_${session.sessionId}_${timestampStr}.json"`
    );
    res.json({
      success: true,
      sessionId: session.sessionId,
      swimmerId: session.swimmerId,
      athleteName: session.athleteName,
      labeledSegmentsCount: session.labeledSegments ? session.labeledSegments.length : 0,
      totalSamples: records.length,
      data: records,
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// 10. POST /api/sessions/:id/ai-analysis - Generate or retrieve AI performance analysis
const generateSessionAIAnalysis = async (req, res) => {
  try {
    const { id } = req.params;
    const { force = false } = req.body || {};
    const geminiService = require("../services/geminiService");

    const result = await geminiService.analyzeSession(id, force);

    res.json({
      success: true,
      cached: result.cached,
      analysis: result.analysis,
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// 11. GET /api/sessions/:id/ai-analysis - Get cached AI performance analysis
const getSessionAIAnalysis = async (req, res) => {
  try {
    const { id } = req.params;
    const session = await sessionService.getSessionById(id);

    if (!session) {
      return res.status(404).json({ success: false, error: "Session not found" });
    }

    if (!session.aiAnalysis || !session.aiAnalysis.executiveSummary) {
      return res.status(404).json({
        success: false,
        error: "AI analysis has not been generated for this session yet. Call POST /api/sessions/:id/ai-analysis to generate.",
      });
    }

    res.json({
      success: true,
      analysis: session.aiAnalysis,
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
  deleteSegmentLabel,
  exportLabeledDataset,
  generateSessionAIAnalysis,
  getSessionAIAnalysis,
};
