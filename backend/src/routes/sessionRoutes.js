const express = require("express");
const {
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
} = require("../controllers/sessionController");

const router = express.Router();

router.post("/start", startSession);
router.get("/active", getActiveSessions);
router.get("/", listSessions);
router.get("/:id", getSessionById);
router.post("/:id/stop", stopSession);
router.delete("/:id", deleteSession);
router.post("/:id/labels", addSegmentLabel);
router.delete("/:id/labels/:labelId", deleteSegmentLabel);
router.get("/:id/export-dataset", exportLabeledDataset);
router.post("/:id/ai-analysis", generateSessionAIAnalysis);
router.get("/:id/ai-analysis", getSessionAIAnalysis);

module.exports = router;
