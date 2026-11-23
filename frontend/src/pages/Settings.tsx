import { useOutletContext } from "react-router-dom";
import { Database, ShieldCheck, RefreshCw, CircleHelp, Activity } from "lucide-react";
import { SectionHeading } from "../components/SectionHeading";
import type { TelemetryContextType } from "../types/context";
import { MAX_HISTORY } from "../lib/signalUtils";

export function Settings() {
  const { connected, lastUpdated, systemStatus } = useOutletContext<TelemetryContextType>();

  return (
    <div className="space-y-6">
      <SectionHeading
        eyebrow="Configuration"
        title="Settings"
        description="System information, telemetry connection status, and infrastructure metrics."
      />

      <div className="grid gap-5 xl:grid-cols-2">
        {/* Backend Connection */}
        <section className="rounded-2xl border border-teal-100 border-t-4 border-t-teal-200 bg-gradient-to-br from-white to-teal-50/40 p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-teal-100 p-3 text-teal-700">
              <Database size={22} />
            </div>
            <div>
              <h3 className="font-semibold text-[#082F3A]">Backend connection</h3>
              <p className="text-sm text-slate-500">Socket.IO real-time telemetry channel</p>
            </div>
          </div>

          <div className="mt-6 divide-y divide-slate-100">
            <div className="flex items-center justify-between py-3.5 text-sm">
              <span className="text-slate-500">Connection state</span>
              <span className={`font-semibold ${connected ? "text-emerald-700" : "text-rose-600"}`}>
                {connected ? "Connected" : "Disconnected"}
              </span>
            </div>
            <div className="flex items-center justify-between py-3.5 text-sm">
              <span className="text-slate-500">Backend URL</span>
              <span className="font-mono text-xs font-medium text-[#082F3A]">
                {systemStatus.backendUrl}
              </span>
            </div>
            <div className="flex items-center justify-between py-3.5 text-sm">
              <span className="text-slate-500">Last packet received</span>
              <span className="font-mono text-xs font-medium text-[#082F3A]">{lastUpdated}</span>
            </div>
            <div className="flex items-center justify-between py-3.5 text-sm">
              <span className="text-slate-500">Live packet throughput</span>
              <span className="font-mono text-xs font-semibold text-teal-800">
                {systemStatus.packetRate} msgs/sec
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-[#082F3A] transition hover:bg-slate-50"
          >
            <RefreshCw size={16} /> Reload dashboard
          </button>
        </section>

        {/* Monitoring Configuration */}
        <section className="rounded-2xl border border-indigo-100 border-t-4 border-t-indigo-200 bg-gradient-to-br from-white to-indigo-50/40 p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-indigo-100 p-3 text-indigo-700">
              <ShieldCheck size={22} />
            </div>
            <div>
              <h3 className="font-semibold text-[#082F3A]">Monitoring configuration</h3>
              <p className="text-sm text-slate-500">Active IoT stream setup</p>
            </div>
          </div>

          <div className="mt-6 divide-y divide-slate-100">
            <div className="flex items-center justify-between py-3.5 text-sm">
              <span className="text-slate-500">Swimmer 1 source</span>
              <span className="font-medium text-[#082F3A]">ESP32-C6 Python Simulator (1 Hz)</span>
            </div>
            <div className="flex items-center justify-between py-3.5 text-sm">
              <span className="text-slate-500">Swimmer 2 source</span>
              <span className="font-medium text-[#082F3A]">Dual MPU6050 Nodes (50 Hz / side)</span>
            </div>
            <div className="flex items-center justify-between py-3.5 text-sm">
              <span className="text-slate-500">Chart buffer limit</span>
              <span className="font-mono text-xs font-medium text-[#082F3A]">
                Latest {MAX_HISTORY} samples (bounded ring buffer)
              </span>
            </div>
            <div className="flex items-center justify-between py-3.5 text-sm">
              <span className="text-slate-500">Transport stack</span>
              <span className="font-medium text-[#082F3A]">MQTT (TCP 1883) + Socket.IO</span>
            </div>
          </div>
        </section>
      </div>

      {/* Per-Topic Packet Breakdown */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h4 className="text-sm font-semibold text-[#082F3A] flex items-center gap-2 mb-3">
          <Activity size={16} className="text-teal-700" />
          Ingested Packet Breakdown (Current Session)
        </h4>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-[11px] text-slate-500">Swimmer 1 Data</p>
            <p className="mt-1 font-mono text-lg font-semibold text-[#082F3A]">
              {systemStatus.topicCounts.swimmer1}
            </p>
            <p className="text-[10px] text-slate-400">swimmer/1/data</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-[11px] text-slate-500">Left IMU</p>
            <p className="mt-1 font-mono text-lg font-semibold text-[#082F3A]">
              {systemStatus.topicCounts.leftImu}
            </p>
            <p className="text-[10px] text-slate-400">swimmer/2/left/imu</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-[11px] text-slate-500">Right IMU</p>
            <p className="mt-1 font-mono text-lg font-semibold text-[#082F3A]">
              {systemStatus.topicCounts.rightImu}
            </p>
            <p className="text-[10px] text-slate-400">swimmer/2/right/imu</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-[11px] text-slate-500">Bilateral Processed</p>
            <p className="mt-1 font-mono text-lg font-semibold text-[#082F3A]">
              {systemStatus.topicCounts.processed}
            </p>
            <p className="text-[10px] text-slate-400">swimmer/2/processed</p>
          </div>
        </div>
      </section>

      {/* About Box */}
      <div className="flex items-start gap-3 rounded-2xl border border-cyan-100 bg-gradient-to-r from-cyan-50 to-teal-50 p-5">
        <CircleHelp className="mt-0.5 shrink-0 text-teal-700" size={20} />
        <div>
          <h3 className="text-sm font-semibold text-teal-900">About Swimmer Monitor</h3>
          <p className="mt-1 text-sm leading-6 text-teal-800">
            Swimmer Monitor is an IoT athlete monitoring platform designed for real-time physiological tracking,
            bilateral inertial motion capture, stroke mechanics evaluation, and machine learning performance analysis.
          </p>
        </div>
      </div>
    </div>
  );
}
