const SwimmerData = require("../models/SwimmerData");
const qualityTracker = require("../services/qualityTracker");

const SWIMMERS_METADATA = [
  {
    id: 1,
    name: "Swimmer 1 (Physiological)",
    type: "physiological",
    description: "Physiological and simulated performance stream (HR, SpO2, breathing rate, stroke style).",
  },
  {
    id: 2,
    name: "Swimmer 2 (Bilateral IMU)",
    type: "bilateral_imu",
    description: "High-frequency bilateral IMU sensor stream (left/right wrists/arms, 50 Hz published, 44 Hz DLPF).",
  },
];

// 1. GET /api/swimmers - List swimmers with real-time health stats
const getSwimmers = async (req, res) => {
  try {
    const quality = qualityTracker.getQualityMetrics();

    const data = SWIMMERS_METADATA.map((swimmer) => {
      const q = swimmer.id === 1 ? quality.swimmer1 : quality.swimmer2;
      return {
        ...swimmer,
        isLive: q ? q.isLive : false,
        packetRateHz: q ? q.packetRateHz || 0 : 0,
        qualityScore: q ? q.qualityScore : 100,
        lastPacketAt: q ? q.lastPacketAt : null,
      };
    });

    res.json({ success: true, count: data.length, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// 2. GET /api/swimmers/:id/latest - Latest telemetry packet per dataType
const getLatestTelemetry = async (req, res) => {
  try {
    const swimmerId = Number(req.params.id);
    if (![1, 2].includes(swimmerId)) {
      return res.status(404).json({ success: false, error: `Swimmer ${req.params.id} not found` });
    }

    const latestByDataType = await SwimmerData.aggregate([
      { $match: { swimmerId } },
      { $sort: { receivedAt: -1 } },
      {
        $group: {
          _id: "$dataType",
          latest: { $first: "$$ROOT" },
        },
      },
    ]);

    const result = {};
    latestByDataType.forEach((item) => {
      result[item._id] = item.latest;
    });

    res.json({
      success: true,
      swimmerId,
      data: result,
      isEmpty: Object.keys(result).length === 0,
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// 3. GET /api/swimmers/:id/history - Query historical telemetry with filters
const getTelemetryHistory = async (req, res) => {
  try {
    const swimmerId = Number(req.params.id);
    const { dataType, startTime, endTime, sessionId, limit = 500, downsample = 1 } = req.query;

    const maxLimit = Math.min(Math.max(1, parseInt(limit, 10) || 500), 5000);
    const step = Math.max(1, parseInt(downsample, 10) || 1);

    let records = [];
    let totalMatched = 0;

    try {
      const filter = { swimmerId };
      if (dataType) filter.dataType = dataType;
      if (sessionId) filter.sessionId = sessionId;
      if (startTime || endTime) {
        filter.receivedAt = {};
        if (startTime) filter.receivedAt.$gte = new Date(startTime);
        if (endTime) filter.receivedAt.$lte = new Date(endTime);
      }

      totalMatched = await SwimmerData.countDocuments(filter);
      if (totalMatched > 0) {
        const query = SwimmerData.find(filter)
          .sort({ receivedAt: -1 })
          .limit(maxLimit * step)
          .lean();

        const rawRecords = await query;
        records = step === 1 ? rawRecords : rawRecords.filter((_, idx) => idx % step === 0);
        records.reverse();
      }
    } catch {
      // MongoDB offline fallback
      records = [];
    }

    // In-memory fallback if MongoDB returned no records (e.g. offline dev mode)
    if (records.length === 0) {
      const inMemory = qualityTracker.getRecentTelemetry(swimmerId, maxLimit);
      records = inMemory.map((item) => ({
        swimmerId: item.swimmerId,
        dataType: item.dataType,
        topic: item.topic,
        receivedAt: item.receivedAt,
        data: item.data,
      }));
      totalMatched = records.length;
    }

    res.json({
      success: true,
      swimmerId,
      count: records.length,
      totalMatched,
      limit: maxLimit,
      downsample: step,
      data: records,
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// 4. GET /api/swimmers/:id/quality - Real-time quality metrics
const getQuality = async (req, res) => {
  try {
    const swimmerId = Number(req.params.id);
    if (![1, 2].includes(swimmerId)) {
      return res.status(404).json({ success: false, error: `Swimmer ${req.params.id} not found` });
    }

    const quality = qualityTracker.getQualityMetrics(swimmerId);
    res.json({
      success: true,
      swimmerId,
      quality,
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// 5. GET /api/swimmers/:id/export - Stream/export raw & processed data as CSV or JSON
const exportTelemetry = async (req, res) => {
  try {
    const swimmerId = Number(req.params.id);
    const { format = "json", dataType, startTime, endTime, sessionId, limit = 10000 } = req.query;

    const filter = { swimmerId };
    if (dataType) filter.dataType = dataType;
    if (sessionId) filter.sessionId = sessionId;
    if (startTime || endTime) {
      filter.receivedAt = {};
      if (startTime) filter.receivedAt.$gte = new Date(startTime);
      if (endTime) filter.receivedAt.$lte = new Date(endTime);
    }

    const records = await SwimmerData.find(filter)
      .sort({ receivedAt: 1 })
      .limit(Math.min(parseInt(limit, 10) || 10000, 50000))
      .lean();

    const timestampStr = new Date().toISOString().replace(/[:.]/g, "-");

    if (format === "csv") {
      res.setHeader("Content-Type", "text/csv");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="swimmer_${swimmerId}_export_${timestampStr}.csv"`
      );

      if (records.length === 0) {
        return res.send("No records found\n");
      }

      // Format CSV based on dataType / swimmer
      if (swimmerId === 1) {
        const headers = [
          "receivedAt",
          "dataType",
          "status",
          "stroke_type",
          "hr",
          "spo2",
          "br",
          "fatigue",
          "velocity",
          "distance",
          "lap",
          "length",
          "alert",
          "ax",
          "ay",
          "az",
          "gx",
          "gy",
          "gz",
        ];
        res.write(headers.join(",") + "\n");
        records.forEach((r) => {
          const d = r.data || {};
          const imu = d.imu || {};
          const row = [
            r.receivedAt ? r.receivedAt.toISOString() : "",
            r.dataType,
            `"${d.status || ""}"`,
            `"${d.stroke_type || ""}"`,
            d.hr ?? "",
            d.spo2 ?? "",
            d.br ?? "",
            d.fatigue ?? "",
            d.velocity ?? "",
            d.distance ?? "",
            d.lap ?? "",
            d.length ?? "",
            `"${d.alert || ""}"`,
            imu.ax ?? "",
            imu.ay ?? "",
            imu.az ?? "",
            imu.gx ?? "",
            imu.gy ?? "",
            imu.gz ?? "",
          ];
          res.write(row.join(",") + "\n");
        });
      } else {
        // Swimmer 2
        const headers = [
          "receivedAt",
          "dataType",
          "node_id",
          "side",
          "seq",
          "timestamp_ms",
          "ax_g",
          "ay_g",
          "az_g",
          "gx_dps",
          "gy_dps",
          "gz_dps",
          "accel_magnitude_g",
          "arrival_delta_ms",
          "left_accel_magnitude_g",
          "right_accel_magnitude_g",
          "mean_accel_magnitude_g",
          "accel_magnitude_difference_g",
          "left_gyro_magnitude_dps",
          "right_gyro_magnitude_dps",
          "mean_gyro_magnitude_dps",
          "gyro_magnitude_difference_dps",
          "accel_symmetry_ratio",
          "gyro_symmetry_ratio",
        ];
        res.write(headers.join(",") + "\n");
        records.forEach((r) => {
          const d = r.data || {};
          const row = [
            r.receivedAt ? r.receivedAt.toISOString() : "",
            r.dataType,
            `"${d.node_id || ""}"`,
            `"${d.side || ""}"`,
            d.seq ?? "",
            d.timestamp_ms ?? "",
            d.ax_g ?? "",
            d.ay_g ?? "",
            d.az_g ?? "",
            d.gx_dps ?? "",
            d.gy_dps ?? "",
            d.gz_dps ?? "",
            d.accel_magnitude_g ?? "",
            d.arrival_delta_ms ?? "",
            d.left_accel_magnitude_g ?? "",
            d.right_accel_magnitude_g ?? "",
            d.mean_accel_magnitude_g ?? "",
            d.accel_magnitude_difference_g ?? "",
            d.left_gyro_magnitude_dps ?? "",
            d.right_gyro_magnitude_dps ?? "",
            d.mean_gyro_magnitude_dps ?? "",
            d.gyro_magnitude_difference_dps ?? "",
            d.accel_symmetry_ratio ?? "",
            d.gyro_symmetry_ratio ?? "",
          ];
          res.write(row.join(",") + "\n");
        });
      }

      return res.end();
    }

    // Default JSON
    res.setHeader("Content-Type", "application/json");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="swimmer_${swimmerId}_export_${timestampStr}.json"`
    );
    res.json({
      success: true,
      swimmerId,
      exportedAt: new Date().toISOString(),
      count: records.length,
      data: records,
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// 6. GET /api/swimmers/:id/prediction - Live ML stroke prediction and inference status
const getSwimmerPrediction = (req, res) => {
  try {
    const swimmerId = Number(req.params.id);
    const inferenceService = require("../services/inferenceService");
    const prediction = inferenceService.getPrediction(swimmerId);
    const status = inferenceService.getStatus();

    res.json({
      success: true,
      swimmerId,
      prediction,
      inferenceStatus: status,
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// 7. GET /api/swimmers/:id/kinematics - Live stroke counts, turns, laps, and distance
const getSwimmerKinematics = (req, res) => {
  try {
    const swimmerId = Number(req.params.id);
    const kinematicsService = require("../services/kinematicsService");
    const kinematics = kinematicsService.getKinematics(swimmerId);

    if (!kinematics) {
      return res.status(404).json({ success: false, error: `Swimmer ${req.params.id} not found` });
    }

    res.json({
      success: true,
      swimmerId,
      kinematics,
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// 8. POST /api/swimmers/:id/kinematics/reset - Reset counters
const resetSwimmerKinematics = (req, res) => {
  try {
    const swimmerId = Number(req.params.id);
    const kinematicsService = require("../services/kinematicsService");
    kinematicsService.reset(swimmerId);

    res.json({
      success: true,
      message: `Kinematics state reset for Swimmer ${swimmerId}`,
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

module.exports = {
  getSwimmers,
  getLatestTelemetry,
  getTelemetryHistory,
  getQuality,
  exportTelemetry,
  getSwimmerPrediction,
  getSwimmerKinematics,
  resetSwimmerKinematics,
};
