import { Link, useOutletContext } from "react-router-dom";
import {
  HeartPulse,
  Activity,
  Footprints,
  Timer,
  Gauge,
  Waves,
  ChevronRight,
} from "lucide-react";
import { SectionHeading } from "../components/SectionHeading";
import { MetricCard } from "../components/MetricCard";
import { formatValue, formatCadenceVelocity, MAX_HISTORY } from "../lib/signalUtils";
import type { TelemetryContextType } from "../types/context";

export function Swimmers() {
  const {
    swimmer1,
    leftIMU,
    rightIMU,
    rawLeftHistory,
    rawRightHistory,
    detectionEvents,
    strokeCount,
    turnCandidateCount,
    strokeRate,
    strokeLengthCalibration,
  } = useOutletContext<TelemetryContextType>();

  return (
    <div className="space-y-6">
      <SectionHeading
        eyebrow="Athlete management"
        title="Swimmers"
        description="Monitor connected athletes and inspect their live sensor streams."
      />

      {/* Athletes Grid */}
      <div className="grid gap-5 xl:grid-cols-2">
        {/* Swimmer 1 */}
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
          <h3 className="mt-1 text-xl font-semibold text-[#082F3A]">Swimmer 1</h3>
          <p className="mt-1 text-sm text-slate-500">
            Physiological monitoring · ESP32-C6 simulator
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

          <Link
            to="/analytics"
            className="mt-5 flex w-full items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-sm font-medium text-[#082F3A] transition hover:border-teal-300 hover:bg-teal-50"
          >
            View analytics <ChevronRight size={17} />
          </Link>
        </div>

        {/* Swimmer 2 */}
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
          <h3 className="mt-1 text-xl font-semibold text-[#082F3A]">Swimmer 2</h3>
          <p className="mt-1 text-sm text-slate-500">
            Bilateral IMU monitoring · Dual MPU6050
          </p>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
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
              label="Est. velocity"
              value={formatCadenceVelocity(strokeRate, strokeLengthCalibration)}
              unit={strokeLengthCalibration ? "m/s" : ""}
              icon={Gauge}
            />
            <MetricCard
              label="Left accel"
              value={formatValue(leftIMU?.accel_magnitude_g, 3)}
              unit="g"
              icon={Activity}
            />
            <MetricCard
              label="Right accel"
              value={formatValue(rightIMU?.accel_magnitude_g, 3)}
              unit="g"
              icon={Activity}
            />
          </div>

          <Link
            to="/analytics"
            className="mt-5 flex w-full items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-sm font-medium text-[#082F3A] transition hover:border-teal-300 hover:bg-teal-50"
          >
            View analytics <ChevronRight size={17} />
          </Link>
        </div>
      </div>

      {/* Raw IMU Data Explorer */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-[#082F3A]">Raw IMU data explorer</h3>
            <p className="text-xs text-slate-500">Retains up to {MAX_HISTORY} recent samples per side in memory.</p>
          </div>
          <div className="flex gap-2 text-xs">
            <span className="rounded-full bg-teal-50 px-2.5 py-1 text-teal-800 font-mono">
              Left: {rawLeftHistory.length}
            </span>
            <span className="rounded-full bg-blue-50 px-2.5 py-1 text-blue-800 font-mono">
              Right: {rawRightHistory.length}
            </span>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {[
            { name: "Left sensor", rows: rawLeftHistory, cls: "text-teal-700" },
            { name: "Right sensor", rows: rawRightHistory, cls: "text-blue-700" },
          ].map((sensor) => {
            const latest = sensor.rows[sensor.rows.length - 1];
            return (
              <div key={sensor.name} className="min-w-0 overflow-hidden rounded-xl border border-slate-200">
                <h4 className={`border-b bg-slate-50 px-3 py-2 text-sm font-semibold ${sensor.cls}`}>
                  {sensor.name} · latest reading
                </h4>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="text-slate-500">
                      <tr>
                        {["Signal", "X", "Y", "Z"].map((h) => (
                          <th key={h} className="px-3 py-2 text-right first:text-left">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {latest ? (
                        <>
                          <tr className="border-t">
                            <td className="px-3 py-2 text-slate-600 font-medium">Acceleration (g)</td>
                            <td className="px-3 py-2 text-right tabular-nums">{formatValue(latest.ax_g, 3)}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{formatValue(latest.ay_g, 3)}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{formatValue(latest.az_g, 3)}</td>
                          </tr>
                          <tr className="border-t">
                            <td className="px-3 py-2 text-slate-600 font-medium">Gyroscope (dps)</td>
                            <td className="px-3 py-2 text-right tabular-nums">{formatValue(latest.gx_dps, 3)}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{formatValue(latest.gy_dps, 3)}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{formatValue(latest.gz_dps, 3)}</td>
                          </tr>
                        </>
                      ) : (
                        <tr>
                          <td colSpan={4} className="p-4 text-center text-slate-400">
                            Waiting for raw sensor data
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="max-h-48 overflow-auto border-t border-slate-100">
                  <table className="w-full text-[10px]">
                    <thead className="sticky top-0 bg-slate-50 text-slate-500">
                      <tr>
                        <th className="px-2 py-1 text-left">Time</th>
                        {["ax", "ay", "az", "gx", "gy", "gz"].map((h) => (
                          <th key={h} className="px-2 py-1 text-right">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {sensor.rows.slice(-20).reverse().map((r, i) => (
                        <tr key={`${r.seq}-${i}`} className="border-t border-slate-100">
                          <td className="px-2 py-1 whitespace-nowrap font-mono">
                            {new Date(r.timestamp_ms).toLocaleTimeString()}
                          </td>
                          <td className="px-2 py-1 text-right tabular-nums">{formatValue(r.ax_g, 3)}</td>
                          <td className="px-2 py-1 text-right tabular-nums">{formatValue(r.ay_g, 3)}</td>
                          <td className="px-2 py-1 text-right tabular-nums">{formatValue(r.az_g, 3)}</td>
                          <td className="px-2 py-1 text-right tabular-nums">{formatValue(r.gx_dps, 3)}</td>
                          <td className="px-2 py-1 text-right tabular-nums">{formatValue(r.gy_dps, 3)}</td>
                          <td className="px-2 py-1 text-right tabular-nums">{formatValue(r.gz_dps, 3)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Detection Event Log */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3">
          <h3 className="font-semibold text-[#082F3A]">Detection event log</h3>
          <p className="text-xs text-slate-500">
            Candidate events flagged by real-time heuristics (stroke peaks and turn candidates).
          </p>
        </div>
        <div className="max-h-64 overflow-auto">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-slate-50 text-slate-500">
              <tr>
                <th className="px-3 py-2 text-left">Event</th>
                <th className="px-3 py-2 text-left">Time</th>
                <th className="px-3 py-2 text-left">Signal</th>
                <th className="px-3 py-2 text-right">Value</th>
                <th className="px-3 py-2 text-left">Rule</th>
              </tr>
            </thead>
            <tbody>
              {detectionEvents.map((ev) => (
                <tr key={ev.id} className="border-t border-slate-100">
                  <td className="px-3 py-2 font-medium">{ev.type}</td>
                  <td className="px-3 py-2 whitespace-nowrap font-mono">{ev.time}</td>
                  <td className="px-3 py-2">{ev.signal}</td>
                  <td className="px-3 py-2 text-right tabular-nums font-mono">{formatValue(ev.value, 3)}</td>
                  <td className="px-3 py-2 text-slate-500">{ev.threshold}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {detectionEvents.length === 0 && (
            <p className="p-4 text-center text-slate-400">No candidate events recorded so far.</p>
          )}
        </div>
      </section>
    </div>
  );
}
