const createMqttClient = require("../config/mqtt");
const { validateAndNormalize, getValidationStats } = require("../utils/dataNormalizer");
const telemetryBatcher = require("./telemetryBatcher");
const qualityTracker = require("./qualityTracker");
const socketService = require("./socketService");
const sessionService = require("./sessionService");
const inferenceService = require("./inferenceService");
const kinematicsService = require("./kinematicsService");

const TOPICS = [
  "swimmer/1/data",
  "swimmer/2/left/imu",
  "swimmer/2/right/imu",
  "swimmer/2/processed",
];

let isConnected = false;
let mqttClient = null;
const lastPacketTimestamps = {
  "swimmer/1/data": null,
  "swimmer/2/left/imu": null,
  "swimmer/2/right/imu": null,
  "swimmer/2/processed": null,
};

// Track packet rates per topic for monitoring
const topicPacketCounts = {
  "swimmer/1/data": 0,
  "swimmer/2/left/imu": 0,
  "swimmer/2/right/imu": 0,
  "swimmer/2/processed": 0,
};

// Fallback synthesizer state for bilateral pairing when Pi edge receiver is offline
let latestLeftImu = null;
let latestRightImu = null;
let lastEdgeProcessedAt = 0;
let lastSynthProcessedAt = 0;

function trySynthesizeBilateral(swimmerId, sessionId, receivedAt, io) {
  const now = Date.now();
  // If real edge Pi processed packet arrived within last 500ms, do not synthesize
  if (now - lastEdgeProcessedAt < 500) {
    return;
  }
  // Throttle synthesis to at most 50 Hz (~20 ms)
  if (now - lastSynthProcessedAt < 18) {
    return;
  }
  if (!latestLeftImu || !latestRightImu) {
    return;
  }

  const left = latestLeftImu;
  const right = latestRightImu;

  const leftMag = typeof left.accel_magnitude_g === "number"
    ? left.accel_magnitude_g
    : Math.sqrt((left.ax_g || 0) ** 2 + (left.ay_g || 0) ** 2 + (left.az_g || 0) ** 2);
  const rightMag = typeof right.accel_magnitude_g === "number"
    ? right.accel_magnitude_g
    : Math.sqrt((right.ax_g || 0) ** 2 + (right.ay_g || 0) ** 2 + (right.az_g || 0) ** 2);

  const meanAccel = (leftMag + rightMag) / 2;
  const accelDiff = Math.abs(leftMag - rightMag);
  const maxAccel = Math.max(leftMag, rightMag, 0.0001);
  const accelSymmetry = (Math.min(leftMag, rightMag) / maxAccel) * 100;

  const leftGyro = Math.sqrt((left.gx_dps || 0) ** 2 + (left.gy_dps || 0) ** 2 + (left.gz_dps || 0) ** 2);
  const rightGyro = Math.sqrt((right.gx_dps || 0) ** 2 + (right.gy_dps || 0) ** 2 + (right.gz_dps || 0) ** 2);
  const meanGyro = (leftGyro + rightGyro) / 2;
  const maxGyro = Math.max(leftGyro, rightGyro, 0.0001);
  const gyroSymmetry = (Math.min(leftGyro, rightGyro) / maxGyro) * 100;

  const arrivalDelta = Math.abs((left.timestamp_ms || 0) - (right.timestamp_ms || 0));

  const synthData = {
    pair_id: `synth-${left.seq || 0}-${right.seq || 0}`,
    swimmer_id: 2,
    left_timestamp_ms: left.timestamp_ms || now,
    right_timestamp_ms: right.timestamp_ms || now,
    left_seq: left.seq || 0,
    right_seq: right.seq || 0,
    left_accel_magnitude_g: Number(leftMag.toFixed(4)),
    right_accel_magnitude_g: Number(rightMag.toFixed(4)),
    mean_accel_magnitude_g: Number(meanAccel.toFixed(4)),
    accel_difference_g: Number(accelDiff.toFixed(4)),
    accel_symmetry_ratio: Number(accelSymmetry.toFixed(2)),
    left_gyro_magnitude_dps: Number(leftGyro.toFixed(2)),
    right_gyro_magnitude_dps: Number(rightGyro.toFixed(2)),
    mean_gyro_magnitude_dps: Number(meanGyro.toFixed(2)),
    gyro_symmetry_ratio: Number(gyroSymmetry.toFixed(2)),
    arrival_delta_ms: arrivalDelta,
    source: "backend_synthesizer_fallback",
  };

  lastSynthProcessedAt = now;
  lastPacketTimestamps["swimmer/2/processed"] = receivedAt.toISOString();
  topicPacketCounts["swimmer/2/processed"]++;

  const synthEvent = {
    swimmerId: 2,
    dataType: "bilateral_processed",
    topic: "swimmer/2/processed",
    sessionId,
    receivedAt: receivedAt.toISOString(),
    data: synthData,
  };

  if (io) {
    io.emit("swimmer:data", synthEvent);
  } else {
    socketService.broadcastTelemetry(synthEvent);
  }

  qualityTracker.recordPacket(synthEvent);
  kinematicsService.processTelemetry(2, "bilateral_processed", synthData, receivedAt);
}

const getMqttStatus = () => ({
  connected: isConnected,
  lastPackets: { ...lastPacketTimestamps },
  packetCounts: { ...topicPacketCounts },
  validation: getValidationStats(),
  batcher: telemetryBatcher.getMetrics(),
});

const startMqttService = (io = null) => {
  mqttClient = createMqttClient();

  mqttClient.on("connect", () => {
    isConnected = true;
    console.log("Connected to MQTT broker");

    mqttClient.subscribe(TOPICS, { qos: 1 }, (error) => {
      if (error) {
        console.error("MQTT subscription failed:", error.message);
        return;
      }

      console.log("Subscribed to MQTT topics:");
      TOPICS.forEach((topic) => console.log(`  - ${topic}`));
    });
  });

  mqttClient.on("message", (topic, payload) => {
    try {
      // 1. Validate and normalize payload against contracts
      const normalized = validateAndNormalize(topic, payload);
      if (!normalized || !normalized.success) {
        // Rejected corrupt/invalid packet
        return;
      }

      const { swimmerId, dataType, data } = normalized;
      const receivedAt = new Date();

      if (lastPacketTimestamps.hasOwnProperty(topic)) {
        lastPacketTimestamps[topic] = receivedAt.toISOString();
        topicPacketCounts[topic]++;
      }

      const activeSession = sessionService.getActiveSession(swimmerId);
      const sessionId = activeSession ? activeSession.sessionId : null;

      const event = {
        swimmerId,
        dataType,
        topic,
        sessionId,
        receivedAt: receivedAt.toISOString(),
        data,
      };

      // 2. Broadcast via Socket.IO immediately
      if (io) {
        io.emit("swimmer:data", event);
      } else {
        socketService.broadcastTelemetry(event);
      }

      // 3. Record in Quality Tracker
      qualityTracker.recordPacket(event);

      // 4. Feed into Real-Time ML Inference Engine
      inferenceService.processSample(swimmerId, dataType, data);

      // 5. Feed into Real-Time Kinematics Engine (strokes, turns, laps, distance)
      kinematicsService.processTelemetry(swimmerId, dataType, data, receivedAt);

      // Track IMU sides and synthesize paired bilateral telemetry if edge Pi is offline
      if (dataType === "left_imu") {
        latestLeftImu = data;
        trySynthesizeBilateral(swimmerId, sessionId, receivedAt, io);
      } else if (dataType === "right_imu") {
        latestRightImu = data;
        trySynthesizeBilateral(swimmerId, sessionId, receivedAt, io);
      } else if (dataType === "bilateral_processed") {
        lastEdgeProcessedAt = Date.now();
      }

      // 4. Enqueue into high-throughput database batcher
      const deviceTimestamp = data.timestamp ?? data.timestamp_ms ?? null;
      telemetryBatcher.enqueue({
        swimmerId,
        dataType,
        topic,
        sessionId,
        receivedAt,
        deviceTimestamp,
        data,
      });

    } catch (error) {
      console.error(`MQTT message processing failed on ${topic}:`, error.message);
    }
  });

  mqttClient.on("error", (error) => {
    isConnected = false;
    console.error("MQTT error:", error.message);
  });

  mqttClient.on("reconnect", () => {
    console.log("Reconnecting to MQTT broker...");
  });

  mqttClient.on("close", () => {
    isConnected = false;
    console.log("MQTT connection closed");
  });

  return mqttClient;
};

module.exports = {
  startMqttService,
  getMqttStatus,
};
