const test = require("node:test");
const assert = require("node:assert/strict");
const sessionService = require("../src/services/sessionService");

test("SessionService Unit Tests", async (t) => {
  await t.test("_computeSessionMetrics for Swimmer 1 (Physiological)", () => {
    const session = { swimmerId: 1 };
    const durationSeconds = 120;
    const telemetry = [
      { data: { hr: 140, spo2: 98, velocity: 1.4, distance: 25, lap: 1 } },
      { data: { hr: 150, spo2: 97, velocity: 1.6, distance: 50, lap: 2 } },
      { data: { hr: 160, spo2: 99, velocity: 1.5, distance: 75, lap: 3 } },
    ];

    const metrics = sessionService._computeSessionMetrics(session, telemetry, durationSeconds);

    assert.equal(metrics.totalPackets, 3);
    assert.equal(metrics.avgHeartRate, 150);
    assert.equal(metrics.maxHeartRate, 160);
    assert.equal(metrics.avgSpO2, 98.0);
    assert.equal(metrics.avgVelocity, 1.5);
    assert.equal(metrics.totalDistanceMeters, 75);
    assert.equal(metrics.laps, 3);
  });

  await t.test("_computeSessionMetrics for Swimmer 2 (Bilateral IMU)", () => {
    const session = { swimmerId: 2 };
    const durationSeconds = 60;
    const telemetry = [
      { dataType: "left_imu", data: { seq: 1 } },
      { dataType: "right_imu", data: { seq: 1 } },
      { dataType: "bilateral_processed", data: { accel_symmetry_ratio: 0.95 } },
      { dataType: "left_imu", data: { seq: 2 } },
      { dataType: "right_imu", data: { seq: 2 } },
      { dataType: "bilateral_processed", data: { accel_symmetry_ratio: 0.85 } },
    ];

    const metrics = sessionService._computeSessionMetrics(session, telemetry, durationSeconds);

    assert.equal(metrics.totalPackets, 6);
    assert.equal(metrics.symmetryScore, 90); // Average of 95% and 85%
    assert.ok(metrics.qualityScore > 0);
  });

  await t.test("Active session memory cache operations", () => {
    // Clear cache
    sessionService.activeSessions.clear();
    assert.equal(sessionService.getActiveSession(1), null);
    assert.equal(sessionService.getAllActiveSessions().length, 0);

    // Simulate session active
    const dummy = { sessionId: "uuid-123", swimmerId: 1, status: "active" };
    sessionService.activeSessions.set(1, dummy);

    assert.deepEqual(sessionService.getActiveSession(1), dummy);
    assert.equal(sessionService.getAllActiveSessions().length, 1);

    // Clean up
    sessionService.activeSessions.delete(1);
    assert.equal(sessionService.getActiveSession(1), null);
  });
});
