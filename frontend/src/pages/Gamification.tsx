import { useState, useEffect } from "react";
import {
  Trophy,
  Flame,
  Target,
  Award,
  Zap,
  Waves,
  Activity,
  RotateCw,
  Clock,
  Sparkles,
} from "lucide-react";
import { SectionHeading } from "../components/SectionHeading";
import { api } from "../services/api";
import { socket } from "../services/socket";
import type { GamificationProfileData } from "../types/gamification";

const ALL_BADGES = [
  {
    badgeId: "first_splash",
    name: "First Splash",
    description: "Completed your first recorded swimming workout session.",
    icon: Waves,
    color: "from-cyan-500 to-blue-600",
    bgTint: "bg-cyan-50 text-cyan-700",
  },
  {
    badgeId: "centurion_1k",
    name: "1K Club",
    description: "Reached over 1,000 meters of cumulative swimming volume.",
    icon: Target,
    color: "from-emerald-500 to-teal-600",
    bgTint: "bg-emerald-50 text-emerald-700",
  },
  {
    badgeId: "symmetry_master",
    name: "Symmetry Master",
    description: "Maintained over 95% bilateral arm symmetry in a recorded session.",
    icon: Zap,
    color: "from-violet-500 to-purple-600",
    bgTint: "bg-violet-50 text-violet-700",
  },
  {
    badgeId: "speed_demon",
    name: "Speed Demon",
    description: "Achieved an average lap velocity of 1.6 m/s or higher.",
    icon: Flame,
    color: "from-amber-500 to-orange-600",
    bgTint: "bg-amber-50 text-amber-700",
  },
  {
    badgeId: "iron_swimmer",
    name: "Iron Swimmer",
    description: "Completed a continuous training workout of 15 minutes or longer.",
    icon: Trophy,
    color: "from-rose-500 to-red-600",
    bgTint: "bg-rose-50 text-rose-700",
  },
  {
    badgeId: "high_tempo",
    name: "High Tempo",
    description: "Maintained a stroke turnover cadence of 40 SPM or higher.",
    icon: Activity,
    color: "from-indigo-500 to-sky-600",
    bgTint: "bg-indigo-50 text-indigo-700",
  },
];

export function Gamification() {
  const [selectedSwimmer, setSelectedSwimmer] = useState<number>(2);
  const [profile, setProfile] = useState<GamificationProfileData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRecalculating, setIsRecalculating] = useState<boolean>(false);
  const [recentAward, setRecentAward] = useState<{ xp: number; badges: string[] } | null>(null);

  useEffect(() => {
    let ignore = false;
    setIsLoading(true);
    api.getGamificationProfile(selectedSwimmer)
      .then((res) => {
        if (!ignore && res.success && res.profile) {
          setProfile(res.profile);
        }
      })
      .catch((err) => {
        console.error("Failed to load gamification profile:", err);
      })
      .finally(() => {
        if (!ignore) {
          setIsLoading(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, [selectedSwimmer]);

  // Listen for real-time gamification updates from stopped sessions
  useEffect(() => {
    const handleUpdate = (data: { swimmerId: number; earnedXP: number; profile: GamificationProfileData; newBadges: Array<{ name: string }> }) => {
      if (data.swimmerId === selectedSwimmer) {
        setProfile(data.profile);
        if (data.earnedXP > 0 || (data.newBadges && data.newBadges.length > 0)) {
          setRecentAward({
            xp: data.earnedXP,
            badges: (data.newBadges || []).map((b) => b.name),
          });
          setTimeout(() => setRecentAward(null), 8000);
        }
      }
    };

    socket.on("gamification:updated", handleUpdate);
    return () => {
      socket.off("gamification:updated", handleUpdate);
    };
  }, [selectedSwimmer]);

  const handleRecalculate = async () => {
    try {
      setIsRecalculating(true);
      const res = await api.recalculateGamification(selectedSwimmer);
      if (res.success && res.profile) {
        setProfile(res.profile);
      }
    } catch (err) {
      console.error("Failed to recalculate profile:", err);
    } finally {
      setIsRecalculating(false);
    }
  };

  const earnedBadgeMap = new Map(
    (profile?.badges || []).map((b) => [b.badgeId, b])
  );

  const progressPercent = profile && profile.nextLevelXP > 0
    ? Math.min(100, Math.round((profile.currentLevelXP / profile.nextLevelXP) * 100))
    : 0;

  return (
    <div className="space-y-6">
      {/* Header and Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionHeading
          eyebrow="Athlete Progression"
          title="Gamification & Milestones"
          description="Session-backed progression, personal records, and achievement badges verified against telemetry."
        />

        <div className="flex items-center gap-2">
          {/* Swimmer Selector */}
          <div className="flex rounded-xl bg-slate-100 p-1">
            <button
              onClick={() => setSelectedSwimmer(2)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                selectedSwimmer === 2
                  ? "bg-white text-[#0B5260] shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Swimmer 2 (IMU)
            </button>
            <button
              onClick={() => setSelectedSwimmer(1)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                selectedSwimmer === 1
                  ? "bg-white text-[#0B5260] shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Swimmer 1 (Physio)
            </button>
          </div>

          <button
            onClick={handleRecalculate}
            disabled={isRecalculating || isLoading}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
            title="Recalculate XP and badges from all stored sessions"
          >
            <RotateCw size={13} className={isRecalculating ? "animate-spin" : ""} />
            <span>Recalculate</span>
          </button>
        </div>
      </div>

      {/* Real-Time Award Toast */}
      {recentAward && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/90 p-4 shadow-sm animate-fade-in">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-emerald-500 p-2 text-white">
              <Sparkles size={20} />
            </div>
            <div>
              <p className="text-sm font-bold text-emerald-900">
                Session Completed! +{recentAward.xp} XP Earned
              </p>
              {recentAward.badges.length > 0 && (
                <p className="text-xs text-emerald-700">
                  New Badge Unlocked: {recentAward.badges.join(", ")}!
                </p>
              )}
            </div>
          </div>
          <button
            onClick={() => setRecentAward(null)}
            className="text-xs font-semibold text-emerald-800 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Hero Progression Banner */}
      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-[#073B45] via-[#0B5260] to-[#087F8C] p-6 text-white shadow-sm md:p-8">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-cyan-100">
                Swimmer {selectedSwimmer} · {profile?.athleteName || `Athlete ${selectedSwimmer}`}
              </span>
              <span className="rounded-full bg-emerald-400/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-200 border border-emerald-400/30">
                Telemetry Verified
              </span>
            </div>
            <h3 className="mt-3 text-3xl font-extrabold tracking-tight">
              {profile?.rankTitle || "Pool Rookie"}
            </h3>
            <p className="mt-1 text-sm text-cyan-100/90">
              Level {profile?.level || 1} Competitive Athlete
            </p>
          </div>

          <div className="rounded-2xl border border-white/15 bg-white/10 px-5 py-4 text-center backdrop-blur-xs">
            <Trophy size={28} className="mx-auto text-amber-300" />
            <p className="mt-2 text-2xl font-black">{profile?.totalXP?.toLocaleString() || 0}</p>
            <p className="text-xs text-cyan-100/80">Total XP</p>
          </div>
        </div>

        <div className="mt-8">
          <div className="mb-2 flex items-center justify-between text-xs font-medium text-cyan-100">
            <span>Level {profile?.level || 1} Progress</span>
            <span>
              {profile?.currentLevelXP || 0} / {profile?.nextLevelXP || 100} XP ({progressPercent}%)
            </span>
          </div>
          <div className="h-3.5 overflow-hidden rounded-full bg-black/25">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-300 to-emerald-300 transition-all duration-700 ease-out"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-cyan-100/70">
            {(profile?.nextLevelXP || 100) - (profile?.currentLevelXP || 0)} XP to reach Level {(profile?.level || 1) + 1}
          </p>
        </div>
      </section>

      {/* Aggregate Lifetime Stats */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: "Lifetime Distance",
            value: `${((profile?.totalDistanceMeters || 0) / 1000).toFixed(2)} km`,
            detail: `${(profile?.totalDistanceMeters || 0).toLocaleString()} meters total`,
            icon: Waves,
            tint: "bg-blue-50 text-blue-700",
            border: "border-blue-100",
          },
          {
            label: "Recorded Workouts",
            value: `${profile?.totalSessions || 0}`,
            detail: "Completed training sessions",
            icon: Target,
            tint: "bg-emerald-50 text-emerald-700",
            border: "border-emerald-100",
          },
          {
            label: "Cumulative Pool Time",
            value: `${Math.round((profile?.totalDurationSeconds || 0) / 60)} min`,
            detail: `${((profile?.totalDurationSeconds || 0) / 3600).toFixed(1)} training hours`,
            icon: Clock,
            tint: "bg-indigo-50 text-indigo-700",
            border: "border-indigo-100",
          },
          {
            label: "Unlocked Badges",
            value: `${profile?.badges?.length || 0} / 6`,
            detail: "Earned milestone achievements",
            icon: Award,
            tint: "bg-amber-50 text-amber-700",
            border: "border-amber-100",
          },
        ].map(({ label, value, detail, icon: Icon, tint, border }) => (
          <div key={label} className={`rounded-2xl border ${border} bg-white p-5 shadow-sm`}>
            <div className={`mb-3 inline-flex rounded-xl p-2.5 ${tint}`}>
              <Icon size={19} />
            </div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{label}</p>
            <p className="mt-1 text-2xl font-bold tracking-tight text-[#082F3A]">{value}</p>
            <p className="mt-1 text-xs text-slate-400">{detail}</p>
          </div>
        ))}
      </div>

      {/* Personal Records & Badges */}
      <div className="grid gap-6 xl:grid-cols-3">
        {/* Personal Records (PRs) */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm xl:col-span-1">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-amber-50 p-2.5 text-amber-700">
              <Trophy size={20} />
            </div>
            <div>
              <h3 className="font-bold text-[#082F3A]">Personal Records (PRs)</h3>
              <p className="text-xs text-slate-500">Peak metrics achieved across all workouts</p>
            </div>
          </div>

          <div className="mt-5 space-y-3">
            {[
              {
                label: "Longest Session Distance",
                val: `${profile?.personalRecords?.longestDistanceMeters || 0} m`,
                desc: "Highest single workout volume",
              },
              {
                label: "Peak Average Velocity",
                val: `${profile?.personalRecords?.maxVelocityMs ? `${profile.personalRecords.maxVelocityMs} m/s` : "—"}`,
                desc: "Fastest sustained session pace",
              },
              {
                label: "Best Bilateral Symmetry",
                val: `${profile?.personalRecords?.bestSymmetryScore ? `${profile.personalRecords.bestSymmetryScore}%` : "—"}`,
                desc: "Left/right arm acceleration balance",
              },
              {
                label: "Highest Stroke Cadence",
                val: `${profile?.personalRecords?.highestCadenceSPM ? `${profile.personalRecords.highestCadenceSPM} SPM` : "—"}`,
                desc: "Fastest arm turnover frequency",
              },
              {
                label: "Longest Duration",
                val: `${Math.round((profile?.personalRecords?.longestDurationSeconds || 0) / 60)} min`,
                desc: "Longest single continuous workout",
              },
            ].map((pr) => (
              <div key={pr.label} className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-semibold text-slate-700">{pr.label}</span>
                  <span className="text-sm font-bold text-[#0B5260]">{pr.val}</span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-400">{pr.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Milestone Badges Collection */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm xl:col-span-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-violet-50 p-2.5 text-violet-700">
                <Award size={20} />
              </div>
              <div>
                <h3 className="font-bold text-[#082F3A]">Milestone Badges</h3>
                <p className="text-xs text-slate-500">Autonomous awards unlocked through verified performance</p>
              </div>
            </div>
            <span className="text-xs font-semibold text-violet-700 bg-violet-50 px-2.5 py-1 rounded-full">
              {earnedBadgeMap.size} of 6 Unlocked
            </span>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
            {ALL_BADGES.map((badgeDef) => {
              const earned = earnedBadgeMap.get(badgeDef.badgeId);
              const Icon = badgeDef.icon;
              return (
                <div
                  key={badgeDef.badgeId}
                  className={`flex flex-col items-center justify-between rounded-xl border p-4 text-center transition ${
                    earned
                      ? "border-emerald-200 bg-emerald-50/40 shadow-xs"
                      : "border-dashed border-slate-200 bg-slate-50/50 opacity-60"
                  }`}
                >
                  <div
                    className={`mb-2.5 inline-flex rounded-2xl p-3 ${
                      earned ? badgeDef.bgTint : "bg-slate-200 text-slate-400"
                    }`}
                  >
                    <Icon size={24} />
                  </div>
                  <div>
                    <p className={`text-xs font-bold ${earned ? "text-slate-900" : "text-slate-600"}`}>
                      {badgeDef.name}
                    </p>
                    <p className="mt-1 text-[11px] leading-snug text-slate-500">
                      {badgeDef.description}
                    </p>
                  </div>
                  <div className="mt-3">
                    {earned ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                        Earned {new Date(earned.earnedAt).toLocaleDateString()}
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        Locked
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* System Note */}
      <div className="rounded-xl border border-teal-100 bg-teal-50/70 px-4 py-3 text-xs text-teal-800">
        <strong>Telemetry Gamification Engine:</strong> Progression levels, XP, and badges are evaluated automatically by the backend engine when sessions conclude. All milestones require genuine sensor telemetry and kinematics calculations.
      </div>
    </div>
  );
}
