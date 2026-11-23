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
