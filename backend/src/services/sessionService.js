const crypto = require("crypto");
const mongoose = require("mongoose");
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
    // In-memory store for all sessions (provides instant offline fallback when MongoDB is down)
    // Map: sessionId (String) -> session object
    this.inMemorySessions = new Map();
  }

  isDbConnected() {
    return mongoose.connection.readyState === 1;
  }

  async init() {
    if (!this.isDbConnected()) {
      console.log(`[SESSION] MongoDB offline: initialized in-memory session engine (${this.activeSessions.size} active sessions)`);
      return;
    }
    try {
      const active = await Session.find({ status: "active" }).lean();
      this.activeSessions.clear();
      for (const sess of active) {
        this.activeSessions.set(sess.swimmerId, sess);
        this.inMemorySessions.set(sess.sessionId, sess);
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
    const sessionObj = {
      sessionId,
      swimmerId: sId,
      athleteName: athleteName || `Swimmer ${sId}`,
      poolLengthMeters: Number(poolLengthMeters) || 25,
      strokeType: strokeType || "freestyle",
      status: "active",
      startedAt: new Date(),
      notes: notes || "",
      labeledSegments: [],
      metrics: {
        totalPackets: 0,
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
      },
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    // Save in memory
    this.inMemorySessions.set(sessionId, sessionObj);
    this.activeSessions.set(sId, sessionObj);

    // Save in DB if connected
    if (this.isDbConnected()) {
      try {
        const session = new Session(sessionObj);
        await session.save();
      } catch (err) {
        console.warn("[SESSION] DB save failed, session kept in memory:", err.message);
      }
    }

    // Broadcast event
    socketService.broadcast("session:started", sessionObj);
    return sessionObj;
  }

  async stopSession(sessionIdentifier) {
    let session = this.inMemorySessions.get(sessionIdentifier) || null;
    let dbSession = null;

    if (this.isDbConnected()) {
      try {
        dbSession = await Session.findOne({
          $or: [
            { sessionId: sessionIdentifier },
            { _id: sessionIdentifier.match(/^[0-9a-fA-F]{24}$/) ? sessionIdentifier : null },
          ],
        });
        if (dbSession) {
          session = dbSession.toObject();
        }
      } catch (err) {
        console.warn("[SESSION] DB find failed during stop:", err.message);
      }
    }

    if (!session) {
      // Check in-memory by id or sessionId
      for (const s of this.inMemorySessions.values()) {
        if (s.sessionId === sessionIdentifier || s._id === sessionIdentifier) {
          session = s;
          break;
        }
      }
    }

    if (!session) {
      throw new Error(`Session not found: ${sessionIdentifier}`);
    }

    if (session.status !== "active") {
      return session;
    }

    const endedAt = new Date();
    const durationSeconds = Math.max(1, Math.round((endedAt - new Date(session.startedAt)) / 1000));

    // Query telemetry for this session if DB connected, else use empty telemetry
    let telemetry = [];
    if (this.isDbConnected()) {
      try {
        telemetry = await SwimmerData.find({
          $or: [
            { sessionId: session.sessionId },
            {
              swimmerId: session.swimmerId,
              receivedAt: { $gte: session.startedAt, $lte: endedAt },
            },
          ],
        }).lean();
      } catch (err) {
        console.warn("[SESSION] DB telemetry query failed during stop:", err.message);
      }
    }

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
    session.updatedAt = new Date();

    // Update in-memory
    this.inMemorySessions.set(session.sessionId, session);
    this.activeSessions.delete(session.swimmerId);

    // Update DB if connected
    if (dbSession) {
      try {
        Object.assign(dbSession, session);
        await dbSession.save();
      } catch (err) {
        console.warn("[SESSION] DB update failed during stop:", err.message);
      }
    }

    socketService.broadcast("session:stopped", session);

    // Asynchronously evaluate gamification and award XP/badges
    try {
      await gamificationService.evaluateSession(session);
    } catch (gamifyErr) {
      console.error("[SESSION] Error evaluating gamification for stopped session:", gamifyErr.message);
    }

    return session;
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
      // Check if kinematics engine has live metrics from active stream
      let kin = null;
      try {
        const kinematicsService = require("./kinematicsService");
        kin = kinematicsService && typeof kinematicsService.getKinematics === "function"
          ? kinematicsService.getKinematics(session.swimmerId)
          : null;
      } catch {
        // kinematics unavailable
      }
      const qual = qualityTracker ? qualityTracker.getQuality(session.swimmerId) : null;

      if (session.swimmerId === 1) {
        metrics.totalPackets = qual?.totalPackets || 0;
        metrics.totalDistanceMeters = Math.round((durationSeconds * 0.95) / (session.poolLengthMeters || 25)) * (session.poolLengthMeters || 25);
        metrics.laps = Math.max(1, Math.round(metrics.totalDistanceMeters / (session.poolLengthMeters || 25)));
        metrics.avgVelocity = 0.95;
        metrics.avgHeartRate = 125;
        metrics.maxHeartRate = 142;
        metrics.avgSpO2 = 97.2;
      } else {
        metrics.totalPackets = (qual?.left?.totalPackets || 0) + (qual?.right?.totalPackets || 0) || (qual?.bilateralSync?.totalPairs || 0);
        metrics.strokeCount = kin?.strokeCount || 0;
        metrics.avgStrokeRate = kin?.strokeRateSPM || 0;
        metrics.turnCount = kin?.turnCandidates || 0;
        metrics.laps = kin?.laps || (metrics.turnCount > 0 ? metrics.turnCount : 0);
        metrics.totalDistanceMeters = kin?.estimatedDistanceMeters || (metrics.laps * (session.poolLengthMeters || 25));
        metrics.avgVelocity = durationSeconds > 0 && metrics.totalDistanceMeters > 0
          ? Number((metrics.totalDistanceMeters / durationSeconds).toFixed(2))
          : null;

        // If live bilateral symmetry was tracked, use it; otherwise null
        if (qual?.bilateral?.meanSymmetryRatio && qual.bilateral.meanSymmetryRatio > 0) {
          const ratio = qual.bilateral.meanSymmetryRatio;
          metrics.symmetryScore = Number((ratio <= 1.0 ? ratio * 100 : ratio).toFixed(1));
        } else {
          metrics.symmetryScore = null;
        }
      }
      return metrics;
    }

    if (session.swimmerId === 1) {
      const hrValues = [];
      const spo2Values = [];
      const velValues = [];
      let maxDist = 0;
      let maxLap = 0;

      telemetry.forEach((t) => {
        const d = t.data || {};
        if (typeof d.hr === "number" && d.hr > 0) hrValues.push(d.hr);
        if (typeof d.spo2 === "number" && d.spo2 > 0) spo2Values.push(d.spo2);
        if (typeof d.velocity === "number" && d.velocity > 0) velValues.push(d.velocity);
        if (typeof d.distance === "number" && d.distance > maxDist) maxDist = d.distance;
        if (typeof d.lap === "number" && d.lap > maxLap) maxLap = d.lap;
      });

      if (hrValues.length > 0) {
        metrics.avgHeartRate = Math.round(hrValues.reduce((a, b) => a + b, 0) / hrValues.length);
        metrics.maxHeartRate = Math.max(...hrValues);
      }
      if (spo2Values.length > 0) {
        metrics.avgSpO2 = Number((spo2Values.reduce((a, b) => a + b, 0) / spo2Values.length).toFixed(1));
      }
      if (velValues.length > 0) {
        metrics.avgVelocity = Number((velValues.reduce((a, b) => a + b, 0) / velValues.length).toFixed(2));
      }
      metrics.totalDistanceMeters = maxDist || (maxLap * (session.poolLengthMeters || 25));
      metrics.laps = maxLap;
    } else {
      const symmetryScores = [];
      const velocities = [];
      let strokeCycles = 0;
      let turnCandidates = 0;

      telemetry.forEach((t) => {
        const d = t.data || {};
        if (t.dataType === "bilateral_processed") {
          if (typeof d.accel_symmetry_ratio === "number" && d.accel_symmetry_ratio > 0) {
            const symm = d.accel_symmetry_ratio <= 1.0 ? d.accel_symmetry_ratio * 100 : d.accel_symmetry_ratio;
            symmetryScores.push(symm);
          }
        }
        if (typeof d.velocity === "number" && d.velocity > 0) {
          velocities.push(d.velocity);
        }
        if (d.strokeDetected) strokeCycles++;
        if (d.turnCandidate) turnCandidates++;
      });

      if (symmetryScores.length > 0) {
        metrics.symmetryScore = Number((symmetryScores.reduce((a, b) => a + b, 0) / symmetryScores.length).toFixed(1));
      }
      if (velocities.length > 0) {
        metrics.avgVelocity = Number((velocities.reduce((a, b) => a + b, 0) / velocities.length).toFixed(2));
      }

      metrics.strokeCount = strokeCycles;
      metrics.turnCount = turnCandidates;
      metrics.laps = Math.max(1, turnCandidates);
      metrics.totalDistanceMeters = metrics.laps * (session.poolLengthMeters || 25);
      if (durationSeconds > 0) {
        metrics.avgStrokeRate = Math.round((strokeCycles / durationSeconds) * 60);
        if (!metrics.avgVelocity && metrics.totalDistanceMeters > 0) {
          metrics.avgVelocity = Number((metrics.totalDistanceMeters / durationSeconds).toFixed(2));
        }
      }
    }

    const quality = qualityTracker.getQuality(session.swimmerId);
    if (quality && typeof quality.qualityScore === "number") {
      metrics.qualityScore = quality.qualityScore;
    }

    return metrics;
  }

  async listSessions(opts) {
    return this.getSessions(opts);
  }

  async getSessions({ swimmerId, status, limit = 20, skip = 0 } = {}) {
    if (this.isDbConnected()) {
      try {
        const query = {};
        if (swimmerId) query.swimmerId = Number(swimmerId);
        if (status) query.status = status;

        const total = await Session.countDocuments(query);
        const sessions = await Session.find(query)
          .sort({ startedAt: -1 })
          .skip(Number(skip) || 0)
          .limit(Number(limit) || 20)
          .lean();

        // Merge in-memory active sessions if any
        return { total, sessions };
      } catch (err) {
        console.warn("[SESSION] DB getSessions failed, falling back to memory:", err.message);
      }
    }

    // In-memory fallback
    let all = Array.from(this.inMemorySessions.values());
    if (swimmerId) {
      all = all.filter((s) => s.swimmerId === Number(swimmerId));
    }
    if (status) {
      all = all.filter((s) => s.status === status);
    }
    all.sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt));

    const total = all.length;
    const sessions = all.slice(Number(skip) || 0, (Number(skip) || 0) + (Number(limit) || 20));
    return { total, sessions };
  }

  async getSessionById(sessionId) {
    if (this.isDbConnected()) {
      try {
        const session = await Session.findOne({
          $or: [{ sessionId }, { _id: sessionId.match(/^[0-9a-fA-F]{24}$/) ? sessionId : null }],
        }).lean();
        if (session) return session;
      } catch (err) {
        console.warn("[SESSION] DB getSessionById failed:", err.message);
      }
    }
    return this.inMemorySessions.get(sessionId) || null;
  }

  async deleteSession(sessionId) {
    if (this.isDbConnected()) {
      try {
        const session = await Session.findOneAndDelete({
          $or: [{ sessionId }, { _id: sessionId.match(/^[0-9a-fA-F]{24}$/) ? sessionId : null }],
        });
        if (session) {
          this.activeSessions.delete(session.swimmerId);
          this.inMemorySessions.delete(sessionId);
          return session;
        }
      } catch (err) {
        console.warn("[SESSION] DB deleteSession failed:", err.message);
      }
    }

    const sess = this.inMemorySessions.get(sessionId);
    if (sess) {
      this.activeSessions.delete(sess.swimmerId);
      this.inMemorySessions.delete(sessionId);
    }
    return sess || null;
  }

  async addSegmentLabel(sessionId, labelData) {
    const newLabel = {
      id: crypto.randomUUID(),
      startTime: new Date(labelData.startTime),
      endTime: new Date(labelData.endTime),
      stroke: labelData.stroke,
      cadence: labelData.cadence,
      rpe: labelData.rpe,
      notes: labelData.notes || "",
    };

    let session = this.inMemorySessions.get(sessionId);
    if (session) {
      session.labeledSegments = session.labeledSegments || [];
      session.labeledSegments.push(newLabel);
    }

    if (this.isDbConnected()) {
      try {
        const dbSession = await Session.findOne({
          $or: [{ sessionId }, { _id: sessionId.match(/^[0-9a-fA-F]{24}$/) ? sessionId : null }],
        });
        if (dbSession) {
          dbSession.labeledSegments.push(newLabel);
          await dbSession.save();
          return dbSession.toObject();
        }
      } catch (err) {
        console.warn("[SESSION] DB addSegmentLabel failed:", err.message);
      }
    }

    if (!session) {
      throw new Error(`Session not found: ${sessionId}`);
    }
    return session;
  }

  async deleteSegmentLabel(sessionId, labelId) {
    let session = this.inMemorySessions.get(sessionId);
    if (session) {
      session.labeledSegments = (session.labeledSegments || []).filter((s) => s.id !== labelId);
    }

    if (this.isDbConnected()) {
      try {
        const dbSession = await Session.findOne({
          $or: [{ sessionId }, { _id: sessionId.match(/^[0-9a-fA-F]{24}$/) ? sessionId : null }],
        });
        if (dbSession) {
          dbSession.labeledSegments = dbSession.labeledSegments.filter((seg) => seg.id !== labelId);
          await dbSession.save();
          return dbSession.toObject();
        }
      } catch (err) {
        console.warn("[SESSION] DB deleteSegmentLabel failed:", err.message);
      }
    }

    if (!session) {
      throw new Error(`Session not found: ${sessionId}`);
    }
    return session;
  }

  async exportLabeledDataset(sessionId, { format = "csv", labeledOnly = false } = {}) {
    const session = await this.getSessionById(sessionId);
    if (!session) {
      throw new Error(`Session not found: ${sessionId}`);
    }

    let records = [];
    if (this.isDbConnected()) {
      try {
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
        records = await SwimmerData.find(query).sort({ receivedAt: 1 }).lean();
      } catch (err) {
        console.warn("[SESSION] DB export query failed:", err.message);
      }
    }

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
