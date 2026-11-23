const test = require("node:test");
const assert = require("node:assert/strict");
const inferenceService = require("../src/services/inferenceService");

test("InferenceService Unit Tests", async (t) => {
  await t.test("Maintains circular buffer of 128 samples per side", () => {
    inferenceService.leftBuffer = [];
    inferenceService.rightBuffer = [];

    // Push 130 samples into left buffer
    for (let i = 0; i < 130; i++) {
      inferenceService.processSample(2, "left_imu", {
        ax_g: 0.1,
        ay_g: 0.2,
        az_g: 0.9,
        gx_dps: 10,
        gy_dps: 5,
        gz_dps: 2,
      });
    }

    assert.equal(inferenceService.leftBuffer.length, 128);
    assert.equal(inferenceService.rightBuffer.length, 0);

    // Push 50 samples into right buffer
    for (let i = 0; i < 50; i++) {
      inferenceService.processSample(2, "right_imu", {
        ax_g: 0.1,
        ay_g: -0.2,
        az_g: 0.9,
        gx_dps: -10,
        gy_dps: 5,
        gz_dps: -2,
      });
    }

    assert.equal(inferenceService.rightBuffer.length, 50);

    // Clean up
    inferenceService.leftBuffer = [];
    inferenceService.rightBuffer = [];
  });

  await t.test("Processes Swimmer 1 physiological stroke stream", () => {
    inferenceService.processSample(1, "simulated", {
      stroke_type: "breaststroke",
      velocity: 1.4,
    });

    const pred = inferenceService.getPrediction(1);
    assert.ok(pred);
    assert.equal(pred.swimmerId, 1);
    assert.equal(pred.stroke, "breaststroke");
    assert.equal(pred.confidence, 1.0);
  });

  await t.test("Returns service diagnostics in getStatus()", () => {
    const status = inferenceService.getStatus();
    assert.equal(status.windowSize, 128);
    assert.ok(typeof status.leftBufferSize === "number");
    assert.ok(typeof status.rightBufferSize === "number");
    assert.ok(status.metrics);
  });
});
