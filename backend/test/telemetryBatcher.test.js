const test = require("node:test");
const assert = require("node:assert/strict");
const { TelemetryBatcher } = require("../src/services/telemetryBatcher");

test("TelemetryBatcher Tests", async (t) => {
  await t.test("Enqueues documents and updates queue size", () => {
    const batcher = new TelemetryBatcher({ maxQueueSize: 50, flushIntervalMs: 10000 });

    batcher.enqueue({ swimmerId: 1, topic: "test", data: {} });
    batcher.enqueue({ swimmerId: 2, topic: "test", data: {} });

    const metrics = batcher.getMetrics();
    assert.equal(metrics.queued, 2);
    assert.equal(metrics.currentQueueSize, 2);
    assert.equal(metrics.dropped, 0);

    batcher.shutdown();
  });

  await t.test("Protects against memory overflow with backpressure drop", () => {
    const batcher = new TelemetryBatcher({ maxQueueSize: 3, flushIntervalMs: 10000 });

    batcher.enqueue({ id: 1 });
    batcher.enqueue({ id: 2 });
    batcher.enqueue({ id: 3 });
    // This 4th item should cause the 1st to be dropped
    batcher.enqueue({ id: 4 });

    const metrics = batcher.getMetrics();
    assert.equal(metrics.queued, 4);
    assert.equal(metrics.currentQueueSize, 3);
    assert.equal(metrics.dropped, 1);

    batcher.shutdown();
  });
});
