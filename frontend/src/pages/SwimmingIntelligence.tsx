import { Brain, Cpu, ShieldAlert, Sparkles, Layers } from "lucide-react";
import { SectionHeading } from "../components/SectionHeading";

export function SwimmingIntelligence() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionHeading
          eyebrow="Machine Learning Engine"
          title="Swimming Intelligence"
          description="Real-time bilateral IMU stroke classification, event detection, and kinematic modeling."
        />
        <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 border border-amber-200">
          Phase 8–10 Pipeline
        </span>
      </div>

      <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-5 text-amber-900">
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 shrink-0 text-amber-700" size={20} />
          <div>
            <h4 className="text-sm font-semibold">Development / Prototype Status</h4>
            <p className="mt-1 text-xs leading-relaxed text-amber-800">
              The machine learning classification engine is currently in Phase 6/7 development.
              No fake predictions are displayed. Models will be evaluated on held-out test sets
              and integrated via the real-time inference service in Phase 8.
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="rounded-xl bg-teal-50 p-3 text-teal-700 w-fit">
            <Brain size={22} />
          </div>
          <h4 className="mt-4 text-base font-semibold text-[#082F3A]">Stroke Classifier</h4>
          <p className="mt-1 text-xs text-slate-500">
            1D-CNN / Random Forest baseline classifying Freestyle, Breaststroke, Backstroke, Butterfly, and Rest.
          </p>
          <span className="mt-4 inline-block text-[11px] font-medium text-slate-400">Status: Phase 7 Modeling</span>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="rounded-xl bg-blue-50 p-3 text-blue-700 w-fit">
            <Cpu size={22} />
          </div>
          <h4 className="mt-4 text-base font-semibold text-[#082F3A]">Inference Service</h4>
          <p className="mt-1 text-xs text-slate-500">
            Streaming inference worker processing rolling windows with temporal hysteresis and confidence calibration.
          </p>
          <span className="mt-4 inline-block text-[11px] font-medium text-slate-400">Status: Phase 8 Service</span>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="rounded-xl bg-violet-50 p-3 text-violet-700 w-fit">
            <Layers size={22} />
          </div>
          <h4 className="mt-4 text-base font-semibold text-[#082F3A]">Kinematics & Turns</h4>
          <p className="mt-1 text-xs text-slate-500">
            Validated stroke cycle counting, turn candidate filtering, and hybrid distance estimation.
          </p>
          <span className="mt-4 inline-block text-[11px] font-medium text-slate-400">Status: Phase 9 Kinematics</span>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h4 className="text-sm font-semibold text-[#082F3A] flex items-center gap-2">
          <Sparkles size={16} className="text-teal-700" />
          Planned Architecture & Data Pipeline
        </h4>
        <p className="mt-2 text-xs leading-relaxed text-slate-500">
          In Phase 6, raw bilateral 50 Hz IMU streams are extracted and resampled. Handcrafted spectral and time-domain
          features are combined with deep sequence models exported to ONNX format. Real-time predictions will stream
          over the additive Socket.IO event <code className="rounded bg-slate-100 px-1 py-0.5 text-slate-700">swimmer:prediction</code>.
        </p>
      </div>
    </div>
  );
}
