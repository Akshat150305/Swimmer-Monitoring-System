const SwimmerData = require("../models/SwimmerData");

class TelemetryBatcher {
  constructor(options = {}) {
    this.flushIntervalMs = options.flushIntervalMs || 500;
    this.maxBatchSize = options.maxBatchSize || 250;
    this.maxQueueSize = options.maxQueueSize || 5000;

    this.queue = [];
    this.isFlushing = false;
    this.timer = null;

    this.metrics = {
      queued: 0,
      written: 0,
      dropped: 0,
      flushes: 0,
      errors: 0,
      lastFlushAt: null,
    };

    this.start();
  }

  start() {
    if (!this.timer) {
      this.timer = setInterval(() => {
        this.flush();
      }, this.flushIntervalMs);
      if (this.timer.unref) {
        this.timer.unref();
      }
    }
  }

  enqueue(doc) {
    this.metrics.queued++;

    // Backpressure protection: if queue exceeds maxQueueSize, discard oldest
    if (this.queue.length >= this.maxQueueSize) {
      this.queue.shift();
      this.metrics.dropped++;
    }

    this.queue.push(doc);

    // If batch size threshold reached, trigger immediate flush
    if (this.queue.length >= this.maxBatchSize && !this.isFlushing) {
      this.flush();
    }
  }

  async flush() {
    if (this.isFlushing || this.queue.length === 0) {
      return;
    }

    this.isFlushing = true;
    const batch = this.queue.splice(0, this.maxBatchSize);

    try {
      await SwimmerData.insertMany(batch, { ordered: false });
      this.metrics.written += batch.length;
      this.metrics.flushes++;
      this.metrics.lastFlushAt = new Date().toISOString();
    } catch (err) {
      this.metrics.errors++;
      // If partial write error from unordered insertMany, count successful
      if (err.insertedDocs && Array.isArray(err.insertedDocs)) {
        this.metrics.written += err.insertedDocs.length;
      }
      console.error("[BATCHER] Telemetry batch insert error:", err.message);
    } finally {
      this.isFlushing = false;

      // If queue still has items exceeding batch size, continue flushing
      if (this.queue.length >= this.maxBatchSize) {
        setImmediate(() => this.flush());
      }
    }
  }

  getMetrics() {
    return {
      ...this.metrics,
      currentQueueSize: this.queue.length,
    };
  }

  async shutdown() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    await this.flush();
  }
}

// Singleton instance
const telemetryBatcher = new TelemetryBatcher();

telemetryBatcher.TelemetryBatcher = TelemetryBatcher;
module.exports = telemetryBatcher;
