import React from "react";
import type { LucideIcon } from "lucide-react";

export function MetricCard({
  label,
  value,
  unit,
  icon: Icon,
  description,
}: {
  label: string;
  value: string | number;
  unit: string;
  icon: LucideIcon | React.ElementType;
  description?: string;
}) {
  const palette = label.toLowerCase().includes("heart")
    ? { shell: "border-rose-100 bg-rose-50/60 hover:border-rose-200", icon: "bg-rose-100 text-rose-700", dot: "bg-rose-400", value: "text-rose-950" }
    : label.toLowerCase().includes("oxygen")
    ? { shell: "border-sky-100 bg-sky-50/60 hover:border-sky-200", icon: "bg-sky-100 text-sky-700", dot: "bg-sky-400", value: "text-sky-950" }
    : label.toLowerCase().includes("breath")
    ? { shell: "border-violet-100 bg-violet-50/60 hover:border-violet-200", icon: "bg-violet-100 text-violet-700", dot: "bg-violet-400", value: "text-violet-950" }
    : label.toLowerCase().includes("velocity")
    ? { shell: "border-blue-100 bg-blue-50/60 hover:border-blue-200", icon: "bg-blue-100 text-blue-700", dot: "bg-blue-400", value: "text-blue-950" }
    : label.toLowerCase().includes("fatigue")
    ? { shell: "border-amber-100 bg-amber-50/70 hover:border-amber-200", icon: "bg-amber-100 text-amber-700", dot: "bg-amber-400", value: "text-amber-950" }
    : label.toLowerCase().includes("distance")
    ? { shell: "border-emerald-100 bg-emerald-50/60 hover:border-emerald-200", icon: "bg-emerald-100 text-emerald-700", dot: "bg-emerald-400", value: "text-emerald-950" }
    : label.toLowerCase().includes("sync")
    ? { shell: "border-indigo-100 bg-indigo-50/60 hover:border-indigo-200", icon: "bg-indigo-100 text-indigo-700", dot: "bg-indigo-400", value: "text-indigo-950" }
    : { shell: "border-teal-100 bg-teal-50/60 hover:border-teal-200", icon: "bg-teal-100 text-teal-700", dot: "bg-teal-400", value: "text-teal-950" };

  return (
    <div className={`group rounded-2xl border p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${palette.shell}`}>
      <div className="mb-4 flex items-center justify-between">
        <div className={`rounded-xl p-2.5 ${palette.icon}`}>
          <Icon size={19} strokeWidth={1.9} />
        </div>
        <span className={`h-1.5 w-1.5 rounded-full opacity-80 ${palette.dot}`} />
      </div>

      <p className="text-sm text-slate-500">{label}</p>

      <div className="mt-1 flex items-baseline gap-1.5">
        <span className={`text-2xl font-semibold tracking-tight ${palette.value}`}>
          {value}
        </span>
        <span className="text-xs text-slate-500">{unit}</span>
      </div>

      {description && (
        <p className="mt-2 text-xs text-slate-400">{description}</p>
      )}
    </div>
  );
}
