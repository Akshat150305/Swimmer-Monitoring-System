#!/usr/bin/env node

/**
 * DEV REPLAY TOOL — Swimmer Monitoring System
 *
 * Emits synthetic / recorded-style telemetry packets matching true hardware & edge contracts:
 * - swimmer/1/data (1 Hz simulated physiological)
 * - swimmer/2/left/imu (up to 50 Hz raw MPU6050)
 * - swimmer/2/right/imu (up to 50 Hz raw MPU6050)
 * - swimmer/2/processed (bilateral paired metrics)
 *
 * Options:
 *   --rate <hz>        Sample rate per IMU side (default: 50)
 *   --duration <sec>   Duration in seconds (default: 30, 0 = infinite)
 *   --loss <pct>       Simulated packet drop percentage (default: 0)
 *   --jitter <ms>      Maximum random timing jitter in ms (default: 0)
 *   --duplicates <pct> Duplicate packet percentage (default: 0)
 *   --reorder <pct>    Out-of-order packet percentage (default: 0)
 *   --host <host>      MQTT broker host (default: 127.0.0.1)
 *   --port <port>      MQTT broker port (default: 1883)
 *   --username <user>  MQTT username (default: swimmer)
 *   --password <pass>  MQTT password (default: env MQTT_PASSWORD or empty)
 */

const path = require("path");
const fs = require("fs");
let mqtt;
try {
  mqtt = require("mqtt");
} catch {
  try {
    mqtt = require(path.join(__dirname, "../../backend/node_modules/mqtt"));
  } catch {
    console.error("Failed to load 'mqtt' module. Run 'npm install' in backend/ or run with NODE_PATH=backend/node_modules");
    process.exit(1);
  }
}

// Robustly load backend/.env if present
const envPath = path.join(__dirname, "../../backend/.env");
if (fs.existsSync(envPath)) {
  try {
    const envContent = fs.readFileSync(envPath, "utf8");
    for (const rawLine of envContent.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eqIdx = line.indexOf("=");
      if (eqIdx !== -1) {
        const key = line.slice(0, eqIdx).trim();
        const val = line.slice(eqIdx + 1).trim();
        if (!process.env[key]) {
          process.env[key] = val;
        }
      }
    }
  } catch {
    // env parsing fallback
  }
}

const args = process.argv.slice(2);
function getArg(flag, defaultValue) {
  const index = args.indexOf(flag);
  if (index !== -1 && index + 1 < args.length) {
    return args[index + 1];
  }
  return defaultValue;
}

const RATE_HZ = Number(getArg("--rate", 50));
const DURATION_SEC = Number(getArg("--duration", 30));
const LOSS_PCT = Number(getArg("--loss", 0));
const JITTER_MS = Number(getArg("--jitter", 0));
const DUP_PCT = Number(getArg("--duplicates", 0));
const REORDER_PCT = Number(getArg("--reorder", 0));
const MQTT_HOST = getArg("--host", process.env.MQTT_HOST || "127.0.0.1");
const MQTT_PORT = Number(getArg("--port", process.env.MQTT_PORT || 1883));
const MQTT_USER = getArg("--username", process.env.MQTT_USERNAME || "swimmer");
const MQTT_PASS = getArg("--password", process.env.MQTT_PASSWORD || "");

console.log("==================================================");
console.log("SWIMMER MONITORING SYSTEM — DEV REPLAY TOOL");
console.log("==================================================");
console.log(`Target Broker : mqtt://${MQTT_HOST}:${MQTT_PORT}`);
console.log(`IMU Rate      : ${RATE_HZ} Hz per side`);
console.log(`Duration      : ${DURATION_SEC === 0 ? "Infinite" : `${DURATION_SEC} seconds`}`);
console.log(`Loss / Jitter : ${LOSS_PCT}% loss | ${JITTER_MS}ms jitter`);
console.log(`Anomalies     : ${DUP_PCT}% duplicates | ${REORDER_PCT}% reordered`);
console.log("--------------------------------------------------");

const client = mqtt.connect(`mqtt://${MQTT_HOST}:${MQTT_PORT}`, {
  username: MQTT_USER,
  password: MQTT_PASS,
  clientId: `swimmer-dev-replay-${Date.now()}`,
  clean: true,
  connectTimeout: 5000,
  reconnectPeriod: 2000,
});

let leftSeq = 0;
let rightSeq = 0;
let pairId = 0;
let simPhase = 0;
let swimmer1Dist = 0;
let swimmer1Hr = 135;
let running = true;
let totalPublished = 0;
let errorLogged = false;

client.on("connect", () => {
  console.log("[REPLAY] Connected to MQTT broker. Starting playback...");
  startStreaming();
});

client.on("error", (err) => {
  if (!errorLogged) {
    errorLogged = true;
    console.error("[REPLAY] MQTT connection error:", err.message);
    console.log("--------------------------------------------------");
    console.log(`[REPLAY] Could not connect to MQTT broker at ${MQTT_HOST}:${MQTT_PORT}.`);
    console.log("[REPLAY] Tips to start:");
    console.log("  1. If testing locally: start the dev broker with:");
    console.log("     npm run broker");
    console.log("  2. If using your Raspberry Pi broker: specify the host:");
    console.log("     node tools/replay/replay.js --host 10.68.132.228");
    console.log("--------------------------------------------------");
  }
});

function createSwimmer1Packet(elapsedSec) {
  swimmer1Dist += 1.35;
  swimmer1Hr = 130 + Math.sin(elapsedSec * 0.1) * 25 + (Math.random() - 0.5) * 4;
  const lap = Math.floor(swimmer1Dist / 50);

  return {
    id: 1,
    status: "swimming",
    stroke_type: "freestyle",
    hr: Math.round(swimmer1Hr),
    spo2: Math.round(98 - (swimmer1Dist / 1000) * 2),
    br: Math.round(24 + Math.sin(elapsedSec * 0.08) * 6),
    fatigue: Number(Math.min(1.0, 0.1 + (swimmer1Dist / 1500)).toFixed(4)),
    velocity: Number((1.35 + (Math.random() - 0.5) * 0.08).toFixed(3)),
    distance: Number(swimmer1Dist.toFixed(2)),
    lap,
    length: lap,
    timestamp: Date.now(),
    alert: swimmer1Hr > 175 ? "warning" : "normal",
    imu: {
      ax: Number((Math.sin(elapsedSec * 3) * 0.5).toFixed(4)),
      ay: Number((Math.cos(elapsedSec * 3) * 0.3).toFixed(4)),
      az: Number((1.0 + Math.sin(elapsedSec * 1.5) * 0.2).toFixed(4)),
      gx: Number((Math.cos(elapsedSec * 3) * 40).toFixed(3)),
      gy: Number((Math.sin(elapsedSec * 3) * 20).toFixed(3)),
      gz: Number((Math.sin(elapsedSec * 1.5) * 15).toFixed(3)),
    },
    _dev_replay: true,
  };
}

function createRawIMUPacket(side, seq, phaseOffset = 0) {
  const t = Date.now() / 1000;
  const strokeFreq = 1.1; // ~66 strokes per minute
  const angle = t * 2 * Math.PI * strokeFreq + phaseOffset;

  // Realistic arm recovery & pull acceleration waveform
  const ax = Math.sin(angle) * 0.65 + (Math.random() - 0.5) * 0.05;
  const ay = Math.cos(angle) * 0.45 + (Math.random() - 0.5) * 0.05;
  const az = 0.98 + Math.sin(angle * 2) * 0.35 + (Math.random() - 0.5) * 0.04;

  const gx = Math.cos(angle) * 85.0 + (Math.random() - 0.5) * 3.0;
  const gy = Math.sin(angle) * 45.0 + (Math.random() - 0.5) * 2.5;
  const gz = Math.sin(angle * 0.5) * 30.0 + (Math.random() - 0.5) * 2.0;

  const mag = Math.sqrt(ax * ax + ay * ay + az * az);

  return {
    swimmer_id: 2,
    node_id: side,
    side: side,
    seq: seq,
    timestamp_ms: Date.now() % 100000000,
    ax_g: Number(ax.toFixed(4)),
    ay_g: Number(ay.toFixed(4)),
    az_g: Number(az.toFixed(4)),
    gx_raw_dps: Number((gx + 4.2).toFixed(4)),
    gy_raw_dps: Number((gy - 1.8).toFixed(4)),
    gz_raw_dps: Number((gz + 0.5).toFixed(4)),
    gx_dps: Number(gx.toFixed(4)),
    gy_dps: Number(gy.toFixed(4)),
    gz_dps: Number(gz.toFixed(4)),
    accel_magnitude_g: Number(mag.toFixed(4)),
    _dev_replay: true,
  };
}

function createProcessedPacket(left, right) {
  pairId++;
  const leftMag = left.accel_magnitude_g;
  const rightMag = right.accel_magnitude_g;
  const leftGyro = Math.sqrt(left.gx_dps ** 2 + left.gy_dps ** 2 + left.gz_dps ** 2);
  const rightGyro = Math.sqrt(right.gx_dps ** 2 + right.gy_dps ** 2 + right.gz_dps ** 2);

  const safeRatio = (a, b) => {
    const denom = Math.max(Math.abs(a), Math.abs(b));
    return denom === 0 ? 1.0 : Math.min(Math.abs(a), Math.abs(b)) / denom;
  };

  return {
    swimmer_id: 2,
    data_type: "bilateral_processed",
    left_source: "replay",
    right_source: "replay",
    left_session_id: "dev-replay-sess-left",
    right_session_id: "dev-replay-sess-right",
    left_seq: left.seq,
    right_seq: right.seq,
    left_timestamp_ms: left.timestamp_ms,
    right_timestamp_ms: right.timestamp_ms,
    pair_id: pairId,
    arrival_delta_ms: Number((Math.random() * 4.5).toFixed(2)),
    left_accel_magnitude_g: leftMag,
    right_accel_magnitude_g: rightMag,
    mean_accel_magnitude_g: Number(((leftMag + rightMag) / 2).toFixed(4)),
    accel_magnitude_difference_g: Number(Math.abs(leftMag - rightMag).toFixed(4)),
    left_gyro_magnitude_dps: Number(leftGyro.toFixed(3)),
    right_gyro_magnitude_dps: Number(rightGyro.toFixed(3)),
    mean_gyro_magnitude_dps: Number(((leftGyro + rightGyro) / 2).toFixed(3)),
    gyro_magnitude_difference_dps: Number(Math.abs(leftGyro - rightGyro).toFixed(3)),
    accel_symmetry_ratio: Number(safeRatio(leftMag, rightMag).toFixed(4)),
    gyro_symmetry_ratio: Number(safeRatio(leftGyro, rightGyro).toFixed(4)),
    _dev_replay: true,
  };
}

function startStreaming() {
  const imuIntervalMs = Math.round(1000 / RATE_HZ);
  const startTime = Date.now();

  // Swimmer 1 interval (1 Hz)
  const swimmer1Timer = setInterval(() => {
    if (!running) return;
    const elapsed = (Date.now() - startTime) / 1000;
    const pkt = createSwimmer1Packet(elapsed);
    client.publish("swimmer/1/data", JSON.stringify(pkt), { qos: 1 });
    totalPublished++;
  }, 1000);

  // Swimmer 2 Dual IMU interval (RATE_HZ)
  const imuTimer = setInterval(() => {
    if (!running) return;

    // Simulate loss
    if (LOSS_PCT > 0 && Math.random() * 100 < LOSS_PCT) {
      return;
    }

    leftSeq++;
    rightSeq++;
    simPhase += 0.05;

    // Phase offset between left and right arm (pi rad = 180 deg out of phase for freestyle)
    const leftPkt = createRawIMUPacket("left", leftSeq, 0);
    const rightPkt = createRawIMUPacket("right", rightSeq, Math.PI);
    const procPkt = createProcessedPacket(leftPkt, rightPkt);

    const publishPackets = () => {
      client.publish("swimmer/2/left/imu", JSON.stringify(leftPkt), { qos: 1 });
      client.publish("swimmer/2/right/imu", JSON.stringify(rightPkt), { qos: 1 });
      client.publish("swimmer/2/processed", JSON.stringify(procPkt), { qos: 1 });
      totalPublished += 3;

      // Duplicate simulation
      if (DUP_PCT > 0 && Math.random() * 100 < DUP_PCT) {
        client.publish("swimmer/2/left/imu", JSON.stringify(leftPkt), { qos: 1 });
        totalPublished++;
      }
    };

    if (JITTER_MS > 0) {
      const delay = Math.random() * JITTER_MS;
      setTimeout(publishPackets, delay);
    } else {
      publishPackets();
    }

    if (totalPublished % 250 === 0) {
      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
      const effectiveRate = (totalPublished / Math.max(1, (Date.now() - startTime) / 1000)).toFixed(1);
      console.log(`[REPLAY] ${elapsed}s elapsed | ${totalPublished} packets published (~${effectiveRate} pkts/s)`);
    }

    if (DURATION_SEC > 0 && (Date.now() - startTime) / 1000 >= DURATION_SEC) {
      stopStreaming(swimmer1Timer, imuTimer, startTime);
    }
  }, imuIntervalMs);

  process.on("SIGINT", () => {
    stopStreaming(swimmer1Timer, imuTimer, startTime);
  });
}

function stopStreaming(t1, t2, startTime) {
  if (!running) return;
  running = false;
  clearInterval(t1);
  clearInterval(t2);

  const duration = ((Date.now() - startTime) / 1000).toFixed(2);
  console.log("--------------------------------------------------");
  console.log(`[REPLAY] Playback finished. Total packets: ${totalPublished} in ${duration}s`);
  client.end(true, () => {
    console.log("[REPLAY] Disconnected.");
    process.exit(0);
  });
}
