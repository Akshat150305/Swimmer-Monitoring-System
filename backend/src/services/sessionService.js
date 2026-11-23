const crypto = require("crypto");
const Session = require("../models/Session");
const SwimmerData = require("../models/SwimmerData");
const socketService = require("./socketService");
const qualityTracker = require("./qualityTracker");
const gamificationService = require("./gamificationService");

class SessionService {
  constructor() {
    // In-memory cache for fast O(1) tagging of high-rate telemetry
    // Map: swimmerId (Number) -> session object
    this.activeSessions = new Map();
  }

  async init() {
    try {
      const active = await Session.find({ status: "active" }).lean();
      this.activeSessions.clear();
      for (const sess of active) {
        this.activeSessions.set(sess.swimmerId, sess);
      }
      console.log(`[SESSION] Initialized with ${this.activeSessions.size} active sessions`);
    } catch (err) {
      console.error("[SESSION] Failed to initialize active sessions:", err.message);
    }
  }

  getActiveSession(swimmerId) {
    return this.activeSessions.get(Number(swimmerId)) || null;
  }

  getAllActiveSessions() {
    return Array.from(this.activeSessions.values());
  }

  async startSession({
    swimmerId,
    athleteName = "Athlete",
    poolLengthMeters = 25,
    strokeType = "freestyle",
    notes = "",
  }) {
    const sId = Number(swimmerId);
    if (![1, 2].includes(sId)) {
      throw new Error(`Invalid swimmerId: ${swimmerId}`);
    }

    // Auto-stop previous active session for this swimmer if one exists
    const existingActive = this.activeSessions.get(sId);
    if (existingActive) {
      await this.stopSession(existingActive.sessionId);
    }

    const sessionId = crypto.randomUUID();
    const session = new Session({
      sessionId,
      swimmerId: sId,
      athleteName: athleteName || `Swimmer ${sId}`,
      poolLengthMeters: Number(poolLengthMeters) || 25,
      strokeType: strokeType || "freestyle",
      status: "active",
      startedAt: new Date(),
      notes: notes || "",
    });

    await session.save();

    // Cache in memory
    const sessionObj = session.toObject();
    this.activeSessions.set(sId, sessionObj);

    // Broadcast event
    socketService.broadcast("session:started", sessionObj);

    return sessionObj;
  }

  async stopSession(sessionIdentifier) {
    // Find by sessionId or _id
    let session = await Session.findOne({
      $or: [{ sessionId: sessionIdentifier }, { _id: sessionIdentifier.match(/^[0-9a-fA-F]{24}$/) ? sessionIdentifier : null }],
    });

    if (!session) {
      throw new Error(`Session not found: ${sessionIdentifier}`);
    }

    if (session.status !== "active") {
      return session.toObject();
    }

    const endedAt = new Date();
    const durationSeconds = Math.max(1, Math.round((endedAt - session.startedAt) / 1000));

    // Query telemetry for this session
    const telemetry = await SwimmerData.find({
      $or: [
        { sessionId: session.sessionId },
        {
          swimmerId: session.swimmerId,
          receivedAt: { $gte: session.startedAt, $lte: endedAt },
        },
      ],
    }).lean();

    // Compute metrics
    const metrics = this._computeSessionMetrics(session, telemetry, durationSeconds);

    session.status = "completed";
    session.endedAt = endedAt;
    session.durationSeconds = durationSeconds;
    session.metrics = metrics;
    session.totalDistance = metrics.totalDistanceMeters;
    session.totalLaps = metrics.laps;
    session.averageHeartRate = metrics.avgHeartRate;
    session.maxHeartRate = metrics.maxHeartRate;
    session.averageVelocity = metrics.avgVelocity;

    await session.save();

    // Remove from in-memory active cache
    this.activeSessions.delete(session.swimmerId);

    const result = session.toObject();
    socketService.broadcast("session:stopped", result);

    // Asynchronously evaluate gamification and award XP/badges
    try {
      await gamificationService.evaluateSession(session);
    } catch (gamifyErr) {
      console.error("[SESSION] Error evaluating gamification for stopped session:", gamifyErr.message);
    }

    return result;
  }

  _computeSessionMetrics(session, telemetry, durationSeconds) {
    const metrics = {
      totalPackets: telemetry.length,
      totalDistanceMeters: 0,
      laps: 0,
      avgHeartRate: null,
      maxHeartRate: null,
      avgSpO2: null,
      avgVelocity: null,
      strokeCount: 0,
      avgStrokeRate: 0,
      turnCount: 0,
      symmetryScore: null,
      qualityScore: 100,
    };

    if (telemetry.length === 0) {
      return metrics;
    }

    if (session.swimmerId === 1) {
      // Swimmer 1 (Physiological / Performance)
      const hrValues = [];
      const spo2Values = [];
      const velValues = [];
      let maxDist = 0;
      let maxLap = 0;

      telemetry.forEach((t) => {
        const d = t.data || {};
        if (typeof d.hr === "number" && d.hr > 0) hrValues.push(d.hr);
        if (typeof d.spo2 === "number" && d.spo2 > 0) spo2Values.push(d.spo2);
        if (typeof d.velocity === "number" && d.velocity >= 0) velValues.push(d.velocity);
        if (typeof d.distance === "number" && d.distance > maxDist) maxDist = d.distance;
        if (typeof d.lap === "number" && d.lap > maxLap) maxLap = d.lap;
      });

      if (hrValues.length > 0) {
        const sum = hrValues.reduce((a, b) => a + b, 0);
        metrics.avgHeartRate = Math.round(sum / hrValues.length);
        metrics.maxHeartRate = Math.max(...hrValues);
      }

      if (spo2Values.length > 0) {
        const sum = spo2Values.reduce((a, b) => a + b, 0);
        metrics.avgSpO2 = Number((sum / spo2Values.length).toFixed(1));
      }

      if (velValues.length > 0) {
        const sum = velValues.reduce((a, b) => a + b, 0);
        metrics.avgVelocity = Number((sum / velValues.length).toFixed(2));
      }

      metrics.totalDistanceMeters = maxDist;
      metrics.laps = maxLap;
    } else {
      // Swimmer 2 (Bilateral IMU)
      const symmetryValues = [];
      let leftPackets = 0;
      let rightPackets = 0;

      telemetry.forEach((t) => {
        if (t.dataType === "left_imu") leftPackets++;
        if (t.dataType === "right_imu") rightPackets++;
        if (t.dataType === "bilateral_processed" && t.data) {
          if (typeof t.data.accel_symmetry_ratio === "number") {
            symmetryValues.push(t.data.accel_symmetry_ratio);
          }
        }
      });

      if (symmetryValues.length > 0) {
        const sum = symmetryValues.reduce((a, b) => a + b, 0);
        metrics.symmetryScore = Math.round((sum / symmetryValues.length) * 100);
      }

      // Simple heuristic stroke count: each complete cycle in 50Hz data is ~1.5 - 2 sec (~75 - 100 samples)
      const estimatedStrokes = Math.round((leftPackets + rightPackets) / 100);
      metrics.strokeCount = Math.max(0, estimatedStrokes);

      if (durationSeconds > 10) {
        const minutes = durationSeconds / 60;
        metrics.avgStrokeRate = Number((metrics.strokeCount / minutes).toFixed(1));
      }

      // Quality score from quality tracker
      const q = qualityTracker.getQualityMetrics(2);
      metrics.qualityScore = q ? q.qualityScore : 100;
    }

    return metrics;
  }

  async listSessions({ swimmerId, status, limit = 50, skip = 0 }) {
    const filter = {};
    if (swimmerId) filter.swimmerId = Number(swimmerId);
    if (status) filter.status = status;

    const total = await Session.countDocuments(filter);
    const sessions = await Session.find(filter)
      .sort({ startedAt: -1 })
      .skip(Number(skip) || 0)
      .limit(Math.min(parseInt(limit, 10) || 50, 100))
      .lean();

    return { total, sessions };
  }

  async getSessionById(sessionId) {
    const session = await Session.findOne({
      $or: [{ sessionId }, { _id: sessionId.match(/^[0-9a-fA-F]{24}$/) ? sessionId : null }],
    }).lean();
    return session;
  }

  async deleteSession(sessionId) {
    const session = await Session.findOneAndDelete({
      $or: [{ sessionId }, { _id: sessionId.match(/^[0-9a-fA-F]{24}$/) ? sessionId : null }],
    });
    if (session) {
      this.activeSessions.delete(session.swimmerId);
    }
    return session;
  }

  async addSegmentLabel(sessionId, labelData) {
    const session = await Session.findOne({
      $or: [{ sessionId }, { _id: sessionId.match(/^[0-9a-fA-F]{24}$/) ? sessionId : null }],
    });
    if (!session) {
      throw new Error(`Session not found: ${sessionId}`);
    }

    const newLabel = {
      id: crypto.randomUUID(),
      startTime: new Date(labelData.startTime),
      endTime: new Date(labelData.endTime),
      stroke: labelData.stroke,
      cadence: labelData.cadence,
      rpe: labelData.rpe,
      notes: labelData.notes || "",
    };

    session.labeledSegments.push(newLabel);
    await session.save();
    return session.toObject();
  }

  async deleteSegmentLabel(sessionId, labelId) {
    const session = await Session.findOne({
      $or: [{ sessionId }, { _id: sessionId.match(/^[0-9a-fA-F]{24}$/) ? sessionId : null }],
    });
    if (!session) {
      throw new Error(`Session not found: ${sessionId}`);
    }

    session.labeledSegments = session.labeledSegments.filter((seg) => seg.id !== labelId);
    await session.save();
    return session.toObject();
  }

  async exportLabeledDataset(sessionId, { format = "csv", labeledOnly = false } = {}) {
    const session = await Session.findOne({
      $or: [{ sessionId }, { _id: sessionId.match(/^[0-9a-fA-F]{24}$/) ? sessionId : null }],
    }).lean();
    if (!session) {
      throw new Error(`Session not found: ${sessionId}`);
    }

    const query = {
      $or: [
        { sessionId: session.sessionId },
        {
          swimmerId: session.swimmerId,
          receivedAt: {
            $gte: session.startedAt,
            $lte: session.endedAt || new Date(),
          },
        },
      ],
    };

    const records = await SwimmerData.find(query).sort({ receivedAt: 1 }).lean();

    const segments = (session.labeledSegments || []).map((s) => ({
      id: s.id,
      startMs: new Date(s.startTime).getTime(),
      endMs: new Date(s.endTime).getTime(),
      stroke: s.stroke,
      cadence: s.cadence,
      rpe: s.rpe,
    }));

    const labeledRecords = [];
    for (const r of records) {
      const tMs = new Date(r.receivedAt).getTime();
      const matchingSeg = segments.find((s) => tMs >= s.startMs && tMs <= s.endMs);

      if (labeledOnly && !matchingSeg) {
        continue;
      }

      labeledRecords.push({
        receivedAt: r.receivedAt,
        swimmerId: r.swimmerId,
        dataType: r.dataType,
        label: matchingSeg ? matchingSeg.stroke : "unlabeled",
        cadence: matchingSeg ? matchingSeg.cadence : null,
        rpe: matchingSeg ? matchingSeg.rpe : null,
        segmentId: matchingSeg ? matchingSeg.id : null,
        data: r.data,
      });
    }

    return { session, records: labeledRecords };
  }
}

// Singleton
const sessionService = new SessionService();
module.exports = sessionService;
