import React, { useState } from "react";
import {
  Tag,
  Play,
  Square,
  Plus,
  Trash2,
  Download,
  Sparkles,
} from "lucide-react";
import { api } from "../services/api";
import type { SessionRecord, LabeledSegment } from "../types/session";

interface TimelineAnnotatorProps {
  session: SessionRecord;
  onUpdate: (updatedSession: SessionRecord) => void;
}

const STROKE_COLORS: Record<string, { bg: string; text: string; bar: string }> = {
  freestyle: { bg: "bg-teal-50", text: "text-teal-700", bar: "bg-[#087F8C]" },
  breaststroke: { bg: "bg-amber-50", text: "text-amber-700", bar: "bg-amber-500" },
  backstroke: { bg: "bg-sky-50", text: "text-sky-700", bar: "bg-sky-500" },
  butterfly: { bg: "bg-purple-50", text: "text-purple-700", bar: "bg-purple-600" },
  kickboard: { bg: "bg-emerald-50", text: "text-emerald-700", bar: "bg-emerald-500" },
  rest: { bg: "bg-slate-100", text: "text-slate-700", bar: "bg-slate-400" },
};

export const TimelineAnnotator: React.FC<TimelineAnnotatorProps> = ({ session, onUpdate }) => {
  const [activeSegmentStart, setActiveSegmentStart] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // New segment form state
  const [stroke, setStroke] = useState<LabeledSegment["stroke"]>("freestyle");
  const [cadence, setCadence] = useState<number>(32);
  const [rpe, setRpe] = useState<number>(6);
  const [notes, setNotes] = useState("");

  // Manual timestamp inputs for post-session annotation
  const [manualStartOffset, setManualStartOffset] = useState<number>(0);
  const [manualEndOffset, setManualEndOffset] = useState<number>(60);
  const [showManualForm, setShowManualForm] = useState(false);
  const [now] = useState(() => Date.now());

  const startMs = new Date(session.startedAt).getTime();
  const endMs = session.endedAt ? new Date(session.endedAt).getTime() : now;
  const totalDurationMs = Math.max(1000, endMs - startMs);

  const handleStartLiveSegment = () => {
    setActiveSegmentStart(new Date().toISOString());
  };

  const handleFinishLiveSegment = async () => {
    if (!activeSegmentStart) return;
    try {
      setSaving(true);
      const res = await api.addSessionLabel(session.sessionId, {
        startTime: activeSegmentStart,
        endTime: new Date().toISOString(),
        stroke,
        cadence: Number(cadence) || undefined,
        rpe: Number(rpe) || undefined,
        notes,
      });

      if (res.success) {
        onUpdate(res.session);
        setActiveSegmentStart(null);
        setNotes("");
      }
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to save label");
    } finally {
      setSaving(false);
    }
  };

  const handleAddManualSegment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      const segStart = new Date(startMs + manualStartOffset * 1000).toISOString();
      const segEnd = new Date(startMs + manualEndOffset * 1000).toISOString();

      const res = await api.addSessionLabel(session.sessionId, {
        startTime: segStart,
        endTime: segEnd,
        stroke,
        cadence: Number(cadence) || undefined,
        rpe: Number(rpe) || undefined,
        notes,
      });

      if (res.success) {
        onUpdate(res.session);
        setShowManualForm(false);
        setNotes("");
      }
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to add manual segment");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSegment = async (labelId: string) => {
    if (!confirm("Delete this labeled segment?")) return;
    try {
      const res = await api.deleteSessionLabel(session.sessionId, labelId);
      if (res.success) {
        onUpdate(res.session);
      }
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to delete segment");
    }
  };

  const segments = session.labeledSegments || [];

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2">
            <Tag size={16} className="text-[#087F8C]" />
            <h4 className="text-sm font-bold text-slate-900">Labeled Data Collection &amp; Annotation</h4>
            <span className="rounded-md bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-800 border border-teal-200">
              ML Ground Truth Mode
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Annotate time windows with stroke labels and cadence to export verified training sets for ML models.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <a
            href={api.getDatasetExportUrl(session.sessionId, "csv", true)}
            download
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-2xs transition"
          >
            <Download size={13} /> Export Labeled ML Dataset (CSV)
          </a>
        </div>
      </div>

      {/* Visual Timeline Bar */}
      <div>
        <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 mb-1.5">
          <span>00:00 (Start)</span>
          <span>Timeline Coverage ({segments.length} labeled segments)</span>
          <span>
            {Math.floor(totalDurationMs / 60000)}:
            {Math.floor((totalDurationMs % 60000) / 1000).toString().padStart(2, "0")} (End)
          </span>
        </div>

        <div className="relative h-7 w-full rounded-lg bg-slate-100 border border-slate-200 overflow-hidden flex items-center">
          {segments.map((seg) => {
            const segStartMs = new Date(seg.startTime).getTime();
            const segEndMs = new Date(seg.endTime).getTime();
            const leftPct = Math.max(0, Math.min(100, ((segStartMs - startMs) / totalDurationMs) * 100));
            const widthPct = Math.max(1, Math.min(100 - leftPct, ((segEndMs - segStartMs) / totalDurationMs) * 100));
            const color = STROKE_COLORS[seg.stroke] || STROKE_COLORS.freestyle;

            return (
              <div
                key={seg.id}
                style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                title={`${seg.stroke} (${seg.cadence || "?"} SPM)`}
                className={`absolute top-0 bottom-0 ${color.bar} opacity-90 transition hover:opacity-100 cursor-pointer flex items-center justify-center text-[10px] font-bold text-white uppercase tracking-wider overflow-hidden px-1`}
              >
                {widthPct > 8 ? seg.stroke : ""}
              </div>
            );
          })}
        </div>
      </div>

      {/* Live / Manual Annotation Controls */}
      <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <Sparkles size={14} className="text-[#087F8C]" /> Segment Annotator
          </span>
          <button
            type="button"
            onClick={() => setShowManualForm(!showManualForm)}
            className="text-xs font-medium text-[#087F8C] hover:underline"
          >
            {showManualForm ? "Switch to Live Button" : "Add by Time Offset"}
          </button>
        </div>

        {/* Common Stroke Configuration */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Stroke Label</label>
            <select
              value={stroke}
              onChange={(e) => setStroke(e.target.value as LabeledSegment["stroke"])}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold capitalize focus:border-[#087F8C] focus:outline-hidden"
            >
              <option value="freestyle">Freestyle / Front Crawl</option>
              <option value="breaststroke">Breaststroke</option>
              <option value="backstroke">Backstroke</option>
              <option value="butterfly">Butterfly</option>
              <option value="kickboard">Kickboard (Leg drill)</option>
              <option value="rest">Rest / Treading water</option>
            </select>
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">Target Cadence (SPM)</label>
            <input
              type="number"
              min={15}
              max={80}
              value={cadence}
              onChange={(e) => setCadence(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-[#087F8C] focus:outline-hidden"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">RPE Exertion (1-10): {rpe}</label>
            <input
              type="range"
              min={1}
              max={10}
              value={rpe}
              onChange={(e) => setRpe(Number(e.target.value))}
              className="w-full accent-[#087F8C]"
            />
          </div>
        </div>

        {!showManualForm ? (
          /* Live Button Tagger */
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex-1 min-w-[200px]">
              <input
                type="text"
                placeholder="Optional segment notes (e.g. Lap 4 fast sprint)"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs focus:border-[#087F8C] focus:outline-hidden"
              />
            </div>

            <div className="flex items-center gap-2">
              {!activeSegmentStart ? (
                <button
                  type="button"
                  onClick={handleStartLiveSegment}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#087F8C] px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-[#066A75] transition"
                >
                  <Play size={13} /> Start Interval Now
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleFinishLiveSegment}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-red-700 animate-pulse transition disabled:opacity-50"
                >
                  <Square size={13} fill="white" /> Stop Interval &amp; Save Label
                </button>
              )}
            </div>
          </div>
        ) : (
          /* Manual Time Offset Form */
          <form onSubmit={handleAddManualSegment} className="space-y-3 pt-2">
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Start Offset (seconds from session start)</label>
                <input
                  type="number"
                  min={0}
                  max={Math.floor(totalDurationMs / 1000)}
                  value={manualStartOffset}
                  onChange={(e) => setManualStartOffset(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-[#087F8C] focus:outline-hidden"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">End Offset (seconds from session start)</label>
                <input
                  type="number"
                  min={manualStartOffset + 1}
                  max={Math.floor(totalDurationMs / 1000)}
                  value={manualEndOffset}
                  onChange={(e) => setManualEndOffset(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-[#087F8C] focus:outline-hidden"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#087F8C] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#066A75] disabled:opacity-50"
              >
                <Plus size={13} /> Add Manual Segment
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Labeled Segments Table */}
      {segments.length > 0 && (
        <div className="space-y-2">
          <h5 className="text-xs font-semibold text-slate-800">Existing Labeled Segments</h5>
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-3 py-2">Stroke</th>
                  <th className="px-3 py-2">Time Window</th>
                  <th className="px-3 py-2">Cadence</th>
                  <th className="px-3 py-2">RPE</th>
                  <th className="px-3 py-2">Notes</th>
                  <th className="px-3 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {segments.map((seg) => {
                  const color = STROKE_COLORS[seg.stroke] || STROKE_COLORS.freestyle;
                  const segStart = new Date(seg.startTime);
                  const segEnd = new Date(seg.endTime);
                  const durationSec = Math.round((segEnd.getTime() - segStart.getTime()) / 1000);

                  return (
                    <tr key={seg.id} className="hover:bg-slate-50/60">
                      <td className="px-3 py-2">
                        <span
                          className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${color.bg} ${color.text}`}
                        >
                          {seg.stroke}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-700">
                        {segStart.toLocaleTimeString([], { minute: "2-digit", second: "2-digit" })} –{" "}
                        {segEnd.toLocaleTimeString([], { minute: "2-digit", second: "2-digit" })}{" "}
                        <span className="text-slate-400">({durationSec}s)</span>
                      </td>
                      <td className="px-3 py-2">{seg.cadence ? `${seg.cadence} SPM` : "--"}</td>
                      <td className="px-3 py-2">{seg.rpe ? `${seg.rpe}/10` : "--"}</td>
                      <td className="px-3 py-2 text-slate-500 italic">{seg.notes || "--"}</td>
                      <td className="px-3 py-2 text-right">
                        <button
                          onClick={() => handleDeleteSegment(seg.id)}
                          className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"
                          title="Remove Segment"
                        >
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
