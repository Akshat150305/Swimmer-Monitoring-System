import {
  Trophy,
  Flame,
  Target,
  Award,
  Zap,
  Waves,
  Star,
  HeartPulse,
  Activity,
} from "lucide-react";
import { SectionHeading } from "../components/SectionHeading";

export function Gamification() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionHeading
          eyebrow="Training motivation"
          title="Gamification"
          description="Turn training consistency and performance milestones into a progression journey."
        />
        <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-800 border border-indigo-200">
          Prototype · Phase 12 Backend Engine
        </span>
      </div>

      {/* Hero Progression Banner */}
      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-[#073B45] via-[#0B5260] to-[#087F8C] p-6 text-white shadow-sm md:p-8">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-100">
              Your swimming journey
            </p>
            <h3 className="mt-2 text-3xl font-bold tracking-tight">Pool Rookie</h3>
            <p className="mt-2 text-sm text-cyan-50/80">Level 1 · Athlete Progression</p>
          </div>
          <div className="rounded-2xl border border-white/15 bg-white/10 p-4 text-center backdrop-blur-xs">
            <Trophy size={27} className="mx-auto text-amber-300" />
            <p className="mt-2 text-2xl font-bold">0</p>
            <p className="text-xs text-cyan-50/80">XP earned</p>
          </div>
        </div>
        <div className="mt-8">
          <div className="mb-2 flex items-center justify-between text-xs font-medium">
            <span>Level progress</span>
            <span>0 / 500 XP</span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-white/15">
            <div className="h-full w-0 rounded-full bg-gradient-to-r from-cyan-300 to-emerald-300" />
          </div>
          <p className="mt-2 text-xs text-cyan-50/75">500 XP to reach Level 2</p>
        </div>
      </section>

      {/* Metric Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Current streak", value: "0 days", detail: "Train consistently", icon: Flame, tint: "bg-orange-50 text-orange-700", border: "border-orange-100" },
          { label: "Challenges", value: "0 / 3", detail: "Weekly challenges", icon: Target, tint: "bg-blue-50 text-blue-700", border: "border-blue-100" },
          { label: "Achievements", value: "0 earned", detail: "Badge collection", icon: Award, tint: "bg-violet-50 text-violet-700", border: "border-violet-100" },
          { label: "Training points", value: "0", detail: "Total points", icon: Zap, tint: "bg-amber-50 text-amber-700", border: "border-amber-100" },
        ].map(({ label, value, detail, icon: Icon, tint, border }) => (
          <div key={label} className={`rounded-2xl border ${border} bg-white p-5 shadow-sm`}>
            <div className={`mb-4 inline-flex rounded-xl p-3 ${tint}`}>
              <Icon size={20} />
            </div>
            <p className="text-sm text-slate-500">{label}</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight text-[#082F3A]">{value}</p>
            <p className="mt-1 text-xs text-slate-400">{detail}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        {/* Weekly Challenges */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-emerald-50 p-3 text-emerald-700">
              <Target size={21} />
            </div>
            <div>
              <h3 className="font-semibold text-[#082F3A]">Weekly challenges</h3>
              <p className="text-sm text-slate-500">Structured goals built around real sessions</p>
            </div>
          </div>
          <div className="mt-5 space-y-3">
            {[
              { name: "Consistency starter", description: "Complete 3 training sessions this week", reward: "150 XP", progress: "0 / 3 sessions" },
              { name: "Distance builder", description: "Swim a total of 500 metres", reward: "200 XP", progress: "0 / 500 m" },
              { name: "Technique explorer", description: "Record a session with movement data", reward: "100 XP", progress: "Not started" },
            ].map((challenge) => (
              <div key={challenge.name} className="rounded-xl border border-slate-100 bg-slate-50/80 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-800">{challenge.name}</h4>
                    <p className="mt-1 text-xs text-slate-500">{challenge.description}</p>
                  </div>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                    {challenge.reward}
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between text-xs text-slate-400">
                  <span>{challenge.progress}</span>
                  <span>Prototype</span>
                </div>
                <div className="mt-2 h-1.5 rounded-full bg-slate-200">
                  <div className="h-full w-0 rounded-full bg-emerald-500" />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Achievement Collection */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-amber-50 p-3 text-amber-700">
              <Award size={21} />
            </div>
            <div>
              <h3 className="font-semibold text-[#082F3A]">Achievement collection</h3>
              <p className="text-sm text-slate-500">Milestones waiting to be unlocked</p>
            </div>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[
              { name: "First Splash", detail: "Complete your first session", icon: Waves, color: "bg-cyan-50 text-cyan-700" },
              { name: "On a Roll", detail: "3-day training streak", icon: Flame, color: "bg-orange-50 text-orange-700" },
              { name: "Distance Maker", detail: "Swim 1 km total", icon: Target, color: "bg-blue-50 text-blue-700" },
              { name: "Data Explorer", detail: "Record your IMU session", icon: Activity, color: "bg-violet-50 text-violet-700" },
              { name: "Heart of a Swimmer", detail: "Complete 10 sessions", icon: HeartPulse, color: "bg-rose-50 text-rose-700" },
              { name: "Personal Best", detail: "Beat a saved best", icon: Star, color: "bg-amber-50 text-amber-700" },
            ].map((badge) => (
              <div
                key={badge.name}
                className="flex min-h-32 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 p-3 text-center opacity-75"
              >
                <div className={`mb-2 rounded-full p-3 ${badge.color}`}>
                  <badge.icon size={22} />
                </div>
                <p className="text-xs font-semibold text-slate-700">{badge.name}</p>
                <p className="mt-1 text-[10px] leading-4 text-slate-400">{badge.detail}</p>
                <span className="mt-2 text-[10px] font-medium uppercase tracking-wide text-slate-400">
                  Locked
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 px-4 py-3 text-sm text-indigo-800">
        <strong>Gamification prototype:</strong> XP, streaks, challenge completion, and badges are currently illustrative placeholders. They will be connected to verified session telemetry in Phase 12.
      </div>
    </div>
  );
}
