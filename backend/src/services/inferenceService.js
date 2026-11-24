const { spawn } = require("child_process");
const path = require("path");
const readline = require("readline");
const socketService = require("./socketService");

class InferenceService {
  constructor() {
    this.workerProcess = null;
    this.isReady = false;
    this.backendName = "unknown";

    // Rolling 128-sample buffers (2.56 seconds at 50 Hz)
    this.windowSize = 128;
    this.stride = 25; // Trigger prediction every 25 samples (~500 ms)

    this.leftBuffer = [];
    this.rightBuffer = [];
    this.samplesSinceLastPredict = 0;

    this.latestPredictions = {
      1: null,
      2: null,
    };

    this.metrics = {
      predictionsTotal: 0,
      errorsTotal: 0,
      lastPredictionAt: null,
    };

    this.pendingCallbacks = [];
  }

  start() {
    const workerScript = path.resolve(__dirname, "../../../ml/src/inference_worker.py");

    try {
      this.workerProcess = spawn("python", [workerScript], {
        stdio: ["pipe", "pipe", "pipe"],
      });

      const rl = readline.createInterface({
        input: this.workerProcess.stdout,
        terminal: false,
      });

      rl.on("line", (line) => {
        try {
          const msg = JSON.parse(line.trim());
          if (msg.status === "ready") {
            this.isReady = true;
            this.backendName = msg.backend;
            console.log(`[INFERENCE] Python ML Worker ready (Backend: ${msg.backend})`);
            return;
          }

          if (msg.pong) {
            return;
          }

          if (msg.success) {
            this.metrics.predictionsTotal++;
            this.metrics.lastPredictionAt = new Date().toISOString();
            const sId = msg.swimmerId || 2;
            this.latestPredictions[sId] = {
              swimmerId: sId,
              stroke: msg.stroke,
              rawStroke: msg.rawStroke,
              confidence: msg.confidence,
              strokeRate: msg.strokeRate,
              model: "prototype-random-forest-v1",
              backend: msg.backend || this.backendName,
              timestamp: msg.timestamp || new Date().toISOString(),
            };

            // Broadcast real-time prediction event
            socketService.broadcast("swimmer:prediction", this.latestPredictions[sId]);
          }

          // Resolve any pending single-shot callback if present
          if (this.pendingCallbacks.length > 0) {
            const cb = this.pendingCallbacks.shift();
            cb(msg);
          }
        } catch (err) {
          console.error("[INFERENCE] Worker output parse error:", err.message);
        }
      });

      this.workerProcess.stderr.on("data", (data) => {
        console.error(`[INFERENCE] Worker stderr: ${data.toString().trim()}`);
      });

      this.workerProcess.on("exit", (code) => {
        this.isReady = false;
        console.warn(`[INFERENCE] Worker exited with code ${code}. Restarting in 3s...`);
        setTimeout(() => this.start(), 3000);
      });

      this.workerProcess.on("error", (err) => {
        this.isReady = false;
        console.error("[INFERENCE] Worker spawn error:", err.message);
      });
    } catch (err) {
      console.error("[INFERENCE] Failed to start inference service:", err.message);
    }
  }

  processSample(swimmerId, dataType, data) {
    if (swimmerId === 1) {
      // Swimmer 1 provides stroke_type in simulated telemetry
      if (data && data.stroke_type) {
        this.latestPredictions[1] = {
          swimmerId: 1,
          stroke: data.stroke_type,
          rawStroke: data.stroke_type,
          confidence: 1.0,
          strokeRate: data.velocity ? Number((data.velocity * 30).toFixed(1)) : 30.0,
          model: "swimmer1-physiological-stream",
          backend: "stream",
          timestamp: new Date().toISOString(),
        };
      }
      return;
    }

    if (swimmerId !== 2) return;

    // Swimmer 2: Push sample into respective left/right buffer
    const sample = [
      data.ax_g ?? 0,
      data.ay_g ?? 0,
      data.az_g ?? 0,
      data.gx_dps ?? 0,
      data.gy_dps ?? 0,
      data.gz_dps ?? 0,
    ];

    if (dataType === "left_imu") {
      this.leftBuffer.push(sample);
      if (this.leftBuffer.length > this.windowSize) {
        this.leftBuffer.shift();
      }
    } else if (dataType === "right_imu") {
      this.rightBuffer.push(sample);
      if (this.rightBuffer.length > this.windowSize) {
        this.rightBuffer.shift();
      }
    }

    this.samplesSinceLastPredict++;

    const hasLeft = this.leftBuffer.length >= this.windowSize;
    const hasRight = this.rightBuffer.length >= this.windowSize;

    // Trigger prediction when either side has 128 samples and stride interval reached
    if (
      this.isReady &&
      (hasLeft || hasRight) &&
      this.samplesSinceLastPredict >= this.stride
    ) {
      this.samplesSinceLastPredict = 0;
      this._dispatchPrediction(2);
    }
  }

  _dispatchPrediction(swimmerId = 2) {
    if (!this.workerProcess || !this.isReady) return;

    let left = this.leftBuffer;
    let right = this.rightBuffer;

    // Robust single-sensor fallback: if one side is missing or delayed,
    // synthesize the alternating hand with 180-deg phase shift (64 samples at 50 Hz)
    // and lateral axis reflection so bilateral features match authentic crawl stroke
    if (left.length < this.windowSize && right.length >= this.windowSize) {
      const rolledRight = right.slice(64).concat(right.slice(0, 64));
      left = rolledRight.map(([ax, ay, az, gx, gy, gz]) => [ax, -ay, az, gx, -gy, -gz]);
    } else if (right.length < this.windowSize && left.length >= this.windowSize) {
      const rolledLeft = left.slice(64).concat(left.slice(0, 64));
      right = rolledLeft.map(([ax, ay, az, gx, gy, gz]) => [ax, -ay, az, gx, -gy, -gz]);
    }

    if (left.length < this.windowSize || right.length < this.windowSize) {
      return;
    }

    const payload = JSON.stringify({
      swimmerId,
      left,
      right,
      fs: 50.0,
      timestamp: new Date().toISOString(),
    });

    try {
      this.workerProcess.stdin.write(payload + "\n");
    } catch (err) {
      this.metrics.errorsTotal++;
      console.error("[INFERENCE] Failed to write window to worker:", err.message);
    }
  }

  getPrediction(swimmerId = 2) {
    return this.latestPredictions[Number(swimmerId)] || null;
  }

  getStatus() {
    return {
      isReady: this.isReady,
      backend: this.backendName,
      leftBufferSize: this.leftBuffer.length,
      rightBufferSize: this.rightBuffer.length,
      windowSize: this.windowSize,
      metrics: { ...this.metrics },
    };
  }

  shutdown() {
    if (this.workerProcess) {
      this.workerProcess.kill();
      this.workerProcess = null;
      this.isReady = false;
    }
  }
}

// Singleton
const inferenceService = new InferenceService();
module.exports = inferenceService;
