const test = require("node:test");
const assert = require("node:assert/strict");
const qualityTracker = require("../src/services/qualityTracker");

test("QualityTracker Tests", async (t) => {
  t.beforeEach(() => {
    qualityTracker.reset();
  });

  await t.test("Tracks Swimmer 1 physiological packets", () => {
    qualityTracker.recordPacket({
      swimmerId: 1,
      dataType: "simulated",
      topic: "swimmer/1/data",
      receivedAt: new Date().toISOString(),
      data: { hr: 130 },
    });

    const metrics = qualityTracker.getQualityMetrics(1);
    assert.equal(metrics.totalPackets, 1);
    assert.equal(metrics.swimmerId, 1);
    assert.ok(metrics.lastPacketAt);
  });

  await t.test("Detects sequence gaps in Swimmer 2 streams", () => {
    const stream = "swimmer/2/left/imu";

    // Packet seq 100
    qualityTracker.recordPacket({
      swimmerId: 2,
      dataType: "left_imu",
      topic: stream,
      data: { seq: 100, timestamp_ms: 1000 },
    });

    // Packet seq 103 (gaps: 101, 102 missing => 2 lost packets)
    qualityTracker.recordPacket({
      swimmerId: 2,
      dataType: "left_imu",
      topic: stream,
      data: { seq: 103, timestamp_ms: 1060 },
    });

    const metrics = qualityTracker.getQualityMetrics(2);
    assert.equal(metrics.left.totalPackets, 2);
    assert.equal(metrics.left.gaps, 2);
    assert.equal(metrics.left.lastSeq, 103);
  });

  await t.test("Detects duplicate sequence numbers", () => {
    const stream = "swimmer/2/right/imu";

    qualityTracker.recordPacket({
      swimmerId: 2,
      dataType: "right_imu",
      topic: stream,
      data: { seq: 50, timestamp_ms: 5000 },
    });

    // Duplicate seq 50
    qualityTracker.recordPacket({
      swimmerId: 2,
      dataType: "right_imu",
      topic: stream,
      data: { seq: 50, timestamp_ms: 5000 },
    });

    const metrics = qualityTracker.getQualityMetrics(2);
    assert.equal(metrics.right.totalPackets, 2);
    assert.equal(metrics.right.duplicates, 1);
  });

  await t.test("Detects sequence resets (ESP reboot)", () => {
    const stream = "swimmer/2/left/imu";

    qualityTracker.recordPacket({
      swimmerId: 2,
      dataType: "left_imu",
      topic: stream,
      data: { seq: 1200, timestamp_ms: 24000 },
    });

    // Device reboots, resets seq to 1
    qualityTracker.recordPacket({
      swimmerId: 2,
      dataType: "left_imu",
      topic: stream,
      data: { seq: 1, timestamp_ms: 20 },
    });

    const metrics = qualityTracker.getQualityMetrics(2);
    assert.equal(metrics.left.resets, 1);
    assert.equal(metrics.left.lastSeq, 1);
  });

  await t.test("Tracks bilateral arrival skew", () => {
    qualityTracker.recordPacket({
      swimmerId: 2,
      dataType: "bilateral_processed",
      topic: "swimmer/2/processed",
      data: { arrival_delta_ms: 3.5 },
    });

    qualityTracker.recordPacket({
      swimmerId: 2,
      dataType: "bilateral_processed",
      topic: "swimmer/2/processed",
      data: { arrival_delta_ms: 4.5 },
    });

    const metrics = qualityTracker.getQualityMetrics(2);
    assert.equal(metrics.bilateralSync.totalPairs, 2);
    assert.equal(metrics.bilateralSync.avgArrivalDeltaMs, 4.0);
    assert.equal(metrics.bilateralSync.maxArrivalDeltaMs, 4.5);
  });
});
