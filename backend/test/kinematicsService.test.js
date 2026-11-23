const test = require("node:test");
const assert = require("node:assert/strict");
const kinematicsService = require("../src/services/kinematicsService");

test("KinematicsService Unit Tests", async (t) => {
  t.beforeEach(() => {
    kinematicsService.reset();
  });

  await t.test("Stroke cycle detection increments count and calculates stroke rate", () => {
    const t0 = 100000;

    // Stroke 1 peak
    kinematicsService.processTelemetry(
      2,
      "left_imu",
      { ax_g: 1.4, ay_g: 0.1, az_g: 0.8 },
      new Date(t0).toISOString()
    );

    let k = kinematicsService.getKinematics(2);
    assert.equal(k.strokeCount, 1);

    // Peak inside refractory window (300 ms later) should be suppressed
    kinematicsService.processTelemetry(
      2,
      "left_imu",
      { ax_g: 1.5, ay_g: 0.1, az_g: 0.8 },
      new Date(t0 + 300).toISOString()
    );
    k = kinematicsService.getKinematics(2);
    assert.equal(k.strokeCount, 1);

    // Stroke 2 peak after refractory window (1200 ms later)
    kinematicsService.processTelemetry(
      2,
      "left_imu",
      { ax_g: 1.45, ay_g: 0.1, az_g: 0.8 },
      new Date(t0 + 1500).toISOString()
    );
    k = kinematicsService.getKinematics(2);
    assert.equal(k.strokeCount, 2);
    assert.ok(k.strokeRateSPM > 0);
  });

  await t.test("Turn candidate detection increments turns and laps with lockout protection", () => {
    const t0 = 200000;

    // High angular velocity spike (300 dps)
    kinematicsService.processTelemetry(
      2,
      "left_imu",
      { ax_g: 0.5, gy_dps: 280, gz_dps: 150 },
      new Date(t0).toISOString()
    );

    let k = kinematicsService.getKinematics(2);
    assert.equal(k.turnCandidateCount, 1);
    assert.equal(k.laps, 1);
    assert.equal(k.estimatedDistanceMeters, 25);
    assert.equal(k.isEstimate, true);

    // Second spike within lockout period (4000 ms later) should be suppressed
    kinematicsService.processTelemetry(
      2,
      "left_imu",
      { ax_g: 0.5, gy_dps: 290, gz_dps: 160 },
      new Date(t0 + 4000).toISOString()
    );
    k = kinematicsService.getKinematics(2);
    assert.equal(k.turnCandidateCount, 1);
    assert.equal(k.laps, 1);

    // Third spike after lockout period (12000 ms later) triggers next lap
    kinematicsService.processTelemetry(
      2,
      "left_imu",
      { ax_g: 0.5, gy_dps: 285, gz_dps: 155 },
      new Date(t0 + 12000).toISOString()
    );
    k = kinematicsService.getKinematics(2);
    assert.equal(k.turnCandidateCount, 2);
    assert.equal(k.laps, 2);
    assert.equal(k.estimatedDistanceMeters, 50);
  });

  await t.test("Reset clears kinematics state cleanly", () => {
    kinematicsService.processTelemetry(2, "left_imu", { ax_g: 1.5 }, new Date().toISOString());
    kinematicsService.reset(2);

    const k = kinematicsService.getKinematics(2);
    assert.equal(k.strokeCount, 0);
    assert.equal(k.laps, 0);
    assert.equal(k.estimatedDistanceMeters, 0);
  });
});
