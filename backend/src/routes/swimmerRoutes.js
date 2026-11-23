const express = require("express");
const {
  getSwimmers,
  getLatestTelemetry,
  getTelemetryHistory,
  getQuality,
  exportTelemetry,
} = require("../controllers/swimmerController");

const router = express.Router();

router.get("/", getSwimmers);
router.get("/:id/latest", getLatestTelemetry);
router.get("/:id/history", getTelemetryHistory);
router.get("/:id/quality", getQuality);
router.get("/:id/export", exportTelemetry);

module.exports = router;
