import { X, Bell, Footprints, Timer, Wifi, WifiOff } from "lucide-react";
import type { DetectionEvent } from "../types/telemetry";

export function NotificationDrawer({
  isOpen,
  onClose,
  connected,
  events,
  onClear,
}: {
  isOpen: boolean;
  onClose: () => void;
  connected: boolean;
  events: DetectionEvent[];
  onClear?: () => void;
}) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-xs transition-opacity">
      <div className="h-full w-full max-w-md bg-white p-5 shadow-2xl flex flex-col">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2">
            <div className="rounded-xl bg-teal-50 p-2 text-teal-700">
              <Bell size={20} />
            </div>
            <div>
              <h3 className="font-semibold text-[#082F3A]">Notifications & Alerts</h3>
              <p className="text-xs text-slate-400">{events.length} recent system events</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close notifications"
          >
            <X size={18} />
          </button>
        </div>

        {/* Live system state banner */}
        <div className={`mt-4 flex items-center justify-between rounded-xl p-3 text-xs ${
          connected ? "bg-emerald-50 text-emerald-800 border border-emerald-100" : "bg-rose-50 text-rose-800 border border-rose-100"
        }`}>
          <div className="flex items-center gap-2">
            {connected ? <Wifi size={16} /> : <WifiOff size={16} />}
            <span className="font-medium">
              {connected ? "Broker & Ingestion Engine Connected" : "Connection Offline"}
            </span>
          </div>
          <span className="text-[10px] opacity-75">Socket.IO</span>
        </div>

        {/* Event List */}
        <div className="mt-4 flex-1 overflow-y-auto space-y-2.5 pr-1">
          {events.length === 0 ? (
            <div className="flex h-48 flex-col items-center justify-center text-center text-slate-400">
              <Bell size={28} className="stroke-1 text-slate-300 mb-2" />
              <p className="text-sm">No candidate events yet</p>
              <p className="text-xs">Live stroke and turn heuristics will log events here</p>
            </div>
          ) : (
            events.map((ev) => (
              <div key={ev.id} className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 hover:bg-slate-50 transition">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2">
                    {ev.type.includes("Stroke") ? (
                      <span className="rounded-lg bg-rose-100 p-1.5 text-rose-700">
                        <Footprints size={14} />
                      </span>
                    ) : (
                      <span className="rounded-lg bg-amber-100 p-1.5 text-amber-700">
                        <Timer size={14} />
                      </span>
                    )}
                    <span className="text-xs font-semibold text-slate-800">{ev.type}</span>
                  </div>
                  <span className="text-[10px] text-slate-400">{ev.time}</span>
                </div>
                <div className="mt-2 text-xs text-slate-600">
                  <p className="font-mono text-[11px] text-[#082F3A]">
                    {ev.signal}: {ev.value.toFixed(3)}
                  </p>
                  <p className="mt-0.5 text-[10px] text-slate-400">{ev.threshold}</p>
                </div>
              </div>
            ))
          )}
        </div>

        {onClear && events.length > 0 && (
          <div className="pt-3 border-t border-slate-100">
            <button
              onClick={onClear}
              className="w-full rounded-xl border border-slate-200 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 transition"
            >
              Clear event log
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
