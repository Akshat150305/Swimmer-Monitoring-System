import { useEffect, useState, useCallback } from "react";
import {
  Sparkles,
  Bot,
  Zap,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Clock,
  Layers,
  Heart,
  Activity,
  Award,
} from "lucide-react";
import { SectionHeading } from "../components/SectionHeading";
import { api } from "../services/api";
import type { SessionRecord, AIAnalysisResult, SessionMetrics } from "../types/session";

export function AIPerformance() {
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string>("");
  const [currentSession, setCurrentSession] = useState<SessionRecord | null>(null);

  const [analysis, setAnalysis] = useState<AIAnalysisResult | null>(null);
  const [loadingSessions, setLoadingSessions] = useState<boolean>(true);
  const [analyzing, setAnalyzing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadSessions = useCallback(async () => {
    try {
      setLoadingSessions(true);
      const res = await api.getSessions({ limit: 30 });
      if (res.success && res.sessions.length > 0) {
        setSessions(res.sessions);
        // Default to first completed session, or first session
        const initial = res.sessions.find((s) => s.status === "completed") || res.sessions[0];
        setSelectedSessionId(initial.sessionId);
        setCurrentSession(initial);

        // If session already has cached analysis, load it
        if (initial.aiAnalysis && initial.aiAnalysis.executiveSummary) {
          setAnalysis(initial.aiAnalysis);
        }
      }
    } catch {
      setError("Failed to load sessions. Ensure backend is running.");
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  const handleSelectSession = (sessionId: string) => {
    setSelectedSessionId(sessionId);
    const sess = sessions.find((s) => s.sessionId === sessionId) || null;
    setCurrentSession(sess);
    if (sess && sess.aiAnalysis && sess.aiAnalysis.executiveSummary) {
      setAnalysis(sess.aiAnalysis);
    } else {
      setAnalysis(null);
    }
  };

  const handleGenerateAnalysis = async (force: boolean = false) => {
    if (!selectedSessionId) return;
    try {
      setAnalyzing(true);
      setError(null);
      const res = await api.generateSessionAIAnalysis(selectedSessionId, force);
      if (res.success && res.analysis) {
        setAnalysis(res.analysis);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to generate AI analysis");
    } finally {
      setAnalyzing(false);
    }
  };

  const m: Partial<SessionMetrics> = currentSession?.metrics || {};

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionHeading
          eyebrow="Biomechanical Intelligence"
          title="AI Performance Analysis"
          description="Contextual workout breakdown, technical stroke evaluation, and tailored coaching drill prescriptions."
        />

        <div className="flex items-center gap-2">
          {analysis && (
            <button
              onClick={() => handleGenerateAnalysis(true)}
              disabled={analyzing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 shadow-2xs transition disabled:opacity-50"
            >
              <RotateCcw size={13} className={analyzing ? "animate-spin" : ""} /> Re-Analyze
            </button>
          )}
        </div>
      </div>

      {/* Session Selector & Context Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
            <Bot size={22} />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Select Workout Session
            </label>
            {loadingSessions ? (
              <span className="text-xs text-slate-400">Loading sessions...</span>
            ) : sessions.length === 0 ? (
              <span className="text-xs text-slate-500 font-medium">No recorded sessions found</span>
            ) : (
              <select
                value={selectedSessionId}
                onChange={(e) => handleSelectSession(e.target.value)}
                className="mt-0.5 rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-900 focus:border-[#087F8C] focus:outline-hidden"
              >
                {sessions.map((sess) => (
                  <option key={sess.sessionId} value={sess.sessionId}>
                    {sess.athleteName} — {sess.strokeType} ({sess.metrics?.totalDistanceMeters || sess.totalDistance || 0}m, {new Date(sess.startedAt).toLocaleDateString()})
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {currentSession && (
          <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-600">
            <div className="flex items-center gap-1.5">
              <Clock size={14} className="text-slate-400" />
              <span>{Math.floor((currentSession.durationSeconds || 0) / 60)}m {(currentSession.durationSeconds || 0) % 60}s</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Layers size={14} className="text-slate-400" />
              <span>{m.totalDistanceMeters || currentSession.totalDistance || 0}m ({m.laps || currentSession.totalLaps || 0} laps)</span>
            </div>
            {m.avgHeartRate && (
              <div className="flex items-center gap-1.5 text-rose-600">
                <Heart size={14} />
                <span>{m.avgHeartRate} bpm</span>
              </div>
            )}
            {m.symmetryScore && (
              <div className="flex items-center gap-1.5 text-teal-700">
                <Zap size={14} />
                <span>{m.symmetryScore}% symmetry</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Error Notice */}
      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
          <AlertTriangle size={16} className="text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Analysis Content or Empty / Loading State */}
      {!analysis && !analyzing ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 shadow-xs text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-100 to-indigo-100 text-violet-700 mb-4">
            <Sparkles size={28} />
          </div>
          <h3 className="text-lg font-bold text-slate-900">Generate Biomechanical Analysis</h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-500 leading-relaxed">
            The AI coaching engine analyzes verified telemetry metrics (stroke turnover, velocity output,
            heart rate strain, and bilateral arm symmetry) to produce a structured coaching assessment without hallucinating numbers.
          </p>

          <button
            onClick={() => handleGenerateAnalysis(false)}
            disabled={!selectedSessionId}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#087F8C] px-5 py-2.5 text-xs font-semibold text-white shadow-2xs hover:bg-[#066A75] transition disabled:opacity-50"
          >
            <Sparkles size={14} />
            Analyze Selected Workout
          </button>
        </div>
      ) : analyzing ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-16 shadow-xs text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-50 text-violet-700 animate-spin mb-4">
            <Activity size={24} />
          </div>
          <h4 className="text-base font-bold text-slate-900">Synthesizing Workout Telemetry...</h4>
          <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
            Evaluating distance-per-stroke efficiency, cardiovascular load, and arm symmetry ratios against elite benchmarks.
          </p>
        </div>
      ) : analysis ? (
        <div className="space-y-5 animate-in fade-in duration-200">
          {/* Executive Summary Card */}
          <div className="rounded-2xl border border-violet-200 bg-gradient-to-br from-white via-violet-50/20 to-indigo-50/30 p-6 shadow-xs relative overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-violet-100">
              <span className="text-[11px] font-bold uppercase tracking-wider text-violet-700 flex items-center gap-1.5">
                <Sparkles size={14} /> Executive Coaching Summary
              </span>

              <div className="flex items-center gap-2">
                <span className="rounded-full bg-violet-100 px-2.5 py-0.5 text-[10px] font-bold text-violet-800 border border-violet-200">
                  {analysis.energySystemFocus}
                </span>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-medium text-slate-600">
                  Provider: {analysis.provider === "google-gemini-2.0-flash" ? "Gemini 2.0 Flash" : "Sports Analytics Engine"}
                </span>
              </div>
            </div>

            <p className="mt-4 text-sm font-medium leading-relaxed text-slate-800 italic">
              &quot;{analysis.executiveSummary}&quot;
            </p>
          </div>

          {/* 3-Column Biomechanical Assessment */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                Pacing &amp; Cadence
              </span>
              <p className="text-xs leading-relaxed text-slate-700">
                {analysis.biomechanicalAssessment.pacingAndCadence}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                Stroke Efficiency
              </span>
              <p className="text-xs leading-relaxed text-slate-700">
                {analysis.biomechanicalAssessment.strokeEfficiency}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                Bilateral Symmetry
              </span>
              <p className="text-xs leading-relaxed text-slate-700">
                {analysis.biomechanicalAssessment.bilateralSymmetryAnalysis}
              </p>
            </div>
          </div>

          {/* Strengths & Improvement Areas */}
          <div className="grid gap-5 md:grid-cols-2">
            <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-xs space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                <CheckCircle2 size={15} className="text-emerald-600" /> Observed Technical Strengths
              </h4>
              <ul className="space-y-2 text-xs text-slate-700">
                {analysis.strengths.map((str, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 mt-1.5 shrink-0" />
                    <span>{str}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-xs space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
                <AlertTriangle size={15} className="text-amber-600" /> Actionable Technique Focus Areas
              </h4>
              <ul className="space-y-2 text-xs text-slate-700">
                {analysis.areasForImprovement.map((area, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-500 mt-1.5 shrink-0" />
                    <span>{area}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Prescribed Training Drills */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                <Award size={15} className="text-[#087F8C]" /> Recommended Technical Drills
              </h4>
              <span className="text-[11px] text-slate-400">Customized for {currentSession?.strokeType || "stroke"}</span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {analysis.recommendedDrills.map((drill, idx) => (
                <div key={idx} className="rounded-xl border border-slate-100 bg-slate-50/70 p-4 space-y-1.5 text-xs">
                  <h5 className="font-bold text-slate-900">{drill.drillName}</h5>
                  <p className="text-slate-600 text-[11px] leading-relaxed">{drill.purpose}</p>
                  <div className="pt-1 font-mono text-[11px] font-semibold text-teal-700">
                    Volume: {drill.recommendedSets}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
