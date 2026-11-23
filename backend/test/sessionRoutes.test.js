const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { app } = require("../src/server");
const sessionService = require("../src/services/sessionService");

test("Session REST Routes Tests", async (t) => {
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

  await t.test("GET /api/sessions/active returns list of active sessions", async () => {
    sessionService.activeSessions.clear();
    sessionService.activeSessions.set(2, {
      sessionId: "test-sess-2",
      swimmerId: 2,
      athleteName: "Alex",
      status: "active",
      startedAt: new Date().toISOString(),
    });

    const res = await fetch(`${baseUrl}/api/sessions/active`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.success, true);
    assert.equal(data.count, 1);
    assert.equal(data.sessions[0].swimmerId, 2);

    sessionService.activeSessions.clear();
  });

  await t.test("POST /api/sessions/start validates swimmerId requirement", async () => {
    const res = await fetch(`${baseUrl}/api/sessions/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ athleteName: "Nobody" }),
    });

    assert.equal(res.status, 400);
    const data = await res.json();
    assert.equal(data.success, false);
    assert.ok(data.error.includes("swimmerId"));
  });
});
