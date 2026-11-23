const test = require("node:test");
const assert = require("node:assert/strict");
const geminiService = require("../src/services/geminiService");

test("GeminiService Unit Tests", async (t) => {
  await t.test("Generates structured offline biomechanics analysis from session metrics", () => {
    const session = {
      sessionId: "test-sess-ai",
      swimmerId: 2,
      athleteName: "Alex Chen",
      strokeType: "freestyle",
      poolLengthMeters: 25,
      durationSeconds: 300,
      metrics: {
        totalDistanceMeters: 350,
        laps: 14,
        strokeCount: 240,
        avgStrokeRate: 36.2,
        avgVelocity: 1.48,
        avgHeartRate: 152,
        symmetryScore: 94,
        qualityScore: 99,
      },
    };

    const analysis = geminiService.generateOfflineBiomechanicsAnalysis(session);

    assert.ok(analysis.executiveSummary);
    assert.ok(analysis.executiveSummary.includes("350m freestyle"));
    assert.ok(analysis.biomechanicalAssessment.pacingAndCadence);
    assert.ok(analysis.biomechanicalAssessment.strokeEfficiency);
    assert.ok(analysis.biomechanicalAssessment.bilateralSymmetryAnalysis);

    assert.equal(analysis.energySystemFocus, "Lactate Threshold"); // HR 152
    assert.equal(analysis.provider, "offline-sports-analytics-engine");
    assert.ok(analysis.strengths.length >= 2);
    assert.ok(analysis.areasForImprovement.length >= 1);
    assert.ok(analysis.recommendedDrills.length >= 1);
    assert.ok(analysis.recommendedDrills[0].drillName);
  });

  await t.test("Adapts energy system focus and drills for high-intensity breaststroke", () => {
    const session = {
      strokeType: "breaststroke",
      durationSeconds: 60,
      metrics: {
        avgStrokeRate: 26.0,
        avgHeartRate: 178, // High HR => Anaerobic Power
        symmetryScore: 96,
        avgVelocity: 1.35,
        totalDistanceMeters: 50,
      },
    };

    const analysis = geminiService.generateOfflineBiomechanicsAnalysis(session);

    assert.equal(analysis.energySystemFocus, "Anaerobic Power");
    // Breaststroke should suggest breaststroke drills
    const drillNames = analysis.recommendedDrills.map((d) => d.drillName.toLowerCase());
    assert.ok(drillNames.some((d) => d.includes("kick") || d.includes("breast") || d.includes("sweep")));
  });
});
