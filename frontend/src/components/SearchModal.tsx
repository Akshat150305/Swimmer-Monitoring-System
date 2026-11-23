import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Search, X, Users, LayoutDashboard, ChartLine, History, Trophy, Settings, Brain, Sparkles } from "lucide-react";

interface SearchItem {
  title: string;
  category: "Page" | "Athlete" | "Action";
  path: string;
  icon: typeof LayoutDashboard;
}

const SEARCH_ITEMS: SearchItem[] = [
  { title: "Overview Dashboard", category: "Page", path: "/", icon: LayoutDashboard },
  { title: "Athlete Management", category: "Page", path: "/swimmers", icon: Users },
  { title: "Performance Analytics", category: "Page", path: "/analytics", icon: ChartLine },
  { title: "Session History", category: "Page", path: "/history", icon: History },
  { title: "Swimming Intelligence (ML)", category: "Page", path: "/intelligence", icon: Brain },
  { title: "AI Performance Analysis", category: "Page", path: "/ai", icon: Sparkles },
  { title: "Gamification & Milestones", category: "Page", path: "/gamification", icon: Trophy },
  { title: "System Settings", category: "Page", path: "/settings", icon: Settings },
  { title: "Swimmer 01 (Physiological)", category: "Athlete", path: "/swimmers", icon: Users },
  { title: "Swimmer 02 (Dual IMU)", category: "Athlete", path: "/swimmers", icon: Users },
];

export function SearchModal({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const filtered = SEARCH_ITEMS.filter((item) =>
    item.title.toLowerCase().includes(query.toLowerCase()) ||
    item.category.toLowerCase().includes(query.toLowerCase())
  );

  const handleSelect = (path: string) => {
    navigate(path);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-24 bg-slate-950/40 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl overflow-hidden border border-slate-200">
        <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3.5">
          <Search size={19} className="text-slate-400" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search pages, athletes, metrics..."
            className="flex-1 bg-transparent text-sm text-[#082F3A] outline-none placeholder:text-slate-400"
          />
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X size={17} />
          </button>
        </div>

        <div className="max-h-72 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="p-6 text-center text-xs text-slate-400">No results found for "{query}"</p>
          ) : (
            filtered.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.title}
                  onClick={() => handleSelect(item.path)}
                  className="flex w-full items-center justify-between rounded-xl p-3 text-left hover:bg-teal-50/60 transition group"
                >
                  <div className="flex items-center gap-3">
                    <div className="rounded-lg bg-slate-100 p-2 text-slate-500 group-hover:bg-teal-100 group-hover:text-teal-700 transition">
                      <Icon size={16} />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-[#082F3A] group-hover:text-teal-900">{item.title}</p>
                      <p className="text-[11px] text-slate-400">{item.category}</p>
                    </div>
                  </div>
                  <span className="text-[11px] text-teal-700 font-medium opacity-0 group-hover:opacity-100 transition">Go</span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
