import { useOutletContext } from "react-router-dom";
import { HeartPulse, Gauge, Activity, Timer } from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { SectionHeading } from "../components/SectionHeading";
import { MetricCard } from "../components/MetricCard";
import { ChartZoomControls } from "../components/ChartZoomControls";
import { formatValue } from "../lib/signalUtils";
import type { TelemetryContextType } from "../types/context";

export function Analytics() {
  const {
    swimmer1,
    processed,
    swimmer1History,
    swimmer2History,
    dynamicVelocity,
    chartWindowPoints,
    setChartWindowPoints,
  } = useOutletContext<TelemetryContextType>();

  const swimmer1ChartData = swimmer1History.slice(-chartWindowPoints);
  const swimmer2ChartData = swimmer2History.slice(-chartWindowPoints);

  const bilateralValues = swimmer2History.flatMap((point) =>
    [point.leftAccel, point.rightAccel].filter(
      (value): value is number => value !== undefined && Number.isFinite(value)
    )
  );
  const bilateralMin = bilateralValues.length ? Math.min(...bilateralValues) : 0.98;
  const bilateralMax = bilateralValues.length ? Math.max(...bilateralValues) : 1.02;
  const bilateralSpan = Math.max(bilateralMax - bilateralMin, 0.02);
  const bilateralPadding = bilateralSpan * 0.35;

  const renderCompactChart = (
    title: string,
    description: string,
    dataKey: "hr" | "velocity" | "fatigue",
    label: string,
    color: string,
    unit: string,
    domain?: [number | "auto", number | "auto"]
  ) => {
    const dark = dataKey === "velocity";
    return (
      <section
        className={`min-w-0 rounded-2xl border ${
          dark
            ? "border-[#21465B] border-t-2 border-t-blue-400 bg-gradient-to-br from-[#102C40] to-[#173F55]"
            : "border-slate-200/80 border-t-2 border-t-teal-200 bg-gradient-to-br from-white to-teal-50/30"
        } p-4 shadow-sm`}
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <h3 className={`text-sm font-semibold ${dark ? "text-white" : "text-[#082F3A]"}`}>
              {title}
            </h3>
            <p className={`mt-0.5 text-xs ${dark ? "text-slate-300" : "text-slate-500"}`}>
              {description}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <span
              className={`rounded-lg px-2 py-0.5 text-[11px] ${
                dark ? "bg-white/10 text-blue-200" : "bg-slate-100 text-slate-600"
              }`}
            >
              {unit}
            </span>
            <ChartZoomControls
              value={chartWindowPoints}
              onChange={setChartWindowPoints}
              dark={dark}
            />
          </div>
        </div>

        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={swimmer1ChartData} margin={{ top: 6, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid stroke={dark ? "#31566A" : "#E8EEF0"} strokeDasharray="3 4" />
              <XAxis
                dataKey="time"
                minTickGap={42}
                tick={{ fill: dark ? "#B8CCD8" : "#71818B", fontSize: 10 }}
                tickLine={false}
                axisLine={{ stroke: dark ? "#36566B" : "#DCE5E9" }}
              />
              <YAxis
                domain={domain ?? ["auto", "auto"]}
                width={38}
                tick={{ fill: dark ? "#B8CCD8" : "#71818B", fontSize: 10 }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip />
              <Line
                type="monotone"
                dataKey={dataKey}
                name={label}
                stroke={color}
                strokeWidth={2.5}
                dot={swimmer1ChartData.length <= 2 ? { r: 4, fill: color } : false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>
    );
  };

  return (
    <div className="space-y-5">
      <SectionHeading
        eyebrow="Performance intelligence"
        title="Analytics"
        description="Explore live telemetry trends and bilateral movement indicators. Each signal uses its own scale for readability."
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Heart rate"
          value={swimmer1?.hr ?? "--"}
          unit="BPM"
          icon={HeartPulse}
          description="Swimmer 1 current BPM"
        />
        <MetricCard
          label="Dynamic Velocity"
          value={dynamicVelocity ? dynamicVelocity.toFixed(2) : formatValue(swimmer1?.velocity)}
          unit="m/s"
          icon={Gauge}
          description="Kinematic intra-stroke velocity"
        />
        <MetricCard
          label="Acceleration symmetry"
          value={
            processed
              ? formatValue(
                  processed.accel_symmetry_ratio > 1
                    ? processed.accel_symmetry_ratio
                    : processed.accel_symmetry_ratio * 100,
                  1
                )
              : "--"
          }
          unit="%"
          icon={Activity}
          description="Left vs right balance"
        />
        <MetricCard
          label="Sync delta"
          value={formatValue(processed?.arrival_delta_ms, 2)}
          unit="ms"
          icon={Timer}
          description="Pi arrival clock skew"
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        {renderCompactChart("Heart-rate trend", "Swimmer 1 · live BPM samples", "hr", "Heart rate", "#0D9488", "BPM", [60, 190])}
        {renderCompactChart("Velocity trend", "Dynamic intra-stroke speed over time", "velocity", "Velocity", "#38BDF8", "m/s", [0, "auto"])}
        {renderCompactChart("Fatigue trend", "Fatigue accumulation indicator", "fatigue", "Fatigue", "#D97706", "%", [0, 100])}

        {/* Bilateral Acceleration Chart */}
        <section className="min-w-0 rounded-2xl border border-[#21465B] border-t-2 border-t-blue-400 bg-gradient-to-br from-[#102C40] to-[#173F55] p-4 shadow-sm">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-white">Bilateral acceleration</h3>
              <p className="mt-0.5 text-xs text-slate-300">Left/right magnitudes · zoomed scale</p>
            </div>
            <div className="flex flex-col items-end gap-1.5">
              <span className="rounded-lg bg-white/10 px-2 py-0.5 text-[11px] text-blue-200">g</span>
              <ChartZoomControls
                value={chartWindowPoints}
                onChange={setChartWindowPoints}
                dark
              />
            </div>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={swimmer2ChartData} margin={{ top: 6, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="#31566A" strokeDasharray="3 4" />
                <XAxis
                  dataKey="time"
                  minTickGap={42}
                  tick={{ fill: "#B8CCD8", fontSize: 10 }}
                  tickLine={false}
                  axisLine={{ stroke: "#36566B" }}
                />
                <YAxis
                  domain={[bilateralMin - bilateralPadding, bilateralMax + bilateralPadding]}
                  width={44}
                  tick={{ fill: "#B8CCD8", fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#102C40",
                    border: "1px solid #31566A",
                    borderRadius: 10,
                    color: "#E8F3F8",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11, color: "#D4E4EC" }} />
                <Line
                  type="monotone"
                  dataKey="leftAccel"
                  name="Left arm"
                  stroke="#2DD4BF"
                  strokeWidth={2.4}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="rightAccel"
                  name="Right arm"
                  stroke="#60A5FA"
                  strokeWidth={2.4}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <p className="mt-1 text-[11px] text-amber-300">
            Axis is zoomed to highlight small differences; compare absolute values with care.
          </p>
          <p className="mt-0.5 text-[10px] text-slate-400">
            Stroke detection uses peak heuristics. Turn count is gyro-burst candidate events pending ML validation.
          </p>
        </section>
      </div>
    </div>
  );
}
