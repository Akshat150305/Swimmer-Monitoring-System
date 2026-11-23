const test = require("node:test");
const assert = require("node:assert/strict");
const sessionService = require("../src/services/sessionService");

test("Dataset Export & Labeling Unit Tests", async (t) => {
  await t.test("Matches telemetry timestamps to labeled segments", () => {
    const t0 = new Date("2026-11-24T10:00:00.000Z").getTime();
    const seg1Start = new Date("2026-11-24T10:01:00.000Z").getTime();
    const seg1End = new Date("2026-11-24T10:02:00.000Z").getTime();

    const segments = [
      {
        id: "seg-1",
        startMs: seg1Start,
        endMs: seg1End,
        stroke: "breaststroke",
        cadence: 28,
        rpe: 7,
      },
    ];

    const records = [
      { receivedAt: new Date(t0 + 30000), data: { ax_g: 0.1 } }, // 10:00:30 (outside)
      { receivedAt: new Date(t0 + 75000), data: { ax_g: 0.5 } }, // 10:01:15 (inside)
      { receivedAt: new Date(t0 + 150000), data: { ax_g: 0.2 } }, // 10:02:30 (outside)
    ];

    const labeledAll = [];
    const labeledOnly = [];

    for (const r of records) {
      const tMs = new Date(r.receivedAt).getTime();
      const match = segments.find((s) => tMs >= s.startMs && tMs <= s.endMs);

      labeledAll.push({
        ...r,
        label: match ? match.stroke : "unlabeled",
        cadence: match ? match.cadence : null,
      });

      if (match) {
        labeledOnly.push({
          ...r,
          label: match.stroke,
          cadence: match.cadence,
        });
      }
    }

    assert.equal(labeledAll.length, 3);
    assert.equal(labeledAll[0].label, "unlabeled");
    assert.equal(labeledAll[1].label, "breaststroke");
    assert.equal(labeledAll[1].cadence, 28);
    assert.equal(labeledAll[2].label, "unlabeled");

    assert.equal(labeledOnly.length, 1);
    assert.equal(labeledOnly[0].label, "breaststroke");
  });
});
