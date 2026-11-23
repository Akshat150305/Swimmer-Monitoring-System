const express = require("express");
const {
  startSession,
  stopSession,
  listSessions,
  getActiveSessions,
  getSessionById,
  deleteSession,
  addSegmentLabel,
} = require("../controllers/sessionController");

const router = express.Router();

router.post("/start", startSession);
router.get("/active", getActiveSessions);
router.get("/", listSessions);
router.get("/:id", getSessionById);
router.post("/:id/stop", stopSession);
router.delete("/:id", deleteSession);
router.post("/:id/labels", addSegmentLabel);

module.exports = router;
