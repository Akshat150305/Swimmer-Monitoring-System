import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  Waves,
  LayoutDashboard,
  Users,
  ChartLine,
  History,
  Trophy,
  Settings,
  Brain,
  Sparkles,
  Search,
  Bell,
  Wifi,
  WifiOff,
  Menu,
  X,
  Radio,
  ChevronRight,
  Activity,
} from "lucide-react";
import { SearchModal } from "./SearchModal";
import { NotificationDrawer } from "./NotificationDrawer";
import type { DetectionEvent } from "../types/telemetry";
import type { TelemetryContextType } from "../types/context";

const NAVIGATION = [
  { name: "Overview", path: "/", icon: LayoutDashboard },
  { name: "Swimmers", path: "/swimmers", icon: Users },
  { name: "Analytics", path: "/analytics", icon: ChartLine },
  { name: "Session History", path: "/history", icon: History },
  { name: "Swimming Intelligence", path: "/intelligence", icon: Brain },
  { name: "AI Performance", path: "/ai", icon: Sparkles },
  { name: "Gamification", path: "/gamification", icon: Trophy },
  { name: "Settings", path: "/settings", icon: Settings },
];

export function Layout({
  connected,
  lastUpdated,
  detectionEvents,
  telemetryContext,
}: {
  connected: boolean;
  lastUpdated: string;
  detectionEvents: DetectionEvent[];
  telemetryContext: TelemetryContextType;
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const location = useLocation();

  const currentPage = NAVIGATION.find((n) => n.path === location.pathname)?.name || "Dashboard";

  return (
    <div className="min-h-screen bg-[#EDF3F8] text-[#082F3A]">
      {/* Search Modal */}
      <SearchModal isOpen={searchOpen} onClose={() => setSearchOpen(false)} />

      {/* Notifications Drawer */}
      <NotificationDrawer
        isOpen={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        connected={connected}
        events={detectionEvents}
      />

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
              <p className="text-xs text-slate-500">Athlete intelligence</p>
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

        <div className="px-4 pt-6 overflow-y-auto flex-1">
          <p className="mb-3 px-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
            Workspace
          </p>

          <nav className="space-y-1.5">
            {NAVIGATION.map(({ name, path, icon: Icon }) => (
              <NavLink
                key={path}
                to={path}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition-all ${
                    isActive
                      ? "bg-[#073B45] text-white shadow-sm"
                      : "text-slate-600 hover:bg-teal-50 hover:text-teal-800"
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon size={18} strokeWidth={1.9} />
                    <span>{name}</span>
                    {isActive && <ChevronRight size={16} className="ml-auto opacity-80" />}
                  </>
                )}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-100">
          <div className="rounded-2xl bg-[#EAF4F4] p-3.5">
            <div className="flex items-center gap-2 text-teal-800">
              <Activity size={18} />
              <span className="text-xs font-semibold">Infrastructure</span>
            </div>

            <div className="mt-2.5 flex items-center gap-2 text-xs font-medium">
              <span
                className={`h-2 w-2 rounded-full ${
                  connected ? "bg-emerald-500" : "bg-red-500"
                }`}
              />
              <span className={connected ? "text-teal-800" : "text-red-700"}>
                {connected ? "Broker & Ingestion Online" : "Service Offline"}
              </span>
            </div>
          </div>

          <p className="px-2 pt-3 text-[10px] text-slate-400">
            SWIMMER MONITOR · B.TECH PLATFORM
          </p>
        </div>
      </aside>

      {/* Main Container */}
      <main className="min-h-screen lg:pl-64 flex flex-col">
        {/* Top Header */}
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
                {currentPage}
              </h2>
              <p className="hidden text-xs text-slate-500 sm:block">
                Swimmer Monitor / {currentPage}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-4">
            <div
              className={`hidden items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium sm:flex ${
                connected ? "bg-teal-50 text-teal-800 border border-teal-200" : "bg-rose-50 text-rose-700 border border-rose-200"
              }`}
            >
              {connected ? <Wifi size={14} /> : <WifiOff size={14} />}
              <span>{connected ? "Live Stream Active" : "Disconnected"}</span>
            </div>

            {/* Real Search Button */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search"
              className="rounded-xl p-2.5 text-slate-500 transition hover:bg-slate-100 hover:text-teal-800"
              title="Search pages & athletes"
            >
              <Search size={18} />
            </button>

            {/* Real Notifications Button */}
            <button
              type="button"
              onClick={() => setNotificationsOpen(true)}
              aria-label="Notifications"
              className="relative rounded-xl p-2.5 text-slate-500 transition hover:bg-slate-100 hover:text-teal-800"
              title="View alerts & candidate events"
            >
              <Bell size={18} />
              {detectionEvents.length > 0 && (
                <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-teal-600 text-[9px] font-bold text-white ring-2 ring-white">
                  {detectionEvents.length > 9 ? "9+" : detectionEvents.length}
                </span>
              )}
            </button>

            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#D7EEEE] text-sm font-semibold text-teal-900">
              S
            </div>
          </div>
        </header>

        {/* Page Content Outlet */}
        <div className="flex-1 mx-auto w-full max-w-[1600px] p-4 sm:p-6 lg:p-8 space-y-6">
          <Outlet context={telemetryContext} />
        </div>

        {/* Footer */}
        <footer className="mt-auto border-t border-slate-200/80 bg-white/60 px-4 py-4 text-xs text-slate-500 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-3">
          <span>© Swimmer Monitoring System · Sports Analytics & IoT Platform</span>
          <span className="flex items-center gap-2">
            <Radio size={14} className="text-teal-700" />
            Last telemetry packet: <span className="font-mono text-slate-700">{lastUpdated}</span>
          </span>
        </footer>
      </main>
    </div>
  );
}
