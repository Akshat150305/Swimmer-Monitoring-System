const { z } = require("zod");

// Contract 1: Swimmer 1 (Physiological / Simulator)
const swimmer1DataSchema = z.object({
  id: z.number().default(1),
  status: z.string().default("swimming"),
  stroke_type: z.string().default("freestyle"),
  hr: z.number(),
  spo2: z.number(),
  br: z.number(),
  fatigue: z.number().default(0),
  velocity: z.number().default(0),
  distance: z.number().default(0),
  lap: z.number().default(0),
  length: z.number().default(0),
  timestamp: z.number().default(() => Date.now()),
  alert: z.string().default("normal"),
  imu: z.object({
    ax: z.number().default(0),
    ay: z.number().default(0),
    az: z.number().default(1),
    gx: z.number().default(0),
    gy: z.number().default(0),
    gz: z.number().default(0),
  }).default({}),
}).passthrough();

// Contract 2: Swimmer 2 Raw IMU (Left / Right)
const rawIMUSchema = z.object({
  swimmer_id: z.number().default(2),
  node_id: z.string(),
  side: z.enum(["left", "right"]).or(z.string()),
  seq: z.number().int().nonnegative(),
  timestamp_ms: z.number().nonnegative(),
  ax_g: z.number(),
  ay_g: z.number(),
  az_g: z.number(),
  gx_raw_dps: z.number().optional(),
  gy_raw_dps: z.number().optional(),
  gz_raw_dps: z.number().optional(),
  gx_dps: z.number(),
  gy_dps: z.number(),
  gz_dps: z.number(),
  accel_magnitude_g: z.number().nonnegative(),
}).passthrough();

// Contract 3: Swimmer 2 Processed Bilateral
const processedIMUSchema = z.object({
  swimmer_id: z.number().default(2),
  data_type: z.literal("bilateral_processed").default("bilateral_processed"),
  left_source: z.string().default("real"),
  right_source: z.string().default("real"),
  left_session_id: z.string().optional(),
  right_session_id: z.string().optional(),
  left_seq: z.number().int().optional(),
  right_seq: z.number().int().optional(),
  left_timestamp_ms: z.number().optional(),
  right_timestamp_ms: z.number().optional(),
  pair_id: z.number().int().nonnegative().optional(),
  arrival_delta_ms: z.number().nonnegative().default(0),
  left_accel_magnitude_g: z.number().default(0),
  right_accel_magnitude_g: z.number().default(0),
  mean_accel_magnitude_g: z.number().default(0),
  accel_magnitude_difference_g: z.number().default(0),
  left_gyro_magnitude_dps: z.number().default(0),
  right_gyro_magnitude_dps: z.number().default(0),
  mean_gyro_magnitude_dps: z.number().default(0),
  gyro_magnitude_difference_dps: z.number().default(0),
  accel_symmetry_ratio: z.number().min(0).max(1).default(1),
  gyro_symmetry_ratio: z.number().min(0).max(1).default(1),
}).passthrough();

const validationStats = {
  totalReceived: 0,
  totalValid: 0,
  totalRejected: 0,
  rejectedByTopic: {
    "swimmer/1/data": 0,
    "swimmer/2/left/imu": 0,
    "swimmer/2/right/imu": 0,
    "swimmer/2/processed": 0,
  },
  lastRejectionReason: null,
};

function validateAndNormalize(topic, rawPayload) {
  validationStats.totalReceived++;

  let parsed;
  try {
    if (typeof rawPayload === "string" || Buffer.isBuffer(rawPayload)) {
      parsed = JSON.parse(rawPayload.toString());
    } else if (typeof rawPayload === "object" && rawPayload !== null) {
      parsed = rawPayload;
    } else {
      throw new Error("Payload is not valid JSON or object");
    }
  } catch (err) {
    validationStats.totalRejected++;
    if (validationStats.rejectedByTopic[topic] !== undefined) {
      validationStats.rejectedByTopic[topic]++;
    }
    validationStats.lastRejectionReason = `JSON parse failed on ${topic}: ${err.message}`;
    return {
      success: false,
      error: `JSON parse error: ${err.message}`,
      raw: rawPayload,
    };
  }

  let swimmerId;
  let dataType;
  let validationResult;

  if (topic === "swimmer/1/data") {
    swimmerId = 1;
    dataType = "simulated";
    validationResult = swimmer1DataSchema.safeParse(parsed);
  } else if (topic === "swimmer/2/left/imu") {
    swimmerId = 2;
    dataType = "left_imu";
    validationResult = rawIMUSchema.safeParse(parsed);
  } else if (topic === "swimmer/2/right/imu") {
    swimmerId = 2;
    dataType = "right_imu";
    validationResult = rawIMUSchema.safeParse(parsed);
  } else if (topic === "swimmer/2/processed") {
    swimmerId = 2;
    dataType = "bilateral_processed";
    validationResult = processedIMUSchema.safeParse(parsed);
  } else {
    validationStats.totalRejected++;
    return {
      success: false,
      error: `Unrecognized topic: ${topic}`,
      raw: parsed,
    };
  }

  if (!validationResult.success) {
    validationStats.totalRejected++;
    if (validationStats.rejectedByTopic[topic] !== undefined) {
      validationStats.rejectedByTopic[topic]++;
    }
    const issues = validationResult.error.issues || validationResult.error.errors || [];
    const errMsg = issues.map((e) => `${(e.path || []).join(".")}: ${e.message}`).join("; ");
    validationStats.lastRejectionReason = `Validation failed on ${topic}: ${errMsg}`;
    return {
      success: false,
      error: errMsg,
      raw: parsed,
      swimmerId,
      dataType,
    };
  }

  validationStats.totalValid++;
  return {
    success: true,
    swimmerId,
    dataType,
    topic,
    data: validationResult.data,
  };
}

function getValidationStats() {
  return { ...validationStats };
}

function resetValidationStats() {
  validationStats.totalReceived = 0;
  validationStats.totalValid = 0;
  validationStats.totalRejected = 0;
  validationStats.rejectedByTopic = {
    "swimmer/1/data": 0,
    "swimmer/2/left/imu": 0,
    "swimmer/2/right/imu": 0,
    "swimmer/2/processed": 0,
  };
  validationStats.lastRejectionReason = null;
}

module.exports = {
  validateAndNormalize,
  getValidationStats,
  resetValidationStats,
  swimmer1DataSchema,
  rawIMUSchema,
  processedIMUSchema,
};
