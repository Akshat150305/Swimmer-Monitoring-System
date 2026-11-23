const express = require("express");
const router = express.Router();
const gamificationController = require("../controllers/gamificationController");

// List all profiles
router.get("/", gamificationController.getAllProfiles);

// Get specific swimmer profile
router.get("/:swimmerId", gamificationController.getProfile);

// Recalculate specific swimmer profile
router.post("/:swimmerId/recalculate", gamificationController.recalculateProfile);

module.exports = router;
