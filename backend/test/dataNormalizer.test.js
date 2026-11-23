const test = require("node:test");
const assert = require("node:assert/strict");
const { validateAndNormalize, getValidationStats, resetValidationStats } = require("../src/utils/dataNormalizer");

test("DataNormalizer Tests", async (t) => {
  t.beforeEach(() => {
    resetValidationStats();
  });

  await t.test("Validates Swimmer 1 (Contract 1) successfully", () => {
    const payload = JSON.stringify({
      id: 1,
      status: "swimming",
      stroke_type: "freestyle",
      hr: 142,
      spo2: 98,
      br: 24,
      fatigue: 35,
      velocity: 1.45,
      distance: 50,
      lap: 1,
      length: 2,
      alert: "normal",
      imu: { ax: 0.1, ay: 0.2, az: 0.98, gx: 10, gy: 5, gz: 2 },
    });

    const result = validateAndNormalize("swimmer/1/data", payload);
    assert.ok(result);
    assert.equal(result.swimmerId, 1);
    assert.equal(result.dataType, "simulated");
    assert.equal(result.data.hr, 142);
    assert.equal(result.data.stroke_type, "freestyle");
  });

  await t.test("Validates Swimmer 2 Left IMU (Contract 2) successfully", () => {
    const payload = JSON.stringify({
      swimmer_id: 2,
      node_id: "esp8266_left",
      side: "left",
      seq: 105,
      timestamp_ms: 54321,
      ax_g: 0.12,
      ay_g: -0.45,
      az_g: 0.88,
      gx_dps: 15.2,
      gy_dps: -8.1,
      gz_dps: 4.3,
      accel_magnitude_g: 0.99,
    });

    const result = validateAndNormalize("swimmer/2/left/imu", payload);
    assert.ok(result);
    assert.equal(result.swimmerId, 2);
    assert.equal(result.dataType, "left_imu");
    assert.equal(result.data.seq, 105);
    assert.equal(result.data.ax_g, 0.12);
  });

  await t.test("Allows additive fields via passthrough (protected contract rule)", () => {
    const payload = JSON.stringify({
      swimmer_id: 2,
      node_id: "esp8266_right",
      side: "right",
      seq: 106,
      timestamp_ms: 54341,
      ax_g: 0.15,
      ay_g: -0.40,
      az_g: 0.89,
      gx_dps: 14.1,
      gy_dps: -7.5,
      gz_dps: 3.9,
      accel_magnitude_g: 1.01,
      battery_mv: 3750, // Additive field
      temperature_c: 24.5, // Additive field
    });

    const result = validateAndNormalize("swimmer/2/right/imu", payload);
    assert.ok(result);
    assert.equal(result.data.battery_mv, 3750);
    assert.equal(result.data.temperature_c, 24.5);
  });

  await t.test("Validates Swimmer 2 Bilateral Processed (Contract 3) successfully", () => {
    const payload = JSON.stringify({
      swimmer_id: 2,
      data_type: "bilateral_processed",
      left_source: "real",
      right_source: "real",
      left_seq: 105,
      right_seq: 105,
      left_timestamp_ms: 54320,
      right_timestamp_ms: 54322,
      pair_id: 42,
      arrival_delta_ms: 2.1,
      left_accel_magnitude_g: 0.99,
      right_accel_magnitude_g: 1.01,
      mean_accel_magnitude_g: 1.00,
      accel_magnitude_difference_g: 0.02,
      left_gyro_magnitude_dps: 16.5,
      right_gyro_magnitude_dps: 15.8,
      mean_gyro_magnitude_dps: 16.15,
      gyro_magnitude_difference_dps: 0.7,
      accel_symmetry_ratio: 0.98,
      gyro_symmetry_ratio: 0.95,
    });

    const result = validateAndNormalize("swimmer/2/processed", payload);
    assert.ok(result);
    assert.equal(result.swimmerId, 2);
    assert.equal(result.dataType, "bilateral_processed");
    assert.equal(result.data.pair_id, 42);
    assert.equal(result.data.arrival_delta_ms, 2.1);
  });

  await t.test("Rejects malformed JSON and tracks rejection stats", () => {
    const corruptPayload = "{ invalid json string ";
    const result = validateAndNormalize("swimmer/2/left/imu", corruptPayload);

    assert.equal(result.success, false);
    assert.ok(result.error);
    const stats = getValidationStats();
    assert.equal(stats.totalRejected, 1);
    assert.equal(stats.rejectedByTopic["swimmer/2/left/imu"], 1);
  });

  await t.test("Rejects payloads missing critical contract fields", () => {
    // Missing required fields like seq and timestamp_ms
    const invalidPayload = JSON.stringify({
      swimmer_id: 2,
      node_id: "esp8266_left",
      side: "left",
      ax_g: 0.5,
    });

    const result = validateAndNormalize("swimmer/2/left/imu", invalidPayload);
    assert.equal(result.success, false);
    assert.ok(result.error);
    const stats = getValidationStats();
    assert.equal(stats.totalRejected, 1);
    assert.ok(stats.lastRejectionReason);
  });
});
