import { Link } from "react-router-dom";
import { History, Play, Database } from "lucide-react";
import { SectionHeading } from "../components/SectionHeading";

export function SessionHistory() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionHeading
          eyebrow="Training records"
          title="Session History"
          description="Review completed swimming sessions, interval splits, and historical performance."
        />
        <div className="inline-flex items-center gap-2 rounded-xl bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 border border-teal-200">
          <Database size={14} />
          Phase 3 Ingestion & History API
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-white via-white to-violet-50/50 p-8 shadow-sm">
        <div className="mx-auto flex max-w-md flex-col items-center py-10 text-center">
          <div className="rounded-2xl bg-gradient-to-br from-teal-100 to-cyan-100 p-4 text-teal-700">
            <History size={32} />
          </div>
          <h3 className="mt-5 text-lg font-semibold text-[#082F3A]">
            Session Storage Integration in Progress
          </h3>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            Live telemetry ingestion is operational. Completed workout records, lap summaries,
            and interval statistics will be persisted to MongoDB and displayed here in Phase 3.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/"
              className="rounded-xl bg-[#087F8C] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#066A75] shadow-xs"
            >
              Return to overview
            </Link>
            <button
              disabled
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-100 px-4 py-2.5 text-sm font-medium text-slate-400 cursor-not-allowed"
            >
              <Play size={15} /> Start new session (Phase 3)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
