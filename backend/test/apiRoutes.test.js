const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { app } = require("../src/server");

test("REST API Routes Tests", async (t) => {
  let server;
  let baseUrl;

  t.before(async () => {
    await new Promise((resolve) => {
      server = http.createServer(app);
      server.listen(0, "127.0.0.1", () => {
        const port = server.address().port;
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  t.after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  await t.test("GET / returns 200 and version info", async () => {
    const res = await fetch(`${baseUrl}/`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.success, true);
    assert.equal(data.version, "2.0.0");
  });

  await t.test("GET /api/health returns health diagnostics", async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    // Note: status may be 503 if DB is not connected in standalone unit test, but returns structured JSON
    const data = await res.json();
    assert.ok(data.server);
    assert.ok(data.database);
    assert.ok(data.mqtt);
    assert.ok(data.ingestion);
    assert.ok(data.ingestion.validation);
    assert.ok(data.ingestion.batcher);
  });

  await t.test("GET /api/swimmers returns swimmer list with quality metrics", async () => {
    const res = await fetch(`${baseUrl}/api/swimmers`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.success, true);
    assert.equal(data.count, 2);
    assert.equal(data.data[0].id, 1);
    assert.equal(data.data[1].id, 2);
    assert.equal(typeof data.data[0].qualityScore, "number");
  });

  await t.test("GET /api/swimmers/2/quality returns detailed stream metrics", async () => {
    const res = await fetch(`${baseUrl}/api/swimmers/2/quality`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.success, true);
    assert.equal(data.swimmerId, 2);
    assert.ok(data.quality.left);
    assert.ok(data.quality.right);
    assert.ok(data.quality.bilateralSync);
  });

  await t.test("GET /api/swimmers/99/quality returns 404 for unknown swimmer", async () => {
    const res = await fetch(`${baseUrl}/api/swimmers/99/quality`);
    assert.equal(res.status, 404);
    const data = await res.json();
    assert.equal(data.success, false);
  });
});
