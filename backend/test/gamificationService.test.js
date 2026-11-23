const test = require("node:test");
const assert = require("node:assert/strict");
const gamificationService = require("../src/services/gamificationService");

test("GamificationService Unit Tests", async (t) => {
  await t.test("Calculates session XP with base, distance, cadence, symmetry, and quality rewards", () => {
    const session = {
      swimmerId: 2,
      durationSeconds: 600,
      metrics: {
        totalDistanceMeters: 550, // 5 * 10 = 50 XP
        avgStrokeRate: 32,        // >= 28 -> +25 XP
        symmetryScore: 94,        // >= 90 -> +35 XP
        qualityScore: 99,         // >= 98 -> +15 XP
      },
    };

    // Base (50) + 50 + 25 + 35 + 15 = 175 XP
    const xp = gamificationService.calculateSessionXP(session);
    assert.equal(xp, 175);
  });

  await t.test("Calculates level progression and rank titles accurately", () => {
    // 0 XP -> Level 1, Pool Rookie, 0 / 100 XP
    const lvl1 = gamificationService.calculateLevelInfo(0);
    assert.equal(lvl1.level, 1);
    assert.equal(lvl1.rankTitle, "Pool Rookie");
    assert.equal(lvl1.currentLevelXP, 0);
    assert.equal(lvl1.nextLevelXP, 100);

    // 150 XP -> Level 2 (sqrt(1.5)+1 = 2). Base L2 = 100, Next = 400. current = 50, next = 300
    const lvl2 = gamificationService.calculateLevelInfo(150);
    assert.equal(lvl2.level, 2);
    assert.equal(lvl2.rankTitle, "Water Enthusiast");
    assert.equal(lvl2.currentLevelXP, 50);
    assert.equal(lvl2.nextLevelXP, 300);

    // 950 XP -> Level 4 (sqrt(9.5)+1 = 4). Base L4 = 900, Next = 1600.
    const lvl4 = gamificationService.calculateLevelInfo(950);
    assert.equal(lvl4.level, 4);
    assert.equal(lvl4.rankTitle, "Stroke Specialist");
    assert.equal(lvl4.currentLevelXP, 50);
    assert.equal(lvl4.nextLevelXP, 700);
  });
});
