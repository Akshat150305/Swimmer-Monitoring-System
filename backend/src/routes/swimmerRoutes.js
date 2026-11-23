const express = require("express");
const {
  getSwimmers,
  getLatestTelemetry,
  getTelemetryHistory,
  getQuality,
  exportTelemetry,
  getSwimmerPrediction,
  getSwimmerKinematics,
  resetSwimmerKinematics,
} = require("../controllers/swimmerController");

const router = express.Router();

router.get("/", getSwimmers);
router.get("/:id/latest", getLatestTelemetry);
router.get("/:id/history", getTelemetryHistory);
router.get("/:id/quality", getQuality);
router.get("/:id/export", exportTelemetry);
router.get("/:id/prediction", getSwimmerPrediction);
router.get("/:id/kinematics", getSwimmerKinematics);
router.post("/:id/kinematics/reset", resetSwimmerKinematics);

module.exports = router;
