import React, { useEffect, useState, useCallback } from "react";
import {
  History,
  Play,
  Square,
  Download,
  Trash2,
  Clock,
  Activity,
  Layers,
  Heart,
  Zap,
  RefreshCw,
  Plus,
  AlertCircle,
  X,
  Tag,
} from "lucide-react";
import { SectionHeading } from "../components/SectionHeading";
import { api } from "../services/api";
import type { SessionRecord } from "../types/session";

export function SessionHistory() {
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [activeSessions, setActiveSessions] = useState<SessionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [filterSwimmer, setFilterSwimmer] = useState<number | "all">("all");

  // Modal states
  const [showStartModal, setShowStartModal] = useState(false);
  const [selectedSession, setSelectedSession] = useState<SessionRecord | null>(null);

  // Start Form State
  const [startForm, setStartForm] = useState({
    swimmerId: 2,
    athleteName: "Alex Chen",
    poolLengthMeters: 25,
    strokeType: "freestyle",
    notes: "",
  });
  const [starting, setStarting] = useState(false);
  const [stoppingId, setStoppingId] = useState<string | null>(null);

  // Timer for active sessions
  const [elapsedSeconds, setElapsedSeconds] = useState<{ [id: string]: number }>({});

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [historyRes, activeRes] = await Promise.all([
        api.getSessions(filterSwimmer === "all" ? {} : { swimmerId: filterSwimmer }),
        api.getActiveSessions(),
      ]);

      if (historyRes.success) {
        setSessions(historyRes.sessions);
      }
      if (activeRes.success) {
        setActiveSessions(activeRes.sessions);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load session history";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [filterSwimmer]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Tick elapsed time for active sessions
  useEffect(() => {
    if (activeSessions.length === 0) return;

    const interval = setInterval(() => {
      const now = Date.now();
      const updated: { [id: string]: number } = {};
      activeSessions.forEach((s) => {
        const start = new Date(s.startedAt).getTime();
        updated[s.sessionId] = Math.max(0, Math.floor((now - start) / 1000));
      });
      setElapsedSeconds(updated);
    }, 1000);

    return () => clearInterval(interval);
  }, [activeSessions]);

  const handleStartSession = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setStarting(true);
      const res = await api.startSession(startForm);
      if (res.success) {
        setShowStartModal(false);
        await loadData();
      }
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to start session");
    } finally {
      setStarting(false);
    }
  };

  const handleStopSession = async (sessionId: string) => {
    if (!confirm("Are you sure you want to stop this recording session and calculate metrics?")) return;
    try {
      setStoppingId(sessionId);
      const res = await api.stopSession(sessionId);
      if (res.success) {
        await loadData();
        if (selectedSession && selectedSession.sessionId === sessionId) {
          setSelectedSession(res.session);
        }
      }
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to stop session");
    } finally {
      setStoppingId(null);
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    if (!confirm("Delete this session record? Associated telemetry will remain in DB.")) return;
    try {
      await api.deleteSession(sessionId);
      if (selectedSession && selectedSession.sessionId === sessionId) {
        setSelectedSession(null);
      }
      await loadData();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to delete session");
    }
  };

  const formatDuration = (sec?: number) => {
    if (sec === undefined || sec === null || isNaN(sec)) return "00:00";
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionHeading
          eyebrow="Training records"
          title="Session History"
          description="Manage workouts, view computed performance metrics, and export telemetry datasets for analysis."
        />
        <div className="flex items-center gap-2">
          <button
            onClick={() => loadData()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 shadow-2xs transition"
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Refresh
          </button>
          <button
            onClick={() => setShowStartModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#087F8C] px-4 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-[#066A75] transition"
          >
            <Plus size={14} /> Start New Session
          </button>
        </div>
      </div>

      {/* Active Recording Banner */}
      {activeSessions.length > 0 && (
        <div className="space-y-3">
          {activeSessions.map((act) => (
            <div
              key={act.sessionId}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-red-200 bg-gradient-to-r from-red-50 via-rose-50 to-amber-50 p-5 shadow-xs animate-pulse-subtle"
            >
              <div className="flex items-center gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-red-600 text-white shadow-xs">
                  <Activity className="animate-spin text-white" size={24} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="flex h-2.5 w-2.5 rounded-full bg-red-600 animate-ping" />
                    <span className="text-xs font-bold uppercase tracking-wider text-red-700">
                      Live Workout Recording
                    </span>
                    <span className="rounded-md bg-white/80 px-2 py-0.5 text-xs font-medium text-slate-700 border border-red-100">
                      Swimmer {act.swimmerId}
                    </span>
                  </div>
                  <h4 className="text-base font-semibold text-slate-900 mt-0.5">
                    {act.athleteName} — {act.strokeType} ({act.poolLengthMeters}m pool)
                  </h4>
                  <div className="flex items-center gap-3 text-xs text-slate-600 mt-1">
                    <span className="inline-flex items-center gap-1 font-mono font-medium text-red-900">
                      <Clock size={12} /> {formatDuration(elapsedSeconds[act.sessionId] || act.durationSeconds)}
                    </span>
                    <span>• Started {new Date(act.startedAt).toLocaleTimeString()}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleStopSession(act.sessionId)}
                  disabled={stoppingId === act.sessionId}
                  className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 shadow-2xs transition disabled:opacity-50"
                >
                  <Square size={13} fill="white" />
                  {stoppingId === act.sessionId ? "Calculating..." : "Stop & Finalize Session"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Filter and Metrics Summary Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-2xs">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
          <span>Filter:</span>
          <button
            onClick={() => setFilterSwimmer("all")}
            className={`rounded-lg px-2.5 py-1 transition ${
              filterSwimmer === "all"
                ? "bg-[#087F8C] text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            All Swimmers
          </button>
          <button
            onClick={() => setFilterSwimmer(1)}
            className={`rounded-lg px-2.5 py-1 transition ${
              filterSwimmer === 1
                ? "bg-[#087F8C] text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            Swimmer 1 (Physio)
          </button>
          <button
            onClick={() => setFilterSwimmer(2)}
            className={`rounded-lg px-2.5 py-1 transition ${
              filterSwimmer === 2
                ? "bg-[#087F8C] text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            Swimmer 2 (IMU)
          </button>
        </div>

        <div className="text-xs font-semibold text-slate-500">
          Total Recorded Sessions: <span className="text-slate-900">{sessions.length}</span>
        </div>
      </div>

      {/* Error Notice */}
      {error && (
        <div className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
          <AlertCircle size={16} className="text-amber-600 shrink-0" />
          <div>{error} (Check if backend server is running on port 3000)</div>
        </div>
      )}

      {/* Sessions Table / List */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        {loading && sessions.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-400">Loading session history...</div>
        ) : sessions.length === 0 ? (
          <div className="mx-auto flex max-w-md flex-col items-center py-16 text-center">
            <div className="rounded-2xl bg-teal-50 p-4 text-[#087F8C]">
              <History size={32} />
            </div>
            <h3 className="mt-4 text-base font-semibold text-slate-900">No sessions recorded yet</h3>
            <p className="mt-1 text-xs text-slate-500 max-w-xs">
              Click &quot;Start New Session&quot; above to begin tracking live swimmer telemetry into MongoDB.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="border-b border-slate-200 bg-slate-50/75 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Status / Date</th>
                  <th className="px-4 py-3">Athlete</th>
                  <th className="px-4 py-3">Swimmer</th>
                  <th className="px-4 py-3">Stroke</th>
                  <th className="px-4 py-3">Duration</th>
                  <th className="px-4 py-3">Distance (Est.)</th>
                  <th className="px-4 py-3">Performance Highlights</th>
                  <th className="px-4 py-3">Quality</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sessions.map((sess) => (
                  <tr
                    key={sess.sessionId}
                    onClick={() => setSelectedSession(sess)}
                    className="hover:bg-slate-50/80 cursor-pointer transition"
                  >
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-block h-2 w-2 rounded-full ${
                            sess.status === "active" ? "bg-red-500 animate-pulse" : "bg-emerald-500"
                          }`}
                        />
                        <span className="font-medium text-slate-900">
                          {new Date(sess.startedAt).toLocaleDateString()}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {new Date(sess.startedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 font-semibold text-slate-900">
                      {sess.athleteName}
                    </td>

                    <td className="px-4 py-3.5">
                      <span className="inline-flex rounded-md bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-700 border border-teal-100">
                        Swimmer {sess.swimmerId}
                      </span>
                    </td>

                    <td className="px-4 py-3.5 capitalize">
                      {sess.strokeType}
                    </td>

                    <td className="px-4 py-3.5 font-mono text-slate-700">
                      {sess.status === "active"
                        ? formatDuration(elapsedSeconds[sess.sessionId] || sess.durationSeconds)
                        : formatDuration(sess.durationSeconds)}
                    </td>

                    <td className="px-4 py-3.5">
                      {sess.metrics?.totalDistanceMeters ? (
                        <div>
                          <span className="font-semibold text-slate-900">{sess.metrics.totalDistanceMeters}m</span>
                          <span className="text-[10px] text-slate-400 block">{sess.metrics.laps || 0} laps</span>
                        </div>
                      ) : (
                        <span className="text-slate-400">--</span>
                      )}
                    </td>

                    <td className="px-4 py-3.5">
                      {sess.swimmerId === 1 && sess.metrics?.avgHeartRate ? (
                        <div className="flex items-center gap-1.5 text-rose-600 font-medium">
                          <Heart size={13} /> {sess.metrics.avgHeartRate} bpm
                        </div>
                      ) : sess.swimmerId === 2 && sess.metrics?.symmetryScore ? (
                        <div className="flex items-center gap-1.5 text-[#087F8C] font-medium">
                          <Zap size={13} /> {sess.metrics.symmetryScore}% symmetry
                        </div>
                      ) : (
                        <span className="text-slate-400">{sess.metrics?.totalPackets || 0} packets</span>
                      )}
                    </td>

                    <td className="px-4 py-3.5">
                      <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                        {sess.metrics?.qualityScore ?? 100}%
                      </span>
                    </td>

                    <td className="px-4 py-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setSelectedSession(sess)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
                          title="View Details"
                        >
                          <Layers size={14} />
                        </button>
                        <a
                          href={api.getExportUrl(sess.swimmerId, sess.sessionId, "csv")}
                          download
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-teal-700 transition"
                          title="Export CSV"
                        >
                          <Download size={14} />
                        </a>
                        <button
                          onClick={() => handleDeleteSession(sess.sessionId)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"
                          title="Delete Session"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Start Session Modal */}
      {showStartModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl animate-in fade-in zoom-in duration-150">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Play size={16} className="text-[#087F8C]" /> Start Workout Session
              </h3>
              <button
                onClick={() => setShowStartModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleStartSession} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Athlete Name</label>
                <input
                  type="text"
                  required
                  value={startForm.athleteName}
                  onChange={(e) => setStartForm({ ...startForm, athleteName: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#087F8C] focus:outline-hidden"
                  placeholder="e.g. Alex Chen"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Swimmer Stream</label>
                  <select
                    value={startForm.swimmerId}
                    onChange={(e) => setStartForm({ ...startForm, swimmerId: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#087F8C] focus:outline-hidden bg-white"
                  >
                    <option value={1}>Swimmer 1 (Physio)</option>
                    <option value={2}>Swimmer 2 (Bilateral IMU)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">Pool Length</label>
                  <select
                    value={startForm.poolLengthMeters}
                    onChange={(e) => setStartForm({ ...startForm, poolLengthMeters: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#087F8C] focus:outline-hidden bg-white"
                  >
                    <option value={25}>25 meters (Short course)</option>
                    <option value={50}>50 meters (Olympic)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Stroke Type</label>
                <select
                  value={startForm.strokeType}
                  onChange={(e) => setStartForm({ ...startForm, strokeType: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#087F8C] focus:outline-hidden bg-white capitalize"
                >
                  <option value="freestyle">Freestyle / Front Crawl</option>
                  <option value="breaststroke">Breaststroke</option>
                  <option value="backstroke">Backstroke</option>
                  <option value="butterfly">Butterfly</option>
                  <option value="mixed">Mixed / Medley</option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Notes / Target</label>
                <textarea
                  rows={2}
                  value={startForm.notes}
                  onChange={(e) => setStartForm({ ...startForm, notes: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#087F8C] focus:outline-hidden"
                  placeholder="e.g. 400m continuous pace test"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowStartModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-medium text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={starting}
                  className="rounded-xl bg-[#087F8C] px-5 py-2 font-semibold text-white hover:bg-[#066A75] disabled:opacity-50"
                >
                  {starting ? "Starting..." : "Begin Recording"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Session Details Modal */}
      {selectedSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xl max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in duration-150">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-teal-700 bg-teal-50 px-2 py-0.5 rounded-md border border-teal-100">
                  Workout Summary
                </span>
                <h3 className="text-base font-bold text-slate-900 mt-1">
                  {selectedSession.athleteName} — {selectedSession.strokeType}
                </h3>
                <p className="text-xs text-slate-500">
                  {new Date(selectedSession.startedAt).toLocaleString()} ({selectedSession.poolLengthMeters}m pool)
                </p>
              </div>
              <button
                onClick={() => setSelectedSession(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>

            {/* Metrics Grid */}
            <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                <span className="text-[10px] font-medium text-slate-400 uppercase">Duration</span>
                <p className="text-lg font-mono font-bold text-slate-900 mt-0.5">
                  {formatDuration(selectedSession.durationSeconds)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                <span className="text-[10px] font-medium text-slate-400 uppercase">Est. Distance</span>
                <p className="text-lg font-bold text-slate-900 mt-0.5">
                  {selectedSession.metrics?.totalDistanceMeters || 0}m
                </p>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                <span className="text-[10px] font-medium text-slate-400 uppercase">Total Packets</span>
                <p className="text-lg font-bold text-slate-900 mt-0.5">
                  {selectedSession.metrics?.totalPackets || 0}
                </p>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                <span className="text-[10px] font-medium text-slate-400 uppercase">Stream Quality</span>
                <p className="text-lg font-bold text-emerald-600 mt-0.5">
                  {selectedSession.metrics?.qualityScore ?? 100}%
                </p>
              </div>
            </div>

            {/* Detailed Performance Metrics */}
            <div className="mt-4 rounded-xl border border-slate-200 p-4 space-y-3 text-xs">
              <h4 className="font-semibold text-slate-800">Biometric &amp; Kinematic Details</h4>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {selectedSession.metrics?.avgHeartRate && (
                  <div>
                    <span className="text-slate-400 block">Avg Heart Rate</span>
                    <span className="font-bold text-slate-900">{selectedSession.metrics.avgHeartRate} bpm</span>
                  </div>
                )}
                {selectedSession.metrics?.maxHeartRate && (
                  <div>
                    <span className="text-slate-400 block">Peak Heart Rate</span>
                    <span className="font-bold text-slate-900">{selectedSession.metrics.maxHeartRate} bpm</span>
                  </div>
                )}
                {selectedSession.metrics?.avgSpO2 && (
                  <div>
                    <span className="text-slate-400 block">Avg SpO2</span>
                    <span className="font-bold text-slate-900">{selectedSession.metrics.avgSpO2}%</span>
                  </div>
                )}
                {selectedSession.metrics?.avgVelocity && (
                  <div>
                    <span className="text-slate-400 block">Avg Velocity</span>
                    <span className="font-bold text-slate-900">{selectedSession.metrics.avgVelocity} m/s</span>
                  </div>
                )}
                {selectedSession.metrics?.strokeCount !== undefined && (
                  <div>
                    <span className="text-slate-400 block">Est. Strokes</span>
                    <span className="font-bold text-slate-900">{selectedSession.metrics.strokeCount}</span>
                  </div>
                )}
                {selectedSession.metrics?.avgStrokeRate !== undefined && (
                  <div>
                    <span className="text-slate-400 block">Avg Stroke Rate</span>
                    <span className="font-bold text-slate-900">{selectedSession.metrics.avgStrokeRate} SPM</span>
                  </div>
                )}
                {selectedSession.metrics?.symmetryScore !== undefined && selectedSession.metrics.symmetryScore !== null && (
                  <div>
                    <span className="text-slate-400 block">Bilateral Symmetry</span>
                    <span className="font-bold text-teal-700">{selectedSession.metrics.symmetryScore}%</span>
                  </div>
                )}
              </div>

              {selectedSession.notes && (
                <div className="pt-2 border-t border-slate-100">
                  <span className="text-slate-400 block">Session Notes:</span>
                  <p className="text-slate-700 italic mt-0.5">{selectedSession.notes}</p>
                </div>
              )}
            </div>

            {/* Labeled Segments (Phase 4 Integration Preview) */}
            <div className="mt-4 rounded-xl border border-slate-200 p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-slate-800 flex items-center gap-1.5">
                  <Tag size={13} className="text-[#087F8C]" /> Labeled Segments ({selectedSession.labeledSegments?.length || 0})
                </h4>
              </div>
              {selectedSession.labeledSegments && selectedSession.labeledSegments.length > 0 ? (
                <div className="space-y-1.5 mt-2">
                  {selectedSession.labeledSegments.map((seg) => (
                    <div key={seg.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-slate-700">
                      <div>
                        <span className="font-bold uppercase tracking-wider text-teal-700 text-[10px] mr-2">
                          {seg.stroke}
                        </span>
                        <span>{new Date(seg.startTime).toLocaleTimeString()} - {new Date(seg.endTime).toLocaleTimeString()}</span>
                      </div>
                      <span className="text-slate-400 text-[11px]">{seg.notes || "No notes"}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-slate-400 text-[11px]">
                  No labeled intervals defined for this session. (Available in Phase 4 Labeled Data Collection Mode).
                </p>
              )}
            </div>

            {/* Actions Bar */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100">
              <div className="flex items-center gap-2">
                <a
                  href={api.getExportUrl(selectedSession.swimmerId, selectedSession.sessionId, "csv")}
                  download
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-2xs"
                >
                  <Download size={13} /> Export CSV
                </a>
                <a
                  href={api.getExportUrl(selectedSession.swimmerId, selectedSession.sessionId, "json")}
                  download
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-2xs"
                >
                  <Download size={13} /> Export JSON
                </a>
              </div>

              <div className="flex items-center gap-2">
                {selectedSession.status === "active" && (
                  <button
                    onClick={() => handleStopSession(selectedSession.sessionId)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 shadow-2xs"
                  >
                    <Square size={13} fill="white" /> Stop Session
                  </button>
                )}
                <button
                  onClick={() => setSelectedSession(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
