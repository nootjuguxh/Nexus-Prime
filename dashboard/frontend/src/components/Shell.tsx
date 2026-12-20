import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  BarChart3,
  BookOpen,
  Brain,
  Cpu,
  Gauge,
  LayoutDashboard,
  Monitor,
  Network,
  Search,
  Square,
  Swords,
  Trophy,
} from "lucide-react";
import type { Overview, SectionId } from "../types";
import { SECTIONS } from "../types";
import { Pill } from "./ui";

const icons = {
  overview: LayoutDashboard,
  analysis: Square,
  comparison: Network,
  versions: Swords,
  stockfish: Cpu,
  ratings: BarChart3,
  arena: Trophy,
  features: Cpu,
  training: Brain,
  datasets: BookOpen,
  performance: Gauge,
  history: Activity,
  reports: Search,
  settings: Monitor,
  board: Square,
  duel: Swords,
  engine: Cpu,
  roadmap: Network,
  activity: Activity,
  ai: Brain,
  system: Monitor,
  docs: BookOpen,
} as const;

const descriptions: Record<SectionId, string> = {
  overview: "Live project state and development snapshot.",
  analysis: "Interactive board, FEN, PGN, and live engine analysis.",
  comparison: "Compare engine identities and recorded performance.",
  versions: "Head-to-head NEXUS version comparison.",
  stockfish: "Configured benchmarks against Stockfish.",
  ratings: "Calibrated Stockfish UCI_Elo rating series.",
  arena: "Tournament setup, progress, PGNs, and reports.",
  features: "Implemented, testing, and planned engine capabilities.",
  training: "V6 NNUE labeling, training status, and model registry.",
  datasets: "PGN, FEN, evaluation, and training dataset inventory.",
  performance: "Search, benchmark, and telemetry monitoring.",
  history: "Tournament and rating-test history.",
  reports: "Version, Elo, Stockfish, and experiment reports.",
  settings: "Appearance, board, engine, and benchmark preferences.",
  board: "Legacy chess analysis workspace.",
  duel: "Legacy version duel workspace.",
  engine: "Legacy engine laboratory.",
  roadmap: "Legacy roadmap.",
  activity: "Legacy activity log.",
  ai: "Legacy AI laboratory.",
  system: "Legacy system information.",
  docs: "Project documentation.",
};

const groups: { title: string; sections: SectionId[] }[] = [
  { title: "Command", sections: ["overview", "analysis", "comparison", "versions"] },
  { title: "Benchmarking", sections: ["stockfish", "ratings", "arena", "performance"] },
  { title: "Research", sections: ["features", "training", "datasets"] },
  { title: "Records", sections: ["history", "reports", "settings"] },
];

function labelFor(id: SectionId): string {
  return SECTIONS.find(([sectionId]) => sectionId === id)?.[1] ?? id;
}

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <span className="tabular text-[11px] text-faint">
      {now.toLocaleDateString(undefined, { month: "short", day: "2-digit" })}{" "}
      {now.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
    </span>
  );
}

export function Shell({
  section,
  onSection,
  overview,
  children,
}: {
  section: SectionId;
  onSection: (section: SectionId) => void;
  overview: Overview | null;
  children: ReactNode;
}) {
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return null;
    return SECTIONS.filter(([id, label]) => label.toLowerCase().includes(needle) || id.includes(needle));
  }, [query]);

  const title = labelFor(section);
  const phase = overview?.current_phase;

  const navButton = (id: SectionId) => {
    const Icon = icons[id];
    const active = id === section;
    return (
      <button
        key={id}
        type="button"
        aria-current={active ? "page" : undefined}
        onClick={() => {
          onSection(id);
          setQuery("");
        }}
        className={`group relative flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[13px] transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
          active
            ? "bg-accent/[0.08] font-semibold text-accent"
            : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-100"
        }`}
      >
        <span
          className={`absolute left-0 top-1/2 h-5 w-[2px] -translate-y-1/2 rounded-full transition ${
            active ? "bg-accent" : "bg-transparent group-hover:bg-line"
          }`}
        />
        <Icon size={15} strokeWidth={1.9} aria-hidden="true" />
        <span className="truncate">{labelFor(id)}</span>
        {active ? <span className="ml-auto h-1.5 w-1.5 rounded-full bg-accent" /> : null}
      </button>
    );
  };

  return (
    <div className="min-h-screen text-text md:grid md:grid-cols-[264px_minmax(0,1fr)]">
      {/* Sidebar */}
      <aside className="z-30 hidden border-r border-line-soft bg-ink-2/80 md:sticky md:top-0 md:flex md:h-screen md:flex-col md:backdrop-blur-xl">
        <div className="flex items-center gap-3 px-5 pb-4 pt-5">
          <div className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-accent/20 bg-accent/10 font-mono text-lg font-bold text-accent">
            N
            <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-accent shadow-[0_0_8px_rgba(94,234,212,.9)]" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold tracking-[0.22em] text-white">NEXUS</p>
            <p className="mt-0.5 text-[10px] uppercase tracking-[0.18em] text-faint">Engine lab</p>
          </div>
        </div>

        <div className="px-4">
          <div className="relative">
            <Search size={13} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
            <input
              ref={searchRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  setQuery("");
                  searchRef.current?.blur();
                }
                if (event.key === "Enter" && filtered?.[0]) {
                  onSection(filtered[0][0]);
                  setQuery("");
                  searchRef.current?.blur();
                }
              }}
              placeholder="Jump to section"
              aria-label="Filter sections"
              className="field py-2 pl-8 pr-12 text-xs"
            />
            <kbd className="kbd absolute right-2 top-1/2 -translate-y-1/2">Ctrl K</kbd>
          </div>
        </div>

        <nav className="mt-4 flex-1 space-y-5 overflow-y-auto px-3 pb-4">
          {filtered ? (
            <div className="space-y-1">
              <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[.18em] text-faint">
                {filtered.length} match{filtered.length === 1 ? "" : "es"}
              </p>
              {filtered.length ? filtered.map(([id]) => navButton(id)) : (
                <p className="px-3 py-2 text-xs text-faint">No section matches.</p>
              )}
            </div>
          ) : (
            groups.map((group) => (
              <div key={group.title} className="space-y-1">
                <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[.18em] text-faint">
                  {group.title}
                </p>
                {group.sections.map((id) => navButton(id))}
              </div>
            ))
          )}
        </nav>

        <div className="border-t border-line-soft p-4">
          <div className="panel-inset p-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
                <span className="dot-live" /> Local workspace
              </span>
              <span className="font-mono text-[10px] text-faint">v{overview?.engine_version ?? "—"}</span>
            </div>
            <p className="mt-2 text-[10px] leading-4 text-faint">
              Searches and experiments run on this machine. No external services.
            </p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {overview ? <Pill status={overview.build_status} /> : null}
              {overview ? <Pill status={overview.test_status} /> : null}
            </div>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        {/* Mobile header */}
        <div className="flex items-center justify-between border-b border-line-soft bg-ink-2/90 px-4 py-3 backdrop-blur md:hidden">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-accent/20 bg-accent/10 font-mono text-sm font-bold text-accent">
              N
            </div>
            <div>
              <p className="text-xs font-bold tracking-[0.2em] text-white">NEXUS</p>
              <p className="text-[9px] uppercase tracking-[0.16em] text-faint">Engine lab</p>
            </div>
          </div>
          <span className="chip">v{overview?.engine_version ?? "—"}</span>
        </div>
        <nav className="flex gap-1 overflow-x-auto border-b border-line-soft bg-ink-2/70 px-2 py-2 md:hidden">
          {groups.flatMap((group) => group.sections).map((id) => {
            const active = id === section;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSection(id)}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium ${
                  active ? "bg-accent/10 text-accent" : "text-slate-400"
                }`}
              >
                {labelFor(id)}
              </button>
            );
          })}
        </nav>

        {/* Top bar */}
        <header className="sticky top-0 z-20 border-b border-line-soft bg-ink/85 px-4 py-3.5 backdrop-blur-xl md:px-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-faint">
                <span>Nexus</span>
                <span className="text-line">/</span>
                <span className="text-accent">{title}</span>
              </div>
              <p className="mt-1 hidden text-xs text-muted sm:block">{descriptions[section]}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Clock />
              {overview?.engine_version?.startsWith("6") ? (
                <span className="chip">V6 · Search, evaluation, and NNUE</span>
              ) : phase ? (
                <span className="chip">
                  Phase {phase.id} · {phase.name}
                </span>
              ) : null}
              <span className="chip font-mono text-accent">v{overview?.engine_version ?? "—"}</span>
              {overview ? <Pill status={overview.build_status} /> : null}
              {overview ? <Pill status={overview.test_status} /> : null}
            </div>
          </div>
        </header>

        <main key={section} className="fade-in mx-auto w-full max-w-[1560px] flex-1 space-y-5 px-4 py-5 md:px-7 md:py-7">
          {children}
        </main>

        <footer className="border-t border-line-soft px-4 py-3 text-[10px] text-faint md:px-7">
          NEXUS · local-first chess engine research · measurements are reported with their configuration.
        </footer>
      </div>
    </div>
  );
}
