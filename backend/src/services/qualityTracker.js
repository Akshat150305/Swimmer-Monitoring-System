/**
 * Quality Tracking Service
 * Tracks telemetry ingestion health: packet rates, sequence gaps, duplicates,
 * out-of-order deliveries, sequence resets, arrival skew, and computed quality scores.
 */

class QualityTracker {
  constructor() {
    this.streams = {
      1: {
        totalPackets: 0,
        recentTimestamps: [], // for rolling Hz calculation
        packetRateHz: 0,
        lastPacketAt: null,
        qualityScore: 100,
      },
      "2_left": {
        totalPackets: 0,
        recentTimestamps: [],
        packetRateHz: 0,
        lastSeq: null,
        gaps: 0,
        duplicates: 0,
        outOfOrder: 0,
        resets: 0,
        lastTimestampMs: null,
        lastPacketAt: null,
        qualityScore: 100,
      },
      "2_right": {
        totalPackets: 0,
        recentTimestamps: [],
        packetRateHz: 0,
        lastSeq: null,
        gaps: 0,
        duplicates: 0,
        outOfOrder: 0,
        resets: 0,
        lastTimestampMs: null,
        lastPacketAt: null,
        qualityScore: 100,
      },
      "2_processed": {
        totalPackets: 0,
        recentTimestamps: [],
        packetRateHz: 0,
        recentArrivalDeltas: [],
        avgArrivalDeltaMs: 0,
        maxArrivalDeltaMs: 0,
        lastPacketAt: null,
      },
    };

    // In-memory circular buffer of recent telemetry packets (for instant chart hydration even without MongoDB)
    this.recentTelemetry = {
      1: [],
      2: [],
    };

    // Periodic rate updater every 1000ms
    this.timer = setInterval(() => {
      this.updateRates();
    }, 1000);
    if (this.timer.unref) {
      this.timer.unref();
    }
  }

  recordPacket({ swimmerId, dataType, topic, receivedAt, data }) {
    const now = receivedAt ? new Date(receivedAt).getTime() : Date.now();
    const isoTime = new Date(now).toISOString();

    // Store in recent circular buffer for frontend hydration
    const sKey = Number(swimmerId) === 1 ? 1 : 2;
    if (this.recentTelemetry[sKey]) {
      this.recentTelemetry[sKey].push({
        swimmerId: sKey,
        dataType,
        topic,
        receivedAt: isoTime,
        data,
      });
      if (this.recentTelemetry[sKey].length > 300) {
        this.recentTelemetry[sKey].shift();
      }
    }

    if (swimmerId === 1 || topic === "swimmer/1/data") {
      const s = this.streams[1];
      s.totalPackets++;
      s.recentTimestamps.push(now);
      s.lastPacketAt = new Date(now).toISOString();
      s.qualityScore = 100;
      return;
    }

    if (topic === "swimmer/2/left/imu" || dataType === "left_imu") {
      this._recordIMUPacket(this.streams["2_left"], data, now);
    } else if (topic === "swimmer/2/right/imu" || dataType === "right_imu") {
      this._recordIMUPacket(this.streams["2_right"], data, now);
    } else if (topic === "swimmer/2/processed" || dataType === "bilateral_processed") {
      const p = this.streams["2_processed"];
      p.totalPackets++;
      p.recentTimestamps.push(now);
      p.lastPacketAt = new Date(now).toISOString();
      if (typeof data.arrival_delta_ms === "number") {
        p.recentArrivalDeltas.push(data.arrival_delta_ms);
        if (p.recentArrivalDeltas.length > 50) p.recentArrivalDeltas.shift();
        const sum = p.recentArrivalDeltas.reduce((a, b) => a + b, 0);
        p.avgArrivalDeltaMs = Number((sum / p.recentArrivalDeltas.length).toFixed(2));
        p.maxArrivalDeltaMs = Number(Math.max(...p.recentArrivalDeltas).toFixed(2));
      }
    }
  }

  _recordIMUPacket(stream, data, now) {
    stream.totalPackets++;
    stream.recentTimestamps.push(now);
    stream.lastPacketAt = new Date(now).toISOString();

    const seq = data.seq;
    if (typeof seq === "number") {
      if (stream.lastSeq !== null) {
        if (seq === stream.lastSeq) {
          stream.duplicates++;
        } else if (seq === stream.lastSeq + 1) {
          // Expected sequential packet
        } else if (seq > stream.lastSeq + 1) {
          // Gap detected
          const gapSize = seq - stream.lastSeq - 1;
          stream.gaps += gapSize;
        } else {
          // seq < stream.lastSeq: Could be out-of-order or device reboot
          if (seq <= 5 || (stream.lastSeq - seq) > 100) {
            stream.resets++;
          } else {
            stream.outOfOrder++;
          }
        }
      }
      stream.lastSeq = seq;
    }

    if (typeof data.timestamp_ms === "number") {
      stream.lastTimestampMs = data.timestamp_ms;
    }

    // Compute quality score (0 - 100)
    const totalExpected = stream.totalPackets + stream.gaps;
    if (totalExpected > 0) {
      const deliveryRatio = stream.totalPackets / totalExpected;
      const penalty = (stream.duplicates + stream.outOfOrder) / totalExpected;
      stream.qualityScore = Math.max(0, Math.min(100, Math.round((deliveryRatio - penalty) * 100)));
    }
  }

  updateRates() {
    const now = Date.now();
    const cutoff = now - 3000; // 3 second rolling window

    for (const key of Object.keys(this.streams)) {
      const s = this.streams[key];
      s.recentTimestamps = s.recentTimestamps.filter(t => t >= cutoff);
      const windowSec = 3;
      s.packetRateHz = Number((s.recentTimestamps.length / windowSec).toFixed(1));

      // Degrade quality score if stream went silent (>3s)
      if (s.lastPacketAt && now - new Date(s.lastPacketAt).getTime() > 3000) {
        s.packetRateHz = 0;
        if (s.qualityScore > 0) {
          s.qualityScore = Math.max(0, s.qualityScore - 15);
        }
      }
    }
  }

  getQuality(swimmerId = null) {
    return this.getQualityMetrics(swimmerId);
  }

  getQualityMetrics(swimmerId = null) {
    this.updateRates();

    const swimmer1 = {
      swimmerId: 1,
      packetRateHz: this.streams[1].packetRateHz,
      totalPackets: this.streams[1].totalPackets,
      lastPacketAt: this.streams[1].lastPacketAt,
      qualityScore: this.streams[1].qualityScore,
      isLive: this.streams[1].packetRateHz > 0,
    };

    const left = this.streams["2_left"];
    const right = this.streams["2_right"];
    const proc = this.streams["2_processed"];

    const combinedScore = Math.round(
      (left.qualityScore * 0.45) + (right.qualityScore * 0.45) + (proc.packetRateHz > 0 ? 10 : 0)
    );

    const swimmer2 = {
      swimmerId: 2,
      qualityScore: Math.min(100, Math.max(0, combinedScore)),
      isLive: left.packetRateHz > 0 || right.packetRateHz > 0,
      left: {
        packetRateHz: left.packetRateHz,
        totalPackets: left.totalPackets,
        lastSeq: left.lastSeq,
        gaps: left.gaps,
        duplicates: left.duplicates,
        outOfOrder: left.outOfOrder,
        resets: left.resets,
        qualityScore: left.qualityScore,
        lastPacketAt: left.lastPacketAt,
      },
      right: {
        packetRateHz: right.packetRateHz,
        totalPackets: right.totalPackets,
        lastSeq: right.lastSeq,
        gaps: right.gaps,
        duplicates: right.duplicates,
        outOfOrder: right.outOfOrder,
        resets: right.resets,
        qualityScore: right.qualityScore,
        lastPacketAt: right.lastPacketAt,
      },
      bilateralSync: {
        packetRateHz: proc.packetRateHz,
        totalPairs: proc.totalPackets,
        avgArrivalDeltaMs: proc.avgArrivalDeltaMs,
        maxArrivalDeltaMs: proc.maxArrivalDeltaMs,
        lastPacketAt: proc.lastPacketAt,
      },
    };

    if (Number(swimmerId) === 1) return swimmer1;
    if (Number(swimmerId) === 2) return swimmer2;

    return {
      swimmer1,
      swimmer2,
      timestamp: new Date().toISOString(),
    };
  }

  getRecentTelemetry(swimmerId, limit = 120) {
    const sKey = Number(swimmerId) === 1 ? 1 : 2;
    const history = this.recentTelemetry[sKey] || [];
    return history.slice(-limit);
  }

  reset() {
    for (const key of Object.keys(this.streams)) {
      const s = this.streams[key];
      s.totalPackets = 0;
      s.recentTimestamps = [];
      s.packetRateHz = 0;
      s.lastPacketAt = null;
      s.qualityScore = 100;
      if (s.lastSeq !== undefined) s.lastSeq = null;
      if (s.gaps !== undefined) s.gaps = 0;
      if (s.duplicates !== undefined) s.duplicates = 0;
      if (s.outOfOrder !== undefined) s.outOfOrder = 0;
      if (s.resets !== undefined) s.resets = 0;
      if (s.recentArrivalDeltas !== undefined) s.recentArrivalDeltas = [];
      if (s.avgArrivalDeltaMs !== undefined) s.avgArrivalDeltaMs = 0;
      if (s.maxArrivalDeltaMs !== undefined) s.maxArrivalDeltaMs = 0;
    }
  }

  shutdown() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}

// Singleton
const qualityTracker = new QualityTracker();
module.exports = qualityTracker;
