import { useOutletContext } from "react-router-dom";
import {
  HeartPulse,
  Activity,
  Gauge,
  Waves,
  Droplets,
  Wind,
} from "lucide-react";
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
import { ChartZoomControls } from "../components/ChartZoomControls";
import { MetricCard } from "../components/MetricCard";
import { formatValue, formatCadenceVelocity } from "../lib/signalUtils";
import type { TelemetryContextType } from "../types/context";

export function Overview() {
  const {
    connected,
    swimmer1,
    leftIMU,
    rightIMU,
    processed,
    swimmer1History,
    swimmer2History,
    rawLeftHistory,
    rawRightHistory,
    strokeCount,
    turnCandidateCount,
    strokeRate,
    armTurnover,
    dynamicVelocity,
    strokeLengthCalibration,
    setStrokeLengthCalibration,
    chartWindowPoints,
    setChartWindowPoints,
    lastUpdated,
  } = useOutletContext<TelemetryContextType>();

  const swimmer1ChartData = swimmer1History.slice(-chartWindowPoints);
  
  // Dynamic fallback for bilateral chart when only one node is transmitting
  const swimmer2ChartData = swimmer2History.length
    ? swimmer2History.slice(-chartWindowPoints)
    : rawRightHistory.length
    ? rawRightHistory.slice(-chartWindowPoints).map((r) => ({
        time: new Date().toLocaleTimeString(),
        timestampMs: r.timestamp_ms,
        leftAccel: undefined,
        rightAccel: r.accel_magnitude_g,
      }))
    : rawLeftHistory.slice(-chartWindowPoints).map((l) => ({
        time: new Date().toLocaleTimeString(),
        timestampMs: l.timestamp_ms,
        leftAccel: l.accel_magnitude_g,
        rightAccel: undefined,
      }));

  const latestSwimmer2Point = swimmer2History[swimmer2History.length - 1];

  const hrValues = swimmer1ChartData.map((d) => d.hr).filter((v): v is number => typeof v === "number");
  const minHr = hrValues.length ? Math.floor(Math.min(...hrValues)) : 60;
  const maxHr = hrValues.length ? Math.ceil(Math.max(...hrValues)) : 140;
  const hrDomain = [Math.max(40, minHr - 5), Math.max(minHr + 10, maxHr + 5)];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionHeading
          eyebrow="Live performance workspace"
          title="Overview"
          description="A live snapshot of physiological telemetry and bilateral movement."
        />
        <div
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${
            connected
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              connected ? "bg-emerald-500" : "bg-rose-500"
            }`}
          />
          {connected ? "Backend connected" : "Backend disconnected"}
        </div>
      </div>

      {/* Top summary cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Heart Rate"
          value={swimmer1?.hr ?? "--"}
          unit="BPM"
          icon={HeartPulse}
          description="Swimmer 1 (Simulated)"
        />
        <MetricCard
          label="Blood Oxygen"
          value={swimmer1?.spo2 ?? "--"}
          unit="%"
          icon={Droplets}
          description="MAX30102 stream"
        />
        <MetricCard
          label="Stroke Cadence"
          value={strokeRate}
          unit="SPM"
          icon={Activity}
          description={armTurnover > 0 ? `${armTurnover} bilateral turnover` : "Cycle cadence (single-arm)"}
        />
        <MetricCard
          label="Sync Skew"
          value={formatValue(processed?.arrival_delta_ms, 2)}
          unit="ms"
          icon={Gauge}
          description="Pi arrival timestamp delta"
        />
      </div>

      {/* Main split: Swimmer 1 & Swimmer 2 side-by-side */}
      <section className="grid items-start gap-4 xl:grid-cols-[1.08fr_0.92fr]">
        {/* Swimmer 1 Card */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-teal-700">
              <HeartPulse size={15} /> Swimmer 01
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] tracking-normal text-slate-500">
                SIMULATED
              </span>
            </div>
            <span className="text-xs text-slate-400 font-mono">{lastUpdated}</span>
          </div>

          <div className="grid gap-0 md:grid-cols-[0.95fr_1.05fr]">
            <div className="p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500">Heart rate</p>
              <div className="mt-1 flex items-end gap-2">
                <span className="text-5xl font-semibold tracking-tight text-[#17343D]">
                  {swimmer1?.hr ?? "--"}
                </span>
                <span className="mb-1 text-sm text-slate-400">BPM</span>
              </div>
              <span className="mt-2 inline-flex rounded-full bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-800">
                {swimmer1?.status ?? "Awaiting telemetry"}
              </span>

              <div className="mt-4 grid grid-cols-2 gap-2">
                {[
                  { label: "Velocity", value: formatValue(swimmer1?.velocity), unit: "m/s" },
                  { label: "Fatigue", value: swimmer1 ? formatValue(swimmer1.fatigue * 100, 1) : "--", unit: "%" },
                  { label: "Distance", value: formatValue(swimmer1?.distance), unit: "m" },
                  { label: "Lap count", value: swimmer1?.lap ?? "--", unit: "" },
                ].map((metric) => (
                  <div key={metric.label} className="rounded-xl bg-gradient-to-br from-sky-50 to-indigo-50 px-3 py-2.5">
                    <p className="text-[11px] text-slate-500">{metric.label}</p>
                    <p className="mt-0.5 text-lg font-semibold text-[#17343D]">
                      {metric.value}
                      <span className="ml-1 text-xs font-normal text-slate-400">{metric.unit}</span>
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t border-slate-100 bg-gradient-to-br from-[#102F43] via-[#123B50] to-[#16485A] p-4 text-white md:border-l md:border-t-0">
              <div className="mb-2 flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-white">Heart-rate trend</p>
                  <p className="text-xs text-slate-300">Live BPM stream</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-teal-400/15 px-2 py-0.5 text-[11px] font-medium text-teal-200 ring-1 ring-teal-300/20">
                    Live
                  </span>
                  <ChartZoomControls
                    value={chartWindowPoints}
                    onChange={setChartWindowPoints}
                    dark
                  />
                </div>
              </div>

              <div className="h-[155px] w-full">
                {swimmer1ChartData.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={swimmer1ChartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                      <CartesianGrid stroke="#2A4B5E" vertical={false} strokeDasharray="3 3" />
                      <XAxis dataKey="time" tick={{ fill: "#B8CCD8", fontSize: 9 }} axisLine={false} tickLine={false} minTickGap={28} />
                      <YAxis domain={hrDomain} tick={{ fill: "#B8CCD8", fontSize: 10 }} axisLine={false} tickLine={false} width={32} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#0F2637",
                          borderColor: "#31566A",
                          borderRadius: "0.5rem",
                          fontSize: "12px",
                          color: "#fff",
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="hr"
                        name="Heart rate"
                        stroke="#2DD4BF"
                        strokeWidth={2.5}
                        dot={swimmer1ChartData.length <= 2 ? { r: 4, fill: "#2DD4BF" } : false}
                        isAnimationActive={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-500/50 text-xs text-slate-300">
                    Waiting for heart-rate samples
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 divide-x divide-slate-100 border-t border-slate-100">
            {[
              { label: "Blood oxygen", value: swimmer1?.spo2 ?? "--", unit: "%", icon: Droplets },
              { label: "Breathing rate", value: swimmer1?.br ?? "--", unit: "BPM", icon: Wind },
              { label: "Source mode", value: "Pi simulator", unit: "", icon: Waves },
            ].map((item) => (
              <div key={item.label} className="px-3 py-3">
                <p className="text-[11px] text-slate-500">{item.label}</p>
                <p className="mt-1 truncate text-base font-semibold text-[#17343D]">
                  {item.value}
                  <span className="ml-1 text-xs font-normal text-slate-400">{item.unit}</span>
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Swimmer 2 Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-teal-700">
                <Activity size={15} /> Swimmer 02
              </div>
              <h3 className="mt-1 text-lg font-semibold text-[#17343D]">Bilateral movement</h3>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">
              Dual MPU6050
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">Left/right sensor balance and synchronization.</p>

          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { label: "Stroke count", value: strokeCount, unit: "strokes", tint: "bg-rose-50 text-rose-800" },
              { label: "Cycle cadence", value: strokeRate, unit: armTurnover > 0 ? `SPM (${armTurnover} arm)` : "SPM", tint: "bg-violet-50 text-violet-800" },
              { label: "Turn candidates", value: turnCandidateCount, unit: "events", tint: "bg-amber-50 text-amber-800" },
              {
                label: "Dynamic velocity",
                value: dynamicVelocity > 0 ? dynamicVelocity.toFixed(2) : formatCadenceVelocity(strokeRate, strokeLengthCalibration),
                unit: "m/s (kinematic)",
                tint: "bg-sky-50 text-sky-800",
              },
            ].map((metric) => (
              <div key={metric.label} className={`rounded-xl ${metric.tint} px-3 py-2.5`}>
                <p className="text-[10px] font-medium opacity-70">{metric.label}</p>
                <p className="mt-1 text-lg font-semibold">
                  {metric.value}
                  <span className="ml-1 text-[10px] font-normal opacity-70">{metric.unit}</span>
                </p>
              </div>
            ))}
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-600">
            <label htmlFor="stroke-length-calibration" className="font-medium">
              Calibration: distance per stroke (m)
            </label>
            <input
              id="stroke-length-calibration"
              type="number"
              min="0.1"
              max="5"
              step="0.05"
              value={strokeLengthCalibration ?? ""}
              placeholder="Set (e.g. 1.2)"
              onChange={(e) =>
                setStrokeLengthCalibration(
                  e.target.value === "" ? null : Math.max(0.1, Number(e.target.value))
                )
              }
              className="w-24 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700"
            />
            <span className="text-[10px] text-slate-400">
              Dynamic intra-stroke kinematics: real-time IMU forward acceleration surge integration with baseline drift compensation.
            </span>
          </div>

          <div className="mt-2 flex flex-wrap gap-2 text-[10px]">
            <span
              className={`rounded-full px-2 py-1 ${
                latestSwimmer2Point?.strokeDetected
                  ? "bg-rose-100 text-rose-700 font-semibold"
                  : "bg-slate-100 text-slate-500"
              }`}
            >
              {latestSwimmer2Point?.strokeDetected ? "Stroke peak detected" : "Stroke detector active"}
            </span>
            <span
              className={`rounded-full px-2 py-1 ${
                latestSwimmer2Point?.turnCandidate
                  ? "bg-amber-100 text-amber-800 font-semibold"
                  : "bg-slate-100 text-slate-500"
              }`}
            >
              {latestSwimmer2Point?.turnCandidate ? "Turn candidate detected" : "Turn detector active"}
            </span>
          </div>

          {/* Left & Right Node Status */}
          <div className="mt-3 grid grid-cols-2 gap-2">
            {[
              { label: "Left", data: leftIMU, border: "border-teal-500", soft: "bg-teal-50", color: "text-teal-700" },
              { label: "Right", data: rightIMU, border: "border-blue-500", soft: "bg-blue-50", color: "text-blue-700" },
            ].map(({ label, data, border, soft, color }) => (
              <div
                key={label}
                className={`rounded-xl border border-slate-200 border-t-2 ${border} bg-gradient-to-br from-slate-50 to-sky-50 p-3`}
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-[#17343D]">{label} sensor</p>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-mono ${soft} ${color}`}>
                    {data ? `#${data.seq}` : "Waiting"}
                  </span>
                </div>
                <p className="mt-2 text-2xl font-semibold text-[#17343D]">
                  {formatValue(data?.accel_magnitude_g, 3)}{" "}
                  <span className="text-xs font-normal text-slate-400">g</span>
                </p>
                <p className="mt-1 truncate text-[11px] text-slate-400">
                  {data?.node_id ? `Node: ${data.node_id}` : "Node awaiting connection"}
                </p>
              </div>
            ))}
          </div>

          {/* Bilateral Symmetries */}
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              {
                label: "Accel. symmetry",
                value: processed
                  ? formatValue(
                      processed.accel_symmetry_ratio > 1
                        ? processed.accel_symmetry_ratio
                        : processed.accel_symmetry_ratio * 100,
                      1
                    )
                  : "--",
                unit: "%",
              },
              {
                label: "Gyro symmetry",
                value: processed
                  ? formatValue(
                      processed.gyro_symmetry_ratio > 1
                        ? processed.gyro_symmetry_ratio
                        : processed.gyro_symmetry_ratio * 100,
                      1
                    )
                  : "--",
                unit: "%",
              },
              { label: "Accel. difference", value: formatValue(processed?.accel_magnitude_difference_g, 3), unit: "g" },
              { label: "Sync delta", value: formatValue(processed?.arrival_delta_ms, 2), unit: "ms" },
            ].map((metric) => (
              <div key={metric.label} className="rounded-lg bg-gradient-to-br from-violet-50 to-blue-50 px-2.5 py-2">
                <p className="text-[10px] leading-tight text-slate-500">{metric.label}</p>
                <p className="mt-1 text-base font-semibold text-[#17343D]">
                  {metric.value}
                  <span className="ml-1 text-[10px] font-normal text-slate-400">{metric.unit}</span>
                </p>
              </div>
            ))}
          </div>

          {/* Bilateral Acceleration Chart */}
          <div className="mt-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-[#17343D]">Acceleration comparison</p>
              <div className="flex items-center gap-2">
                <p className="text-[11px] text-slate-400">Magnitude · g</p>
                <ChartZoomControls value={chartWindowPoints} onChange={setChartWindowPoints} />
              </div>
            </div>
            <div className="h-[150px]">
              {swimmer2History.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={swimmer2ChartData} margin={{ top: 4, right: 5, left: -22, bottom: 0 }}>
                    <CartesianGrid stroke="#E8EEF1" vertical={false} />
                    <XAxis dataKey="time" tick={{ fill: "#71818B", fontSize: 9 }} axisLine={false} tickLine={false} minTickGap={28} />
                    <YAxis tick={{ fill: "#71818B", fontSize: 10 }} axisLine={false} tickLine={false} />
                    <Tooltip />
                    <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} />
                    <Line type="monotone" dataKey="leftAccel" name="Left" stroke="#0F8B83" strokeWidth={2} dot={false} isAnimationActive={false} />
                    <Line type="monotone" dataKey="rightAccel" name="Right" stroke="#4779C7" strokeWidth={2} dot={false} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">
                  Waiting for paired bilateral telemetry
                </div>
              )}
            </div>
          </div>

          <div className="mt-2 grid grid-cols-2 gap-2 border-t border-slate-100 pt-2 text-xs text-slate-500 font-mono">
            <div>Left seq: <span className="font-semibold text-[#17343D]">{leftIMU?.seq ?? "--"}</span></div>
            <div>Right seq: <span className="font-semibold text-[#17343D]">{rightIMU?.seq ?? "--"}</span></div>
          </div>
        </div>
      </section>
    </div>
  );
}
