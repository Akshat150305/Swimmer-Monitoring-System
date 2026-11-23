import { ALL_CHART_POINTS } from "../lib/signalUtils";

export function ChartZoomControls({
  value,
  onChange,
  dark = false,
}: {
  value: number;
  onChange: (value: number) => void;
  dark?: boolean;
}) {
  const windows = [15, 30, 60, 120, 300, ALL_CHART_POINTS];
  const current = windows.indexOf(value);
  const shell = dark ? "border-white/15 bg-white/5" : "border-slate-200 bg-slate-50";
  const text = dark ? "text-slate-300 hover:bg-white/10" : "text-slate-500 hover:text-teal-700";
  const active = dark ? "bg-white/15 text-white" : "bg-white text-teal-800 shadow-sm";

  return (
    <div className={`inline-flex items-center gap-1 rounded-lg border px-1 py-0.5 ${shell}`} aria-label="Chart sample window">
      <button
        type="button"
        onClick={() => onChange(windows[Math.min(windows.length - 1, current + 1)])}
        disabled={current >= windows.length - 1}
        title="Zoom out"
        className={`rounded px-1.5 py-0.5 text-xs disabled:opacity-30 ${text}`}
      >
        −
      </button>
      <select
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className={`max-w-[92px] rounded bg-transparent px-1 py-0.5 text-[10px] ${dark ? "text-slate-100" : "text-slate-700"}`}
        aria-label="Select visible chart samples"
      >
        {windows.map((w) => (
          <option key={w} value={w} className="text-slate-900 bg-white">
            {w === ALL_CHART_POINTS ? "All" : `${w} samples`}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={() => onChange(windows[Math.max(0, current - 1)])}
        disabled={current <= 0}
        title="Zoom in"
        className={`rounded px-1.5 py-0.5 text-xs disabled:opacity-30 ${text}`}
      >
        +
      </button>
      <button
        type="button"
        onClick={() => onChange(ALL_CHART_POINTS)}
        title="Show all samples"
        className={`rounded px-1.5 py-0.5 text-[10px] ${value === ALL_CHART_POINTS ? active : text}`}
      >
        All
      </button>
    </div>
  );
}
