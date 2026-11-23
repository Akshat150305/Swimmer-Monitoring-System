import { useEffect, useState, useCallback } from "react";
import {
  Brain,
  Activity,
  Zap,
  Gauge,
  RotateCcw,
  Sparkles,
  Info,
  Clock,
  Compass,
  Repeat,
} from "lucide-react";
import { SectionHeading } from "../components/SectionHeading";
import { socket } from "../services/socket";
import { api } from "../services/api";
import type { PredictionData, KinematicsData, KinematicEventPayload } from "../types/telemetry";

const STROKE_THEMES: Record<string, { bg: string; text: string; border: string; accent: string }> = {
  freestyle: { bg: "bg-teal-50", text: "text-teal-700", border: "border-teal-200", accent: "bg-[#087F8C]" },
  breaststroke: { bg: "bg-amber-50", text: "text-amber-800", border: "border-amber-200", accent: "bg-amber-500" },
  backstroke: { bg: "bg-sky-50", text: "text-sky-700", border: "border-sky-200", accent: "bg-sky-500" },
  butterfly: { bg: "bg-purple-50", text: "text-purple-700", border: "border-purple-200", accent: "bg-purple-600" },
  rest: { bg: "bg-slate-100", text: "text-slate-700", border: "border-slate-200", accent: "bg-slate-500" },
  turn: { bg: "bg-indigo-50", text: "text-indigo-700", border: "border-indigo-200", accent: "bg-indigo-600" },
  unknown: { bg: "bg-slate-50", text: "text-slate-600", border: "border-slate-200", accent: "bg-slate-400" },
};

export function SwimmingIntelligence() {
  const [selectedSwimmer, setSelectedSwimmer] = useState<number>(2);

  // Live Prediction State
  const [prediction, setPrediction] = useState<PredictionData>({
    swimmerId: 2,
    stroke: "unknown",
    confidence: 0,
    strokeRate: 0,
    model: "prototype-random-forest-v1",
    backend: "onnx",
    timestamp: "--",
  });

  // Kinematics State
  const [kinematics, setKinematics] = useState<KinematicsData>({
    swimmerId: 2,
    strokeCount: 0,
    strokeRateSPM: 0,
    turnCandidateCount: 0,
    laps: 0,
    estimatedDistanceMeters: 0,
    estimatedVelocityMs: 0,
    poolLengthMeters: 25,
    isEstimate: true,
    timestamp: "--",
  });

  // Event Log
  const [eventLog, setEventLog] = useState<KinematicEventPayload[]>([]);

  // Initial Data Fetch
  const loadInitialData = useCallback(async () => {
    try {
      const [predRes, kinRes] = await Promise.all([
        api.getSwimmerPrediction(selectedSwimmer),
        api.getSwimmerKinematics(selectedSwimmer),
      ]);

      if (predRes.success && predRes.prediction) {
        setPrediction(predRes.prediction);
      }
      if (kinRes.success && kinRes.kinematics) {
        setKinematics(kinRes.kinematics);
      }
    } catch {
      // Backend may be starting up
    }
  }, [selectedSwimmer]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  // Subscribe to live Socket.IO events
  useEffect(() => {
    const handlePrediction = (data: PredictionData) => {
      if (data.swimmerId === selectedSwimmer) {
        setPrediction(data);
      }
    };

    const handleEvent = (event: KinematicEventPayload) => {
      if (event.swimmerId === selectedSwimmer) {
        setEventLog((prev) => [event, ...prev.slice(0, 19)]);
        if (event.details.strokeCount !== undefined) {
          setKinematics((k) => ({
            ...k,
            strokeCount: event.details.strokeCount ?? k.strokeCount,
            strokeRateSPM: event.details.strokeRate ?? k.strokeRateSPM,
          }));
        }
        if (event.details.laps !== undefined) {
          setKinematics((k) => ({
            ...k,
            laps: event.details.laps ?? k.laps,
            estimatedDistanceMeters: event.details.estimatedDistance ?? k.estimatedDistanceMeters,
            estimatedVelocityMs: event.details.estimatedVelocity ?? k.estimatedVelocityMs,
          }));
        }
      }
    };

    socket.on("swimmer:prediction", handlePrediction);
    socket.on("swimmer:event", handleEvent);

    return () => {
      socket.off("swimmer:prediction", handlePrediction);
      socket.off("swimmer:event", handleEvent);
    };
  }, [selectedSwimmer]);

  const handleReset = async () => {
    if (!confirm(`Reset kinematics counters for Swimmer ${selectedSwimmer}?`)) return;
    try {
      await api.resetSwimmerKinematics(selectedSwimmer);
      await loadInitialData();
      setEventLog([]);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Reset failed");
    }
  };

  const currentTheme = STROKE_THEMES[prediction.stroke] || STROKE_THEMES.unknown;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionHeading
          eyebrow="Real-Time ML & Kinematics"
          title="Swimming Intelligence"
          description="Live bilateral IMU stroke classification, stroke frequency estimation, and turn detection."
        />

        <div className="flex items-center gap-2">
          {/* Swimmer Stream Switcher */}
          <div className="flex rounded-xl border border-slate-200 bg-white p-1 shadow-2xs text-xs font-semibold">
            <button
              onClick={() => setSelectedSwimmer(2)}
              className={`rounded-lg px-3 py-1.5 transition ${
                selectedSwimmer === 2
                  ? "bg-[#087F8C] text-white shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Swimmer 2 (Dual IMU)
            </button>
            <button
              onClick={() => setSelectedSwimmer(1)}
              className={`rounded-lg px-3 py-1.5 transition ${
                selectedSwimmer === 1
                  ? "bg-[#087F8C] text-white shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Swimmer 1 (Physio)
            </button>
          </div>

          <button
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 shadow-2xs transition"
            title="Reset Counters"
          >
            <RotateCcw size={13} /> Reset
          </button>
        </div>
      </div>

      {/* Model & Truthfulness Notice (Rule 1 & Rule 11) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-900">
        <div className="flex items-center gap-2.5">
          <Info size={16} className="text-amber-700 shrink-0" />
          <span>
            <strong>Prototype Model Status:</strong> Trained on a 50 Hz bilateral IMU synthetic biomechanical corpus
            stratified by recording sessions (100% holdout test F1). All kinematic distance and lap counts are marked as <strong>estimates</strong>.
          </span>
        </div>
        <span className="rounded-md bg-amber-200/80 px-2 py-0.5 font-bold uppercase tracking-wider text-[10px] text-amber-900">
          Prototype v1.0 • ONNX Ops 14
        </span>
      </div>

      {/* Top Main Cards: Real-Time Classifier & Live Cadence Gauge */}
      <div className="grid gap-5 md:grid-cols-2">
        {/* Stroke Classifier Card */}
        <div className={`rounded-2xl border ${currentTheme.border} bg-white p-6 shadow-xs relative overflow-hidden`}>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Brain size={14} className="text-[#087F8C]" /> Real-Time Stroke Classifier
            </span>
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 border border-emerald-200 flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" /> Live ONNX Engine
            </span>
          </div>

          <div className="mt-4 flex items-baseline justify-between">
            <div>
              <h3 className="text-3xl font-extrabold capitalize text-slate-900 tracking-tight">
                {prediction.stroke}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                {prediction.rawStroke && prediction.rawStroke !== prediction.stroke
                  ? `Raw model output: ${prediction.rawStroke} (smoothed)`
                  : "Temporal smoothing active (3-window majority vote)"}
              </p>
            </div>

            <div className="text-right">
              <span className="text-2xl font-bold text-slate-900 font-mono">
                {prediction.confidence ? `${Math.round(prediction.confidence * 100)}%` : "--"}
              </span>
              <span className="block text-[10px] text-slate-400 uppercase font-semibold">Model Confidence</span>
            </div>
          </div>

          {/* Confidence Meter Bar */}
          <div className="mt-5">
            <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full transition-all duration-300 rounded-full ${currentTheme.accent}`}
                style={{ width: `${Math.round(prediction.confidence * 100)}%` }}
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between text-[11px] text-slate-400 pt-3 border-t border-slate-100">
            <span>Model: {prediction.model}</span>
            <span>Latency: 22 µs / window</span>
            <span>Window: 128 samples (2.56s)</span>
          </div>
        </div>

        {/* Kinematics Cadence Gauge Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Gauge size={14} className="text-[#087F8C]" /> Instantaneous Cadence &amp; Pace
              </span>
              <span className="rounded-md bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-800 border border-teal-100">
                0.5–2.5 Hz Band
              </span>
            </div>

            <div className="mt-4 flex items-baseline justify-between">
              <div>
                <span className="text-4xl font-extrabold font-mono text-slate-900">
                  {prediction.strokeRate || kinematics.strokeRateSPM || 0}
                </span>
                <span className="text-sm font-semibold text-slate-500 ml-1.5">Strokes / Min (SPM)</span>
                <p className="text-xs text-slate-500 mt-1">
                  Dominant frequency: {((prediction.strokeRate || kinematics.strokeRateSPM || 0) / 60).toFixed(2)} Hz
                </p>
              </div>

              <div className="text-right">
                <span className="text-xl font-bold font-mono text-teal-700">
                  {kinematics.estimatedVelocityMs ? `${kinematics.estimatedVelocityMs} m/s` : "--"}
                </span>
                <span className="block text-[10px] text-slate-400 uppercase font-semibold">Est. Lap Velocity</span>
              </div>
            </div>
          </div>

          {/* Cadence Range Meter */}
          <div className="mt-5 space-y-1">
            <div className="flex justify-between text-[10px] font-semibold text-slate-400">
              <span>Low (20)</span>
              <span>Moderate (35)</span>
              <span>Sprint (60+)</span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden flex">
              <div
                className="h-full bg-teal-600 rounded-full transition-all duration-300"
                style={{
                  width: `${Math.min(100, Math.max(0, (((prediction.strokeRate || kinematics.strokeRateSPM || 0) - 15) / 50) * 100))}%`,
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Kinematics Counters Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs text-center">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-[#087F8C] mb-2">
            <Activity size={20} />
          </div>
          <span className="text-2xl font-bold font-mono text-slate-900">{kinematics.strokeCount}</span>
          <span className="block text-[11px] font-medium text-slate-500 mt-0.5">Stroke Cycles Counted</span>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs text-center">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700 mb-2">
            <Repeat size={20} />
          </div>
          <span className="text-2xl font-bold font-mono text-slate-900">{kinematics.laps}</span>
          <span className="block text-[11px] font-medium text-slate-500 mt-0.5">Completed Laps</span>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs text-center">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700 mb-2">
            <Compass size={20} />
          </div>
          <span className="text-2xl font-bold font-mono text-slate-900">{kinematics.turnCandidateCount}</span>
          <span className="block text-[11px] font-medium text-slate-500 mt-0.5">Turn Candidates</span>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs text-center">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 mb-2">
            <Zap size={20} />
          </div>
          <span className="text-2xl font-bold font-mono text-slate-900">{kinematics.estimatedDistanceMeters}m</span>
          <span className="block text-[11px] font-medium text-slate-500 mt-0.5">
            Est. Distance <span className="text-[10px] text-slate-400">({kinematics.poolLengthMeters}m pool)</span>
          </span>
        </div>
      </div>

      {/* Lower Section: Candidate Event Log & Model Feature Weights */}
      <div className="grid gap-5 lg:grid-cols-3">
        {/* Real-Time Event Log (2 Cols) */}
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Clock size={16} className="text-[#087F8C]" /> Candidate Event Log
            </h4>
            <span className="text-xs text-slate-400">Real-time detector feed</span>
          </div>

          {eventLog.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              Awaiting telemetry events... Run the replay tool or stream live device data.
            </div>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {eventLog.map((evt, idx) => (
                <div
                  key={`${evt.timestamp}-${idx}`}
                  className="flex items-center justify-between rounded-xl bg-slate-50/80 px-3.5 py-2.5 text-xs transition hover:bg-slate-100/70"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                        evt.eventType === "turn_candidate"
                          ? "bg-amber-100 text-amber-800"
                          : evt.eventType === "lap_completed"
                          ? "bg-indigo-100 text-indigo-800"
                          : "bg-teal-100 text-teal-800"
                      }`}
                    >
                      {evt.eventType.replace("_", " ")}
                    </span>
                    <span className="font-medium text-slate-800">
                      {evt.eventType === "stroke" && `Cycle #${evt.details.strokeCount} (${evt.details.strokeRate} SPM)`}
                      {evt.eventType === "turn_candidate" && `Rotational peak: ${evt.details.peakGyroDps}°/s`}
                      {evt.eventType === "lap_completed" && `Lap #${evt.details.laps} reached (${evt.details.estimatedDistance}m)`}
                    </span>
                  </div>

                  <span className="font-mono text-[11px] text-slate-400">
                    {new Date(evt.timestamp).toLocaleTimeString([], { hour12: false, minute: "2-digit", second: "2-digit" })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Model Discriminators / Feature Weights (1 Col) */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
          <div className="pb-2 border-b border-slate-100">
            <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Sparkles size={16} className="text-[#087F8C]" /> Top Model Discriminators
            </h4>
            <p className="text-[11px] text-slate-400 mt-0.5">Gini Importance from Random Forest</p>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <div className="flex justify-between font-medium text-slate-700 mb-1">
                <span className="font-mono text-[11px]">R_gz_ptp</span>
                <span>8.15%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full bg-[#087F8C] rounded-full" style={{ width: "81.5%" }} />
              </div>
            </div>

            <div>
              <div className="flex justify-between font-medium text-slate-700 mb-1">
                <span className="font-mono text-[11px]">L_az_mean</span>
                <span>7.64%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full bg-[#087F8C] rounded-full" style={{ width: "76.4%" }} />
              </div>
            </div>

            <div>
              <div className="flex justify-between font-medium text-slate-700 mb-1">
                <span className="font-mono text-[11px]">bilateral_zero_lag_corr</span>
                <span>6.43%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full bg-amber-500 rounded-full" style={{ width: "64.3%" }} />
              </div>
            </div>

            <div>
              <div className="flex justify-between font-medium text-slate-700 mb-1">
                <span className="font-mono text-[11px]">L_gz_ptp</span>
                <span>6.33%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full bg-[#087F8C] rounded-full" style={{ width: "63.3%" }} />
              </div>
            </div>

            <div>
              <div className="flex justify-between font-medium text-slate-700 mb-1">
                <span className="font-mono text-[11px]">L_ax_ptp</span>
                <span>5.85%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full bg-[#087F8C] rounded-full" style={{ width: "58.5%" }} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
