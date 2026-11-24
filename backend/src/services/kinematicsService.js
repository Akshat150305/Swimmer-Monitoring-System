/**
 * Swimming Kinematics & Event Detection Engine
 * Server-side algorithm for stroke cycle counting, turn candidate detection,
 * lap progression, and hybrid velocity/distance estimation.
 * 
 * Domain Integrity Note: All estimated metrics are explicitly marked as estimates.
 */

const socketService = require("./socketService");
let sessionService = null;
function getSessionService() {
  if (!sessionService) {
    try {
      sessionService = require("./sessionService");
    } catch {
      // circular dependency fallback
    }
  }
  return sessionService;
}

class KinematicsService {
  constructor() {
    this.swimmerState = {
      1: this._createInitialState(1),
      2: this._createInitialState(2),
    };
  }

  _createInitialState(swimmerId) {
    return {
      swimmerId,
      strokeCount: 0,
      strokeRateSPM: 0,
      armTurnoverSPM: 0,
      turnCandidateCount: 0,
      laps: 0,
      estimatedDistanceMeters: 0,
      estimatedVelocityMs: 0,
      dynamicVelocityMs: 0,
      poolLengthMeters: 25,

      // Internal detection states
      lastStrokeTimeMs: null,
      lastTurnTimeMs: null,
      lastLapStartTimeMs: null,
      lastSampleTimeMs: null,

      // Sliding window peak detectors
      recentAccelMags: [],
      recentGyroMags: [],
      strokeIntervals: [], // for rolling stroke rate

      // Turn state machine: "swimming" -> "turn_rotation" -> "glide" -> "lap_complete"
      turnState: "swimming",
      turnRotationStartMs: null,
    };
  }

  processTelemetry(swimmerId, dataType, data, receivedAt) {
    const sId = Number(swimmerId);
    if (![1, 2].includes(sId)) return;

    const state = this.swimmerState[sId];
    const nowMs = receivedAt ? new Date(receivedAt).getTime() : Date.now();

    // Dynamically sync pool length from active session if present
    const sessionSvc = getSessionService();
    const activeSession = sessionSvc && typeof sessionSvc.getActiveSession === "function"
      ? sessionSvc.getActiveSession(sId)
      : null;
    if (activeSession && activeSession.poolLengthMeters) {
      state.poolLengthMeters = activeSession.poolLengthMeters;
    }

    if (sId === 1) {
      this._processSwimmer1(state, data, nowMs);
    } else {
      this._processSwimmer2(state, dataType, data, nowMs);
    }
  }

  _processSwimmer1(state, data, nowMs) {
    // Swimmer 1 (Physiological / Simulator stream)
    if (typeof data.distance === "number") {
      state.estimatedDistanceMeters = data.distance;
    }
    if (typeof data.lap === "number" && data.lap > state.laps) {
      state.laps = data.lap;
      this._emitEvent(1, "lap_completed", nowMs, {
        laps: state.laps,
        estimatedDistance: state.estimatedDistanceMeters,
      });
    }
    if (typeof data.velocity === "number") {
      state.estimatedVelocityMs = Number(data.velocity.toFixed(2));
    }
    if (typeof data.velocity === "number" && data.velocity > 0) {
      // Stroke rate approximation from velocity
      state.strokeRateSPM = Number((data.velocity * 28.0).toFixed(1));
    }
  }

  _processSwimmer2(state, dataType, data, nowMs) {
    // Swimmer 2: Process real IMU streams
    let accelMag = 0;
    let gyroMag = 0;

    if (dataType === "left_imu" || dataType === "right_imu") {
      accelMag = data.accel_magnitude_g || Math.sqrt((data.ax_g || 0) ** 2 + (data.ay_g || 0) ** 2 + (data.az_g || 0) ** 2);
      gyroMag = Math.sqrt((data.gx_dps || 0) ** 2 + (data.gy_dps || 0) ** 2 + (data.gz_dps || 0) ** 2);
    } else if (dataType === "bilateral_processed") {
      accelMag = data.mean_accel_magnitude_g || 1.0;
      gyroMag = data.mean_gyro_magnitude_dps || 50.0;
    } else {
      return;
    }

    // Maintain recent history (25 samples = 500 ms)
    state.recentAccelMags.push({ t: nowMs, val: accelMag });
    state.recentGyroMags.push({ t: nowMs, val: gyroMag });
    if (state.recentAccelMags.length > 25) state.recentAccelMags.shift();
    if (state.recentGyroMags.length > 25) state.recentGyroMags.shift();

    // 1. Stroke Cycle Detection
    // Peak detection on arm acceleration magnitude: minimum refractory period 550 ms
    const STROKE_REFRACTORY_MS = 550;
    const PEAK_ACCEL_THRESHOLD = 1.30; // g

    if (accelMag > PEAK_ACCEL_THRESHOLD) {
      if (!state.lastStrokeTimeMs || (nowMs - state.lastStrokeTimeMs) >= STROKE_REFRACTORY_MS) {
        const deltaMs = state.lastStrokeTimeMs ? nowMs - state.lastStrokeTimeMs : 1500;
        state.lastStrokeTimeMs = nowMs;
        state.strokeCount++;

        // Calculate instantaneous stroke rate
        if (deltaMs >= 400 && deltaMs <= 3000) {
          const instTurnover = (60000.0 / deltaMs);
          state.strokeIntervals.push(instTurnover);
          if (state.strokeIntervals.length > 5) state.strokeIntervals.shift();
          const avgTurnover = state.strokeIntervals.reduce((a, b) => a + b, 0) / state.strokeIntervals.length;
          // Bilateral arm turnover: total arm entries per minute across both arms (e.g. 60-100)
          state.armTurnoverSPM = Number(avgTurnover.toFixed(1));
          // Swimming cycle cadence: standard coaching definition (1 full cycle = 2 arm pulls, e.g. 30-50)
          state.strokeRateSPM = Number((avgTurnover / 2.0).toFixed(1));
        }

        // Emit stroke event
        this._emitEvent(2, "stroke", nowMs, {
          strokeCount: state.strokeCount,
          strokeRate: state.strokeRateSPM,
          armTurnover: state.armTurnoverSPM,
          peakAccel: Number(accelMag.toFixed(2)),
          dynamicVelocity: state.dynamicVelocityMs,
        });
      }
    }

    // 2. Turn Candidate Detection
    // Turn criteria: Large rotational surge (|gyroMag| > 250 dps), followed by pushoff
    // Lockout period: Minimum 8000 ms between turns (fastest lap in 25m pool is > 9s)
    const TURN_LOCKOUT_MS = 9000;
    const TURN_GYRO_THRESHOLD = 260.0; // dps

    if (gyroMag > TURN_GYRO_THRESHOLD) {
      if (!state.lastTurnTimeMs || (nowMs - state.lastTurnTimeMs) >= TURN_LOCKOUT_MS) {
        state.lastTurnTimeMs = nowMs;
        state.turnCandidateCount++;
        state.laps++;

        // Update estimated distance
        state.estimatedDistanceMeters = state.laps * state.poolLengthMeters;

        // Calculate lap velocity
        if (state.lastLapStartTimeMs) {
          const lapDurationSec = (nowMs - state.lastLapStartTimeMs) / 1000.0;
          if (lapDurationSec >= 8.0) {
            state.estimatedVelocityMs = Number((state.poolLengthMeters / lapDurationSec).toFixed(2));
          }
        }
        state.lastLapStartTimeMs = nowMs;

        // Emit turn and lap events
        this._emitEvent(2, "turn_candidate", nowMs, {
          turnCandidateCount: state.turnCandidateCount,
          peakGyroDps: Number(gyroMag.toFixed(1)),
        });

        this._emitEvent(2, "lap_completed", nowMs, {
          laps: state.laps,
          estimatedDistance: state.estimatedDistanceMeters,
          estimatedVelocity: state.estimatedVelocityMs,
        });
      }
    }

    // 3. Dynamic Intra-Stroke Velocity Estimation
    // In real swimming, velocity fluctuates dynamically within each stroke: surges during pull/push (+ax),
    // and decelerates during glide/recovery due to hydrodynamic drag.
    const baseSpeed = state.strokeRateSPM > 0
      ? (state.strokeRateSPM * 1.35) / 60.0
      : (state.estimatedVelocityMs > 0 ? state.estimatedVelocityMs : 0.85);

    // Intra-cycle surge from acceleration magnitude deviation from 1g static baseline
    const surge = Math.max(-0.35, Math.min(0.75, (accelMag - 1.0) * 0.42));
    state.dynamicVelocityMs = Number(Math.max(0.15, baseSpeed + surge).toFixed(2));
    if (!state.estimatedVelocityMs) {
      state.estimatedVelocityMs = Number(baseSpeed.toFixed(2));
    }

    // Continuous intra-lap distance fraction estimate based on stroke count
    // (Assuming ~1.5 meters distance per stroke cycle)
    const strokesInCurrentLap = state.strokeCount % Math.max(1, Math.round(state.poolLengthMeters / 1.5));
    const intraLapDistance = strokesInCurrentLap * 1.5;
    state.estimatedDistanceMeters = (state.laps * state.poolLengthMeters) + Math.min(state.poolLengthMeters - 1, intraLapDistance);
  }

  _emitEvent(swimmerId, eventType, timestampMs, details) {
    const payload = {
      swimmerId,
      eventType,
      timestamp: new Date(timestampMs).toISOString(),
      details: {
        ...details,
        isEstimate: true,
      },
    };

    socketService.broadcast("swimmer:event", payload);
  }

  getKinematics(swimmerId) {
    const state = this.swimmerState[Number(swimmerId)];
    if (!state) return null;

    return {
      swimmerId: state.swimmerId,
      strokeCount: state.strokeCount,
      strokeRateSPM: state.strokeRateSPM,
      armTurnoverSPM: state.armTurnoverSPM,
      turnCandidateCount: state.turnCandidateCount,
      laps: state.laps,
      estimatedDistanceMeters: Math.round(state.estimatedDistanceMeters),
      estimatedVelocityMs: state.estimatedVelocityMs,
      dynamicVelocityMs: state.dynamicVelocityMs,
      poolLengthMeters: state.poolLengthMeters,
      isEstimate: true,
      timestamp: new Date().toISOString(),
    };
  }

  reset(swimmerId = null) {
    if (swimmerId) {
      this.swimmerState[Number(swimmerId)] = this._createInitialState(Number(swimmerId));
    } else {
      this.swimmerState[1] = this._createInitialState(1);
      this.swimmerState[2] = this._createInitialState(2);
    }
  }
}

// Singleton
const kinematicsService = new KinematicsService();
module.exports = kinematicsService;
