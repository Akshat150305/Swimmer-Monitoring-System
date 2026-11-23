import { Sparkles, Bot, ShieldCheck } from "lucide-react";
import { SectionHeading } from "../components/SectionHeading";

export function AIPerformance() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionHeading
          eyebrow="Generative AI Insights"
          title="AI Performance Analysis"
          description="Contextual post-session summaries, pacing evaluation, and coaching recommendations."
        />
        <span className="rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-800 border border-violet-200">
          Phase 11 Service
        </span>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mx-auto flex max-w-lg flex-col items-center py-6 text-center">
          <div className="rounded-2xl bg-gradient-to-br from-violet-100 to-indigo-100 p-4 text-violet-700">
            <Sparkles size={32} />
          </div>

          <h3 className="mt-5 text-xl font-semibold text-[#082F3A]">
            Server-Side Gemini Integration
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-500">
            AI coaching analysis is executed securely on the backend using structured prompts and
            strict schema validation. The LLM only interprets verified session metrics (never inventing numbers
            or diagnosing medical conditions).
          </p>

          <div className="mt-6 w-full rounded-xl border border-slate-200 bg-slate-50 p-4 text-left text-xs space-y-2">
            <div className="flex items-center gap-2 font-medium text-slate-700">
              <Bot size={16} className="text-teal-700" />
              <span>Integration Specification (Phase 11):</span>
            </div>
            <ul className="list-disc pl-5 text-slate-500 space-y-1">
              <li>Input: Size-bounded verified session summary (HR, cadence, pacing, symmetry).</li>
              <li>Output: JSON schema with summary, strengths, pacing flaws, and actionable drills.</li>
              <li>Safety: Strict verification ensuring every reported metric originates in telemetry.</li>
            </ul>
          </div>

          <div className="mt-6 flex items-center gap-2 text-xs text-slate-400">
            <ShieldCheck size={16} className="text-emerald-600" />
            <span>Honest System Policy: No fake AI responses are generated without real API keys.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
