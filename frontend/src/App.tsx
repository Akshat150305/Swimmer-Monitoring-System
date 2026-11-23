
import { useEffect, useRef, useState } from "react";
import {
  Activity,
  Waves,
  LayoutDashboard,
  Users,
  ChartLine,
  History,
  Settings,
  HeartPulse,
  Gauge,
  Wind,
  Droplets,
  Bell,
  Search,
  Wifi,
  WifiOff,
  Radio,
  Menu,
  X,
  ChevronRight,
  Timer,
  Footprints,
  Database,
  ShieldCheck,
  CircleHelp,
  RefreshCw,
  Trophy,
  Star,
  Flame,
  Award,
  Target,
  Zap,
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

import { socket } from "./services/socket";

import type {
  Swimmer1Data,
  Swimmer2IMUData,
  Swimmer2ProcessedData,
} from "./types/telemetry";

type Page =
  | "Overview"
  | "Swimmers"
  | "Analytics"
  | "Session History"
  | "Gamification"
  | "Settings";

interface TelemetryEvent {
  swimmerId: number;
  dataType: string;
  topic: string;
  receivedAt: string;
  data: Record<string, any>;
}

interface ChartPoint {
  time: string;
  hr?: number;
  velocity?: number;
  fatigue?: number;
  leftAccel?: number;
  rightAccel?: number;
  leftGyro?: number;
  rightGyro?: number;
  timestampMs?: number;
  strokeDetected?: boolean;
  turnCandidate?: boolean;
  leftAx?: number; leftAy?: number; leftAz?: number; leftGx?: number; leftGy?: number; leftGz?: number;
  rightAx?: number; rightAy?: number; rightAz?: number; rightGx?: number; rightGy?: number; rightGz?: number;
}

const MAX_HISTORY = 1200;
const ALL_CHART_POINTS = MAX_HISTORY;

const navigation = [
  { name: "Overview" as Page, icon: LayoutDashboard },
  { name: "Swimmers" as Page, icon: Users },
  { name: "Analytics" as Page, icon: ChartLine },
  { name: "Session History" as Page, icon: History },
  { name: "Gamification" as Page, icon: Trophy },
  { name: "Settings" as Page, icon: Settings },
];

function formatValue(value: number | undefined, digits = 2) {
  return value === undefined || !Number.isFinite(value)
    ? "--"
    : value.toFixed(digits);
}

function MetricCard({
  label,
  value,
  unit,
  icon: Icon,
  description,
}: {
  label: string;
  value: string | number;
  unit: string;
  icon: React.ElementType;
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

function SectionHeading({
  eyebrow,
  title,
  description,
}: {
  eyebrow?: string;
  title: string;
  description: string;
}) {
  return (
    <div>
      {eyebrow && (
        <p className="mb-1 text-xs font-semibold uppercase tracking-[0.16em] text-teal-700">
          {eyebrow}
        </p>
      )}
      <h2 className="text-2xl font-semibold tracking-tight text-[#082F3A]">
        {title}
      </h2>
      <p className="mt-1 text-sm text-slate-500">{description}</p>
    </div>
  );
}

function ChartPanel({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm md:p-6">
      <div className="mb-5">
        <h3 className="font-semibold text-[#082F3A]">{title}</h3>
        <p className="mt-1 text-sm text-slate-500">{description}</p>
      </div>
      <div className="h-72 w-full">{children}</div>
    </section>
  );
}

function ChartZoomControls({ value, onChange, dark = false }: { value: number; onChange: (value: number) => void; dark?: boolean }) {
  const windows = [15, 30, 60, 120, 300, ALL_CHART_POINTS];
  const current = windows.indexOf(value);
  const shell = dark ? "border-white/15 bg-white/5" : "border-slate-200 bg-slate-50";
  const text = dark ? "text-slate-300 hover:bg-white/10" : "text-slate-500 hover:text-teal-700";
  const active = dark ? "bg-white/15 text-white" : "bg-white text-teal-800 shadow-sm";
  const label = value === ALL_CHART_POINTS ? "All" : `Last ${value}`;
  return (
    <div className={`inline-flex items-center gap-1 rounded-lg border px-1 py-0.5 ${shell}`} aria-label="Chart sample window">
      <button onClick={() => onChange(windows[Math.min(windows.length - 1, current + 1)])} disabled={current >= windows.length - 1} title="Zoom out" className={`rounded px-1.5 py-0.5 text-xs disabled:opacity-30 ${text}`}>−</button>
      <select value={value} onChange={(e) => onChange(Number(e.target.value))} className={`max-w-[92px] rounded bg-transparent px-1 py-0.5 text-[10px] ${dark ? "text-slate-100" : "text-slate-700"}`} aria-label="Select visible chart samples">
        {windows.map((w) => <option key={w} value={w}>{w === ALL_CHART_POINTS ? "All" : `${w} samples`}</option>)}
      </select>
      <button onClick={() => onChange(windows[Math.max(0, current - 1)])} disabled={current <= 0} title="Zoom in" className={`rounded px-1.5 py-0.5 text-xs disabled:opacity-30 ${text}`}>+</button>
      <button onClick={() => onChange(ALL_CHART_POINTS)} title="Show all samples" className={`rounded px-1.5 py-0.5 text-[10px] ${value === ALL_CHART_POINTS ? active : text}`}>All</button>
    </div>
  );
}

function App() {
  const [connected, setConnected] = useState(socket.connected);
  const [activePage, setActivePage] = useState<Page>("Overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [swimmer1, setSwimmer1] = useState<Swimmer1Data | null>(null);
  const [leftIMU, setLeftIMU] = useState<Swimmer2IMUData | null>(null);
  const [rightIMU, setRightIMU] = useState<Swimmer2IMUData | null>(null);

  const [processed, setProcessed] =
    useState<Swimmer2ProcessedData | null>(null);

  const [swimmer1History, setSwimmer1History] = useState<ChartPoint[]>([]);
  const [swimmer2History, setSwimmer2History] = useState<ChartPoint[]>([]);
  const [rawLeftHistory, setRawLeftHistory] = useState<Swimmer2IMUData[]>([]);
  const [rawRightHistory, setRawRightHistory] = useState<Swimmer2IMUData[]>([]);
  const [detectionEvents, setDetectionEvents] = useState<{ type: string; time: string; timestampMs: number; signal: string; value: number; threshold: string }[]>([]);
  const [strokeCount, setStrokeCount] = useState(0);
  const [turnCandidateCount, setTurnCandidateCount] = useState(0);
  const [strokeRate, setStrokeRate] = useState(0);
  const [strokeLengthCalibration, setStrokeLengthCalibration] = useState<number | null>(null);
  const [chartWindowPoints, setChartWindowPoints] = useState(120);
  const strokeSamplesRef = useRef<{ timestampMs: number; accel: number; gyro: number }[]>([]);
  const strokeTimestampsRef = useRef<number[]>([]);
  const lastStrokeTimestampRef = useRef(0);
  const lastTurnTimestampRef = useRef(0);
  const strokeCountRef = useRef(0);
  const turnCandidateCountRef = useRef(0);

  const swimmer1ChartData = swimmer1History.slice(-chartWindowPoints);
  const swimmer2ChartData = swimmer2History.slice(-chartWindowPoints);
  const latestSwimmer2Point = swimmer2History[swimmer2History.length - 1];

  const [lastUpdated, setLastUpdated] = useState("--");

  useEffect(() => {
    const handleConnect = () => setConnected(true);
    const handleDisconnect = () => setConnected(false);

    const handleTelemetry = (event: TelemetryEvent) => {
      const time = new Date(event.receivedAt).toLocaleTimeString();

      setLastUpdated(time);

      if (event.dataType === "simulated") {
        const data = event.data as unknown as Swimmer1Data;

        setSwimmer1(data);

        setSwimmer1History((previous) =>
          [
            ...previous,
            {
              time,
              hr: data.hr,
              velocity: data.velocity,
              fatigue: data.fatigue * 100,
            },
          ].slice(-MAX_HISTORY)
        );
      }

      if (event.dataType === "left_imu") {
        const raw = event.data as unknown as Swimmer2IMUData;
        setLeftIMU(raw);
        setRawLeftHistory((prev) => [...prev, raw].slice(-MAX_HISTORY));
      }

      if (event.dataType === "right_imu") {
        const raw = event.data as unknown as Swimmer2IMUData;
        setRightIMU(raw);
        setRawRightHistory((prev) => [...prev, raw].slice(-MAX_HISTORY));
      }

      if (event.dataType === "bilateral_processed") {
        const data = event.data as unknown as Swimmer2ProcessedData;

        setProcessed(data);

        const timestampMs = Number(data.left_timestamp_ms || Date.now());
        const sample = {
          timestampMs,
          accel: Number(data.left_accel_magnitude_g),
          gyro: Number(data.mean_gyro_magnitude_dps),
        };
        const samples = [...strokeSamplesRef.current, sample].slice(-18);
        strokeSamplesRef.current = samples;

        let strokeDetected = false;
        // Peak-based stroke heuristic: local acceleration peak above recent baseline + 0.07 g,
        // with a 450 ms refractory period. Tune after reviewing recorded swimming data.
        if (samples.length >= 6) {
          const baselineSamples = samples.slice(0, -3).map((x) => x.accel).filter(Number.isFinite);
          const baseline = baselineSamples.length ? baselineSamples.reduce((a, b) => a + b, 0) / baselineSamples.length : 1;
          const [prev, peak, next] = samples.slice(-3);
          if (peak.accel > baseline + 0.07 && peak.accel > prev.accel && peak.accel >= next.accel && peak.timestampMs - lastStrokeTimestampRef.current >= 450) {
            strokeDetected = true;
            lastStrokeTimestampRef.current = peak.timestampMs;
            strokeCountRef.current += 1;
            setStrokeCount(strokeCountRef.current);
            strokeTimestampsRef.current = [...strokeTimestampsRef.current, peak.timestampMs].filter((t) => peak.timestampMs - t <= 60000);
            setStrokeRate(strokeTimestampsRef.current.length);
            setDetectionEvents((prev) => [{ type: "Stroke candidate", time: new Date(peak.timestampMs).toLocaleTimeString(), timestampMs: peak.timestampMs, signal: "Acceleration magnitude", value: peak.accel, threshold: `baseline + 0.07 g; debounce 450 ms` }, ...prev].slice(0, 100));
          }
        }

        // Turn candidates are gyro bursts, not confirmed turns. A 12-second cooldown
        // prevents one maneuver from producing repeated candidate counts.
        const turnCandidate = sample.gyro >= 180 && timestampMs - lastTurnTimestampRef.current >= 12000;
        if (turnCandidate) {
          lastTurnTimestampRef.current = timestampMs;
          turnCandidateCountRef.current += 1;
          setTurnCandidateCount(turnCandidateCountRef.current);
          setDetectionEvents((prev) => [{ type: "Turn candidate", time: new Date(timestampMs).toLocaleTimeString(), timestampMs, signal: "Mean gyro magnitude", value: sample.gyro, threshold: `≥180 dps; cooldown 12 s` }, ...prev].slice(0, 100));
        }

        setSwimmer2History((previous) =>
          [
            ...previous,
            {
              time,
              timestampMs,
              leftAccel: data.left_accel_magnitude_g,
              rightAccel: data.right_accel_magnitude_g,
              leftGyro: data.left_gyro_magnitude_dps,
              rightGyro: data.right_gyro_magnitude_dps,
              strokeDetected,
              turnCandidate,
            },
          ].slice(-MAX_HISTORY)
        );
      }
    };

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("swimmer:data", handleTelemetry);

    setConnected(socket.connected);

    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("swimmer:data", handleTelemetry);
    };
  }, []);

  const navigate = (page: Page) => {
    setActivePage(page);
    setMobileMenuOpen(false);
  };

  const statusClass = connected
    ? "bg-teal-50 text-teal-800"
    : "bg-red-50 text-red-700";

  const swimmer1Metrics = [
    {
      label: "Heart Rate",
      value: swimmer1?.hr ?? "--",
      unit: "BPM",
      icon: HeartPulse,
    },
    {
      label: "Blood Oxygen",
      value: swimmer1?.spo2 ?? "--",
      unit: "%",
      icon: Droplets,
    },
    {
      label: "Breathing Rate",
      value: swimmer1?.br ?? "--",
      unit: "BPM",
      icon: Wind,
    },
    {
      label: "Velocity",
      value: formatValue(swimmer1?.velocity),
      unit: "m/s",
      icon: Gauge,
    },
    {
      label: "Fatigue",
      value: swimmer1
        ? formatValue(swimmer1.fatigue * 100, 1)
        : "--",
      unit: "%",
      icon: Activity,
    },
    {
      label: "Distance",
      value: formatValue(swimmer1?.distance),
      unit: "m",
      icon: Waves,
    },
  ];

  const renderOverview = () => (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionHeading
          eyebrow="Live performance workspace"
          title="Overview"
          description="A live snapshot of physiological telemetry and bilateral movement."
        />
        <div className={`inline-flex items-center gap-2 rounded-full border px-3 py-2 text-xs font-semibold ${connected ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-700"}`}>
          <span className={`h-2 w-2 rounded-full ${connected ? "bg-emerald-500" : "bg-rose-500"}`} />
          {connected ? "Backend connected" : "Backend disconnected"}
        </div>
      </div>


      {/* Compact workspace: physiology and bilateral movement side by side */}
      <section className="grid items-start gap-4 xl:grid-cols-[1.08fr_0.92fr]">
        {/* Swimmer 1 */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-teal-700">
              <HeartPulse size={15} /> Swimmer 01
              <span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] tracking-normal text-slate-500">SIMULATED</span>
            </div>
            <span className="text-xs text-slate-400">{lastUpdated}</span>
          </div>
          <div className="grid gap-0 md:grid-cols-[0.95fr_1.05fr]">
            <div className="p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500">Heart rate</p>
              <div className="mt-1 flex items-end gap-2">
                <span className="text-5xl font-semibold tracking-tight text-[#17343D]">{swimmer1?.hr ?? "--"}</span>
                <span className="mb-1 text-sm text-slate-400">BPM</span>
              </div>
              <span className="mt-2 inline-flex rounded-full bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-800">{swimmer1?.status ?? "Awaiting telemetry"}</span>
              <div className="mt-4 grid grid-cols-2 gap-2">
                {[
                  { label: "Velocity", value: formatValue(swimmer1?.velocity), unit: "m/s" },
                  { label: "Fatigue", value: swimmer1 ? formatValue(swimmer1.fatigue * 100, 1) : "--", unit: "%" },
                  { label: "Distance", value: formatValue(swimmer1?.distance), unit: "m" },
                  { label: "Lap", value: swimmer1?.lap ?? "--", unit: "" },
                ].map((metric) => (
                  <div key={metric.label} className="rounded-xl bg-gradient-to-br from-sky-50 to-indigo-50 px-3 py-2.5">
                    <p className="text-[11px] text-slate-500">{metric.label}</p>
                    <p className="mt-0.5 text-lg font-semibold text-[#17343D]">{metric.value}<span className="ml-1 text-xs font-normal text-slate-400">{metric.unit}</span></p>
                  </div>
                ))}
              </div>
            </div>
            <div className="border-t border-slate-100 bg-gradient-to-br from-[#102F43] via-[#123B50] to-[#16485A] p-4 text-white md:border-l md:border-t-0">
              <div className="mb-2 flex items-center justify-between">
                <div><p className="text-sm font-semibold text-white">Heart-rate trend</p><p className="text-xs text-slate-300">Recent samples</p></div>
                <div className="flex items-center gap-2"><span className="rounded-md bg-teal-400/15 px-2 py-1 text-xs font-medium text-teal-200 ring-1 ring-teal-300/20">Live</span><ChartZoomControls value={chartWindowPoints} onChange={setChartWindowPoints} dark /></div>
              </div>
              <div className="h-[155px] w-full">
                {swimmer1History.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={swimmer1ChartData} margin={{ top: 5, right: 6, left: -24, bottom: 0 }}>
                      <CartesianGrid stroke="#31566A" vertical={false} />
                      <XAxis dataKey="time" tick={{ fill: "#B8CCD8", fontSize: 9 }} axisLine={false} tickLine={false} minTickGap={28} />
                      <YAxis tick={{ fill: "#B8CCD8", fontSize: 10 }} axisLine={false} tickLine={false} />
                      <Tooltip />
                      <Line type="monotone" dataKey="hr" name="Heart rate" stroke="#0F8B83" strokeWidth={2.5} dot={false} isAnimationActive={false} />
                    </LineChart>
                  </ResponsiveContainer>
                ) : <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-500/50 text-xs text-slate-300">Waiting for heart-rate samples</div>}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-3 divide-x divide-slate-100 border-t border-slate-100">
            {[
              { label: "Blood oxygen", value: swimmer1?.spo2 ?? "--", unit: "%" },
              { label: "Breathing rate", value: swimmer1?.br ?? "--", unit: "BPM" },
              { label: "Source", value: "ESP simulation", unit: "" },
            ].map((item) => <div key={item.label} className="px-3 py-3"><p className="text-[11px] text-slate-500">{item.label}</p><p className="mt-1 truncate text-base font-semibold text-[#17343D]">{item.value}<span className="ml-1 text-xs font-normal text-slate-400">{item.unit}</span></p></div>)}
          </div>
        </div>


        {/* Swimmer 2 */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <div><div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-teal-700"><Activity size={15} /> Swimmer 02</div><h3 className="mt-1 text-lg font-semibold text-[#17343D]">Bilateral movement</h3></div>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">Dual IMU</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">Left/right sensor balance and synchronization.</p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { label: "Stroke count", value: strokeCount, unit: "strokes", tint: "bg-rose-50 text-rose-800" },
              { label: "Stroke rate", value: strokeRate, unit: "SPM", tint: "bg-violet-50 text-violet-800" },
              { label: "Turn candidates", value: turnCandidateCount, unit: "events", tint: "bg-amber-50 text-amber-800" },
              { label: "Estimated velocity", value: strokeLengthCalibration ? formatValue(strokeRate * strokeLengthCalibration / 60, 2) : "Calibrate", unit: strokeLengthCalibration ? "m/s" : "first", tint: "bg-sky-50 text-sky-800" },
            ].map((metric) => (
              <div key={metric.label} className={`rounded-xl ${metric.tint} px-3 py-2.5`}>
                <p className="text-[10px] font-medium opacity-70">{metric.label}</p>
                <p className="mt-1 text-lg font-semibold">{metric.value}<span className="ml-1 text-[10px] font-normal opacity-70">{metric.unit}</span></p>
              </div>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-600">
            <label htmlFor="stroke-length-calibration" className="font-medium">Calibration: distance per detected stroke (m)</label>
            <input id="stroke-length-calibration" type="number" min="0.1" max="5" step="0.05" value={strokeLengthCalibration ?? ""} placeholder="Set value" onChange={(e) => setStrokeLengthCalibration(e.target.value === "" ? null : Math.max(0.1, Number(e.target.value)))} className="w-24 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700" />
            <span className="text-[10px] text-slate-500">Velocity is cadence × calibration; not direct IMU speed.</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-2 text-[10px]">
            <span className={`rounded-full px-2 py-1 ${latestSwimmer2Point?.strokeDetected ? "bg-rose-100 text-rose-700" : "bg-slate-100 text-slate-500"}`}>{latestSwimmer2Point?.strokeDetected ? "Stroke peak detected" : "Stroke detector monitoring"}</span>
            <span className={`rounded-full px-2 py-1 ${latestSwimmer2Point?.turnCandidate ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-500"}`}>{latestSwimmer2Point?.turnCandidate ? "Turn candidate detected" : "Turn detector monitoring"}</span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {[
              { label: "Left", data: leftIMU, border: "border-teal-500", soft: "bg-teal-50", color: "text-teal-700" },
              { label: "Right", data: rightIMU, border: "border-blue-500", soft: "bg-blue-50", color: "text-blue-700" },
            ].map(({ label, data, border, soft, color }) => (
              <div key={label} className={`rounded-xl border border-slate-200 border-t-2 ${border} bg-gradient-to-br from-slate-50 to-sky-50 p-3`}>
                <div className="flex items-center justify-between"><p className="text-sm font-semibold text-[#17343D]">{label} sensor</p><span className={`rounded-full px-2 py-0.5 text-[10px] ${soft} ${color}`}>{data ? `#${data.seq}` : "Waiting"}</span></div>
                <p className="mt-2 text-2xl font-semibold text-[#17343D]">{formatValue(data?.accel_magnitude_g, 3)} <span className="text-xs font-normal text-slate-400">g</span></p>
                <p className="mt-1 truncate text-[11px] text-slate-400">{data?.node_id ?? "Node not detected"}</p>
              </div>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { label: "Accel. symmetry", value: processed ? formatValue(processed.accel_symmetry_ratio * 100, 1) : "--", unit: "%" },
              { label: "Gyro symmetry", value: processed ? formatValue(processed.gyro_symmetry_ratio * 100, 1) : "--", unit: "%" },
              { label: "Accel. difference", value: formatValue(processed?.accel_magnitude_difference_g, 3), unit: "g" },
              { label: "Sync delta", value: formatValue(processed?.arrival_delta_ms, 3), unit: "ms" },
            ].map((metric) => <div key={metric.label} className="rounded-lg bg-gradient-to-br from-violet-50 to-blue-50 px-2.5 py-2"><p className="text-[10px] leading-tight text-slate-500">{metric.label}</p><p className="mt-1 text-base font-semibold text-[#17343D]">{metric.value}<span className="ml-1 text-[10px] font-normal text-slate-400">{metric.unit}</span></p></div>)}
          </div>
          <div className="mt-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-medium text-[#17343D]">Acceleration comparison</p><div className="flex items-center gap-2"><p className="text-[11px] text-slate-400">Magnitude · g</p><ChartZoomControls value={chartWindowPoints} onChange={setChartWindowPoints} /></div></div>
            <div className="h-[150px]">
              {swimmer2History.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={swimmer2ChartData} margin={{ top: 4, right: 5, left: -22, bottom: 0 }}>
                    <CartesianGrid stroke="#E8EEF1" vertical={false} />
                    <XAxis dataKey="time" tick={{ fill: "#71818B", fontSize: 9 }} axisLine={false} tickLine={false} minTickGap={28} />
                    <YAxis tick={{ fill: "#71818B", fontSize: 10 }} axisLine={false} tickLine={false} />
                    <Tooltip /><Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} />
                    <Line type="monotone" dataKey="leftAccel" name="Left" stroke="#0F8B83" strokeWidth={2} dot={false} isAnimationActive={false} />
                    <Line type="monotone" dataKey="rightAccel" name="Right" stroke="#4779C7" strokeWidth={2} dot={false} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              ) : <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">Waiting for paired IMU data</div>}
            </div>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 border-t border-slate-100 pt-2 text-xs text-slate-500"><div>Left seq <span className="ml-1 font-semibold text-[#17343D]">{leftIMU?.seq ?? "--"}</span></div><div>Right seq <span className="ml-1 font-semibold text-[#17343D]">{rightIMU?.seq ?? "--"}</span></div></div>
        </div>
      </section>

    </div>
  );



  const renderSwimmers = () => (
    <div className="space-y-6">
      <SectionHeading
        eyebrow="Athlete management"
        title="Swimmers"
        description="Monitor connected athletes and inspect their live sensor streams."
      />

      <div className="grid gap-5 xl:grid-cols-2">
        <div className="rounded-2xl border border-rose-100 border-t-4 border-t-rose-200 bg-gradient-to-br from-white to-rose-50/50 p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="rounded-xl bg-rose-100 p-3 text-rose-700">
              <HeartPulse size={24} />
            </div>
            <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800">
              {swimmer1 ? "Receiving data" : "Waiting"}
            </span>
          </div>
          <p className="mt-5 text-xs font-semibold uppercase tracking-wider text-teal-700">
            Athlete 01
          </p>
          <h3 className="mt-1 text-xl font-semibold text-[#082F3A]">
            Swimmer 1
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Physiological monitoring · ESP32-C6
          </p>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <MetricCard
              label="Heart rate"
              value={swimmer1?.hr ?? "--"}
              unit="BPM"
              icon={HeartPulse}
            />
            <MetricCard
              label="Distance"
              value={formatValue(swimmer1?.distance)}
              unit="m"
              icon={Waves}
            />
          </div>

          <button
            onClick={() => navigate("Analytics")}
            className="mt-5 flex w-full items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-sm font-medium text-[#082F3A] transition hover:border-teal-300 hover:bg-teal-50"
          >
            View analytics <ChevronRight size={17} />
          </button>
        </div>

        <div className="rounded-2xl border border-blue-100 border-t-4 border-t-blue-200 bg-gradient-to-br from-white to-blue-50/50 p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="rounded-xl bg-blue-100 p-3 text-blue-700">
              <Activity size={24} />
            </div>
            <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800">
              {leftIMU && rightIMU ? "Both streams active" : "Partial / waiting"}
            </span>
          </div>
          <p className="mt-5 text-xs font-semibold uppercase tracking-wider text-teal-700">
            Athlete 02
          </p>
          <h3 className="mt-1 text-xl font-semibold text-[#082F3A]">
            Swimmer 2
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Bilateral IMU monitoring · Dual MPU6050
          </p>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <MetricCard
              label="Stroke count"
              value={strokeCount}
              unit="strokes"
              icon={Footprints}
            />
            <MetricCard
              label="Stroke rate"
              value={strokeRate}
              unit="SPM"
              icon={Activity}
            />
            <MetricCard
              label="Turn candidates"
              value={turnCandidateCount}
              unit="events"
              icon={Timer}
            />
            <MetricCard
              label="Estimated velocity"
              value={strokeLengthCalibration ? formatValue(strokeRate * strokeLengthCalibration / 60, 2) : "Calibrate"}
              unit={strokeLengthCalibration ? "m/s" : ""}
              icon={Gauge}
            />
            <MetricCard
              label="Left acceleration"
              value={formatValue(leftIMU?.accel_magnitude_g, 3)}
              unit="g"
              icon={Activity}
            />
            <MetricCard
              label="Right acceleration"
              value={formatValue(rightIMU?.accel_magnitude_g, 3)}
              unit="g"
              icon={Activity}
            />
          </div>

          <button
            onClick={() => navigate("Analytics")}
            className="mt-5 flex w-full items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-sm font-medium text-[#082F3A] transition hover:border-teal-300 hover:bg-teal-50"
          >
            View analytics <ChevronRight size={17} />
          </button>
        </div>
      </div>

      {/* Raw IMU data and detection evidence */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h3 className="font-semibold text-[#082F3A]">Raw IMU data explorer</h3><p className="text-xs text-slate-500">Retains up to {MAX_HISTORY} recent samples per side.</p></div>
          <div className="flex gap-2 text-xs"><span className="rounded-full bg-teal-50 px-2.5 py-1 text-teal-800">Left: {rawLeftHistory.length}</span><span className="rounded-full bg-blue-50 px-2.5 py-1 text-blue-800">Right: {rawRightHistory.length}</span></div>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {[{name:"Left sensor",rows:rawLeftHistory,cls:"text-teal-700"},{name:"Right sensor",rows:rawRightHistory,cls:"text-blue-700"}].map((sensor)=>(
            <div key={sensor.name} className="min-w-0 overflow-hidden rounded-xl border border-slate-200">
              <h4 className={`border-b bg-slate-50 px-3 py-2 text-sm font-semibold ${sensor.cls}`}>{sensor.name} · newest reading</h4>
              <div className="overflow-x-auto"><table className="w-full text-xs"><thead className="text-slate-500"><tr>{["Signal","X","Y","Z"].map(h=><th key={h} className="px-3 py-2 text-right first:text-left">{h}</th>)}</tr></thead><tbody>
                {sensor.rows.length ? <>
                  <tr className="border-t"><td className="px-3 py-2 text-slate-600">Acceleration (g)</td>{[sensor.rows[sensor.rows.length-1].ax_g,sensor.rows[sensor.rows.length-1].ay_g,sensor.rows[sensor.rows.length-1].az_g].map((v,i)=><td key={i} className="px-3 py-2 text-right tabular-nums">{formatValue(v,3)}</td>)}</tr>
                  <tr className="border-t"><td className="px-3 py-2 text-slate-600">Gyroscope (dps)</td>{[sensor.rows[sensor.rows.length-1].gx_dps,sensor.rows[sensor.rows.length-1].gy_dps,sensor.rows[sensor.rows.length-1].gz_dps].map((v,i)=><td key={i} className="px-3 py-2 text-right tabular-nums">{formatValue(v,3)}</td>)}</tr>
                </> : <tr><td colSpan={4} className="p-4 text-center text-slate-400">Waiting for raw sensor data</td></tr>}
              </tbody></table></div>
              <div className="max-h-48 overflow-auto"><table className="w-full text-[10px]"><thead className="sticky top-0 bg-slate-50 text-slate-500"><tr><th className="px-2 py-1 text-left">Time</th>{["ax","ay","az","gx","gy","gz"].map(h=><th key={h} className="px-2 py-1 text-right">{h}</th>)}</tr></thead><tbody>{sensor.rows.slice(-20).reverse().map((r,i)=><tr key={`${r.seq}-${i}`} className="border-t border-slate-100"><td className="px-2 py-1 whitespace-nowrap">{new Date(r.timestamp_ms).toLocaleTimeString()}</td>{[r.ax_g,r.ay_g,r.az_g,r.gx_dps,r.gy_dps,r.gz_dps].map((v,j)=><td key={j} className="px-2 py-1 text-right tabular-nums">{formatValue(v,3)}</td>)}</tr>)}</tbody></table></div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3"><h3 className="font-semibold text-[#082F3A]">Detection event log</h3><p className="text-xs text-slate-500">Timestamp, triggering signal and rule are shown for candidate events.</p></div>
        <div className="max-h-64 overflow-auto"><table className="w-full text-xs"><thead className="sticky top-0 bg-slate-50 text-slate-500"><tr><th className="px-3 py-2 text-left">Event</th><th className="px-3 py-2 text-left">Time</th><th className="px-3 py-2 text-left">Signal</th><th className="px-3 py-2 text-right">Value</th><th className="px-3 py-2 text-left">Rule</th></tr></thead><tbody>{detectionEvents.map((ev,i)=><tr key={`${ev.timestampMs}-${i}`} className="border-t border-slate-100"><td className="px-3 py-2 font-medium">{ev.type}</td><td className="px-3 py-2 whitespace-nowrap">{ev.time}</td><td className="px-3 py-2">{ev.signal}</td><td className="px-3 py-2 text-right tabular-nums">{formatValue(ev.value,3)}</td><td className="px-3 py-2">{ev.threshold}</td></tr>)}</tbody></table>{detectionEvents.length===0&&<p className="p-4 text-center text-slate-400">No candidates recorded so far.</p>}</div>
      </section>
    </div>
  );

  const renderAnalytics = () => {
    const bilateralValues = swimmer2History.flatMap((point) =>
      [point.leftAccel, point.rightAccel].filter(
        (value): value is number => value !== undefined && Number.isFinite(value)
      )
    );
    const bilateralMin = bilateralValues.length ? Math.min(...bilateralValues) : 0.98;
    const bilateralMax = bilateralValues.length ? Math.max(...bilateralValues) : 1.02;
    const bilateralSpan = Math.max(bilateralMax - bilateralMin, 0.02);
    const bilateralPadding = bilateralSpan * 0.35;

    const compactChart = (title: string, description: string, dataKey: "hr" | "velocity" | "fatigue", label: string, color: string, unit: string, domain?: [number | "auto", number | "auto"]) => {
      const dark = dataKey === "velocity";
      return (
      <section className={`min-w-0 rounded-2xl border ${dark ? "border-[#21465B] border-t-2 border-t-blue-400 bg-gradient-to-br from-[#102C40] to-[#173F55]" : "border-slate-200/80 border-t-2 border-t-teal-200 bg-gradient-to-br from-white to-teal-50/30"} p-4 shadow-sm`}>
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <h3 className={`text-sm font-semibold ${dark ? "text-white" : "text-[#082F3A]"}`}>{title}</h3>
            <p className={`mt-0.5 text-xs ${dark ? "text-slate-300" : "text-slate-500"}`}>{description}</p>
          </div>
          <div className="flex flex-col items-end gap-1.5"><span className={`rounded-lg px-2 py-1 text-[11px] ${dark ? "bg-white/10 text-blue-200" : "bg-slate-50 text-slate-500"}`}>{unit}</span><ChartZoomControls value={chartWindowPoints} onChange={setChartWindowPoints} dark={dark} /></div>
        </div>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={swimmer1ChartData} margin={{ top: 6, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid stroke={dark ? "#31566A" : "#E8EEF0"} strokeDasharray="3 4" />
              <XAxis dataKey="time" minTickGap={42} tick={{ fill: dark ? "#B8CCD8" : "#71818B", fontSize: 10 }} tickLine={false} axisLine={{ stroke: dark ? "#36566B" : "#DCE5E9" }} />
              <YAxis domain={domain ?? ["auto", "auto"]} width={38} tick={{ fill: dark ? "#B8CCD8" : "#71818B", fontSize: 10 }} tickLine={false} axisLine={false} />
              <Tooltip />
              <Line type="monotone" dataKey={dataKey} name={label} stroke={color} strokeWidth={2.2} dot={false} isAnimationActive={false} />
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
          <MetricCard label="Heart rate" value={swimmer1?.hr ?? "--"} unit="BPM" icon={HeartPulse} />
          <MetricCard label="Velocity" value={formatValue(swimmer1?.velocity)} unit="m/s" icon={Gauge} />
          <MetricCard label="Acceleration symmetry" value={processed ? formatValue(processed.accel_symmetry_ratio * 100, 1) : "--"} unit="%" icon={Activity} />
          <MetricCard label="Sync delta" value={formatValue(processed?.arrival_delta_ms, 3)} unit="ms" icon={Timer} />
        </div>


        <div className="grid gap-4 xl:grid-cols-2">
          {compactChart("Heart-rate trend", "Swimmer 1 · recent samples", "hr", "Heart rate", "#0F766E", "BPM", [60, 190])}
          {compactChart("Velocity trend", "Swimming speed over time", "velocity", "Velocity", "#256D85", "m/s", [0, "auto"])}
          {compactChart("Fatigue trend", "Simulation fatigue indicator over time", "fatigue", "Fatigue", "#D97706", "%", [0, 100])}
          <section className="min-w-0 rounded-2xl border border-[#21465B] border-t-2 border-t-blue-400 bg-gradient-to-br from-[#102C40] to-[#173F55] p-4 shadow-sm">
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-white">Bilateral acceleration</h3>
                <p className="mt-0.5 text-xs text-slate-300">Left/right magnitudes · zoomed range</p>
              </div>
              <div className="flex flex-col items-end gap-1.5"><span className="rounded-lg bg-white/10 px-2 py-1 text-[11px] text-blue-200">g</span><ChartZoomControls value={chartWindowPoints} onChange={setChartWindowPoints} dark /></div>
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={swimmer2ChartData} margin={{ top: 6, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke="#31566A" strokeDasharray="3 4" />
                  <XAxis dataKey="time" minTickGap={42} tick={{ fill: "#B8CCD8", fontSize: 10 }} tickLine={false} axisLine={{ stroke: "#36566B" }} />
                  <YAxis domain={[bilateralMin - bilateralPadding, bilateralMax + bilateralPadding]} width={44} tick={{ fill: "#B8CCD8", fontSize: 10 }} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={{ backgroundColor: "#102C40", border: "1px solid #31566A", borderRadius: 10, color: "#E8F3F8" }} />
                  <Legend wrapperStyle={{ fontSize: 11, color: "#D4E4EC" }} />
                  <Line type="monotone" dataKey="leftAccel" name="Left" stroke="#2DD4BF" strokeWidth={2.4} dot={false} isAnimationActive={false} />
                  <Line type="monotone" dataKey="rightAccel" name="Right" stroke="#60A5FA" strokeWidth={2.4} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-1 text-[11px] text-amber-300">Axis is zoomed to highlight small differences; compare values with care.</p>
            <p className="mt-1 text-[10px] text-slate-400">Stroke detection uses acceleration peak heuristics. Turn count is gyro-burst candidates pending validation.</p>
          </section>
        </div>
      </div>
    );
  };

  const renderHistory = () => (
    <div className="space-y-6">
      <SectionHeading
        eyebrow="Training records"
        title="Session history"
        description="Review completed swimming sessions and historical performance."
      />

      <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-white via-white to-violet-50/50 p-8 shadow-sm">
        <div className="mx-auto flex max-w-md flex-col items-center py-10 text-center">
          <div className="rounded-2xl bg-gradient-to-br from-teal-100 to-cyan-100 p-4 text-teal-700">
            <History size={30} />
          </div>
          <h3 className="mt-5 text-lg font-semibold text-[#082F3A]">
            Session history is not connected yet
          </h3>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            Your live telemetry is working. Completed session records,
            summaries and historical comparisons will appear here after
            session storage and history API integration.
          </p>
          <button
            onClick={() => navigate("Overview")}
            className="mt-6 rounded-xl bg-[#087F8C] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#066A75]"
          >
            Return to overview
          </button>
        </div>
      </div>
    </div>
  );

  const renderGamification = () => (
    <div className="space-y-6">
      <SectionHeading
        eyebrow="Training motivation"
        title="Gamification"
        description="Turn training consistency and performance milestones into a progression journey."
      />

      {/* Initial gamification concept — values are mock placeholders, not earned telemetry rewards. */}
      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-[#073B45] via-[#0B5260] to-[#087F8C] p-6 text-white shadow-sm md:p-8">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-100">Your swimming journey</p>
            <h3 className="mt-2 text-3xl font-bold tracking-tight">Pool Rookie</h3>
            <p className="mt-2 text-sm text-cyan-50/80">Level 1 · Just getting started</p>
          </div>
          <div className="rounded-2xl border border-white/15 bg-white/10 p-4 text-center backdrop-blur-sm">
            <Trophy size={27} className="mx-auto text-amber-300" />
            <p className="mt-2 text-2xl font-bold">0</p>
            <p className="text-xs text-cyan-50/80">XP earned</p>
          </div>
        </div>
        <div className="mt-8">
          <div className="mb-2 flex items-center justify-between text-xs font-medium">
            <span>Level progress</span><span>0 / 500 XP</span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-white/15">
            <div className="h-full w-0 rounded-full bg-gradient-to-r from-cyan-300 to-emerald-300" />
          </div>
          <p className="mt-2 text-xs text-cyan-50/75">500 XP to reach Level 2</p>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Current streak", value: "0 days", detail: "Train consistently", icon: Flame, tint: "bg-orange-50 text-orange-700", border: "border-orange-100" },
          { label: "Challenges", value: "0 / 3", detail: "Weekly challenges", icon: Target, tint: "bg-blue-50 text-blue-700", border: "border-blue-100" },
          { label: "Achievements", value: "0 earned", detail: "Badge collection", icon: Award, tint: "bg-violet-50 text-violet-700", border: "border-violet-100" },
          { label: "Training points", value: "0", detail: "Total points", icon: Zap, tint: "bg-amber-50 text-amber-700", border: "border-amber-100" },
        ].map(({ label, value, detail, icon: Icon, tint, border }) => (
          <div key={label} className={`rounded-2xl border ${border} bg-white p-5 shadow-sm`}>
            <div className={`mb-4 inline-flex rounded-xl p-3 ${tint}`}><Icon size={20} /></div>
            <p className="text-sm text-slate-500">{label}</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight text-[#082F3A]">{value}</p>
            <p className="mt-1 text-xs text-slate-400">{detail}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-emerald-50 p-3 text-emerald-700"><Target size={21} /></div>
            <div><h3 className="font-semibold text-[#082F3A]">Weekly challenges</h3><p className="text-sm text-slate-500">A first set of goals to build around real sessions</p></div>
          </div>
          <div className="mt-5 space-y-3">
            {[
              { name: "Consistency starter", description: "Complete 3 training sessions this week", reward: "150 XP", progress: "0 / 3 sessions" },
              { name: "Distance builder", description: "Swim a total of 500 metres", reward: "200 XP", progress: "0 / 500 m" },
              { name: "Technique explorer", description: "Record a session with movement data", reward: "100 XP", progress: "Not started" },
            ].map((challenge) => (
              <div key={challenge.name} className="rounded-xl border border-slate-100 bg-slate-50/80 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2"><div><h4 className="text-sm font-semibold text-slate-800">{challenge.name}</h4><p className="mt-1 text-xs text-slate-500">{challenge.description}</p></div><span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">{challenge.reward}</span></div>
                <div className="mt-3 flex items-center justify-between text-xs text-slate-400"><span>{challenge.progress}</span><span>Prototype</span></div>
                <div className="mt-2 h-1.5 rounded-full bg-slate-200"><div className="h-full w-0 rounded-full bg-emerald-500" /></div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-amber-50 p-3 text-amber-700"><Award size={21} /></div>
            <div><h3 className="font-semibold text-[#082F3A]">Achievement collection</h3><p className="text-sm text-slate-500">Milestones waiting to be unlocked</p></div>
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
              <div key={badge.name} className="flex min-h-32 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 p-3 text-center opacity-75">
                <div className={`mb-2 rounded-full p-3 ${badge.color}`}><badge.icon size={22} /></div>
                <p className="text-xs font-semibold text-slate-700">{badge.name}</p>
                <p className="mt-1 text-[10px] leading-4 text-slate-400">{badge.detail}</p>
                <span className="mt-2 text-[10px] font-medium uppercase tracking-wide text-slate-400">Locked</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 px-4 py-3 text-sm text-indigo-800">
        <strong>Gamification prototype:</strong> XP, streaks, challenge completion, and badges are currently illustrative placeholders. We will connect them to session history and real telemetry only after defining fair reward rules.
      </div>
    </div>
  );

  const renderSettings = () => (
    <div className="space-y-6">
      <SectionHeading
        eyebrow="Configuration"
        title="Settings"
        description="System information and monitoring connection status."
      />

      <div className="grid gap-5 xl:grid-cols-2">
        <section className="rounded-2xl border border-teal-100 border-t-4 border-t-teal-200 bg-gradient-to-br from-white to-teal-50/40 p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-teal-100 p-3 text-teal-700">
              <Database size={22} />
            </div>
            <div>
              <h3 className="font-semibold text-[#082F3A]">
                Backend connection
              </h3>
              <p className="text-sm text-slate-500">
                Socket.IO live telemetry
              </p>
            </div>
          </div>

          <div className="mt-6 divide-y divide-slate-100">
            <div className="flex items-center justify-between py-4 text-sm">
              <span className="text-slate-500">Connection</span>
              <span className={connected ? "font-medium text-teal-700" : "font-medium text-red-600"}>
                {connected ? "Connected" : "Disconnected"}
              </span>
            </div>
            <div className="flex items-center justify-between py-4 text-sm">
              <span className="text-slate-500">Socket service</span>
              <span className="font-medium text-[#082F3A]">Socket.IO</span>
            </div>
            <div className="flex items-center justify-between py-4 text-sm">
              <span className="text-slate-500">Last telemetry</span>
              <span className="font-medium text-[#082F3A]">{lastUpdated}</span>
            </div>
          </div>

          <button
            onClick={() => window.location.reload()}
            className="mt-4 flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-[#082F3A] transition hover:bg-slate-50"
          >
            <RefreshCw size={16} /> Reload dashboard
          </button>
        </section>

        <section className="rounded-2xl border border-indigo-100 border-t-4 border-t-indigo-200 bg-gradient-to-br from-white to-indigo-50/40 p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-indigo-100 p-3 text-indigo-700">
              <ShieldCheck size={22} />
            </div>
            <div>
              <h3 className="font-semibold text-[#082F3A]">
                Monitoring configuration
              </h3>
              <p className="text-sm text-slate-500">
                Current project setup
              </p>
            </div>
          </div>

          <div className="mt-6 divide-y divide-slate-100">
            <div className="flex items-center justify-between py-4 text-sm">
              <span className="text-slate-500">Swimmer 1</span>
              <span className="font-medium text-[#082F3A]">ESP32-C6 simulator</span>
            </div>
            <div className="flex items-center justify-between py-4 text-sm">
              <span className="text-slate-500">Swimmer 2</span>
              <span className="font-medium text-[#082F3A]">Dual MPU6050</span>
            </div>
            <div className="flex items-center justify-between py-4 text-sm">
              <span className="text-slate-500">Chart history</span>
              <span className="font-medium text-[#082F3A]">
                Latest {MAX_HISTORY} points
              </span>
            </div>
            <div className="flex items-center justify-between py-4 text-sm">
              <span className="text-slate-500">Data transport</span>
              <span className="font-medium text-[#082F3A]">MQTT + Socket.IO</span>
            </div>
          </div>
        </section>
      </div>

      <div className="flex items-start gap-3 rounded-2xl border border-cyan-100 bg-gradient-to-r from-cyan-50 to-teal-50 p-5">
        <CircleHelp className="mt-0.5 shrink-0 text-teal-700" size={20} />
        <div>
          <h3 className="text-sm font-semibold text-teal-900">
            About Swimmer Monitor
          </h3>
          <p className="mt-1 text-sm leading-6 text-teal-800">
            Swimmer Monitor is an IoT-based athlete monitoring platform
            designed to collect physiological and movement telemetry,
            synchronize bilateral IMU streams and visualize swimming
            performance.
          </p>
        </div>
      </div>
    </div>
  );

  const pageContent = {
    Overview: renderOverview,
    Swimmers: renderSwimmers,
    Analytics: renderAnalytics,
    "Session History": renderHistory,
    Gamification: renderGamification,
    Settings: renderSettings,
  }[activePage]();

  return (
    <div className="min-h-screen bg-[#EDF3F8] text-[#082F3A]">
      {/* Mobile sidebar overlay */}
      {mobileMenuOpen && (
        <button
          aria-label="Close navigation"
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:translate-x-0 ${
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-20 items-center justify-between border-b border-slate-100 px-5">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-[#073B45] p-3 text-white">
              <Waves size={23} />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-[#082F3A]">
                SWIMMER MONITOR
              </h1>
              <p className="text-xs text-slate-500">
                Athlete intelligence
              </p>
            </div>
          </div>

          <button
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden"
            aria-label="Close menu"
          >
            <X size={19} />
          </button>
        </div>

        <div className="px-4 pt-8">
          <p className="mb-3 px-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
            Workspace
          </p>

          <nav className="space-y-1.5">
            {navigation.map(({ name, icon: Icon }) => {
              const active = activePage === name;

              return (
                <button
                  key={name}
                  onClick={() => navigate(name)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-left text-sm font-medium transition-all ${
                    active
                      ? "bg-[#073B45] text-white shadow-sm"
                      : "text-slate-600 hover:bg-teal-50 hover:text-teal-800"
                  }`}
                >
                  <Icon size={18} strokeWidth={1.9} />
                  {name}
                  {active && (
                    <ChevronRight size={16} className="ml-auto opacity-80" />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="mt-auto p-4">
          <div className="rounded-2xl bg-[#EAF4F4] p-4">
            <div className="flex items-center gap-2 text-teal-800">
              <Activity size={19} />
              <span className="text-sm font-semibold">System status</span>
            </div>

            <div className="mt-3 flex items-center gap-2 text-xs font-medium">
              <span
                className={`h-2 w-2 rounded-full ${
                  connected ? "bg-emerald-500" : "bg-red-500"
                }`}
              />
              <span className={connected ? "text-teal-800" : "text-red-700"}>
                {connected ? "Infrastructure online" : "Connection unavailable"}
              </span>
            </div>

            <p className="mt-2 text-xs text-slate-500">
              Live monitoring service
            </p>
          </div>

          <p className="px-2 pt-4 text-[11px] text-slate-400">
            SWIMMER MONITOR · BETA
          </p>
        </div>
      </aside>

      {/* Main application */}
      <main className="min-h-screen lg:pl-64">
        {/* Top header */}
        <header className="sticky top-0 z-30 flex h-20 items-center justify-between border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu size={20} />
            </button>

            <div>
              <h2 className="text-lg font-semibold text-[#082F3A]">
                {activePage}
              </h2>
              <p className="hidden text-xs text-slate-500 sm:block">
                Swimmer Monitor / {activePage}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 sm:gap-5">
            <div
              className={`hidden items-center gap-2 rounded-full px-3 py-2 text-xs font-medium sm:flex ${statusClass}`}
            >
              {connected ? <Wifi size={15} /> : <WifiOff size={15} />}
              {connected ? "System connected" : "Offline"}
            </div>

            <button
              aria-label="Search"
              className="rounded-xl p-2 text-slate-500 transition hover:bg-slate-100 hover:text-teal-800"
            >
              <Search size={19} />
            </button>

            <button
              aria-label="Notifications"
              className="relative rounded-xl p-2 text-slate-500 transition hover:bg-slate-100 hover:text-teal-800"
            >
              <Bell size={19} />
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-teal-500 ring-2 ring-white" />
            </button>

            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#D7EEEE] text-sm font-semibold text-teal-900">
              S
            </div>
          </div>
        </header>

        {/* Page content */}
        <div className="mx-auto max-w-[1600px] space-y-6 p-4 sm:p-6 lg:p-8">
          {pageContent}

          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5 text-xs text-slate-500">
            <span>© Swimmer Monitor · Athlete monitoring system</span>
            <span className="flex items-center gap-2">
              <Radio size={14} className="text-teal-700" />
              Last telemetry: {lastUpdated}
            </span>
          </footer>
        </div>
      </main>
    </div>
  );
}

export default App;
x