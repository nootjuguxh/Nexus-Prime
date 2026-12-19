import { useMemo, useState } from "react";
import { useApi } from "../api";
import { EmptyState, Notice, Panel, SectionHeading, Stat } from "../components/ui";

interface ArenaHistory {
  run_id: string;
  status: string;
  games_completed: number;
  total_games: number;
  created_at?: string;
  config?: { movetime_ms?: number; nexus?: string; stockfish?: string };
}

export function GameHistorySection() {
  const arena = useApi<ArenaHistory | null>("/api/arena/current");
  const ratings = useApi<{ run_id: string; status: string; games_completed: number; settings: { total_rated_games: number } } | null>("/api/ratings/current");
  const duel = useApi<{ run_id: string; status: string; games_completed: number; games_requested: number } | null>("/api/duel/current");
  const [query, setQuery] = useState("");

  const rows = useMemo(() => {
    const result = [
      arena.data ? { id: arena.data.run_id, kind: "Stockfish arena", opponent: arena.data.config?.stockfish ?? "Stockfish", progress: `${arena.data.games_completed}/${arena.data.total_games}`, status: arena.data.status, date: arena.data.created_at ?? "Saved locally" } : null,
      ratings.data ? { id: ratings.data.run_id, kind: "Elo rating test", opponent: "Stockfish UCI_Elo levels", progress: `${ratings.data.games_completed}/${ratings.data.settings.total_rated_games}`, status: ratings.data.status, date: "Saved locally" } : null,
      duel.data ? { id: duel.data.run_id, kind: "Version duel", opponent: "NEXUS versions", progress: `${duel.data.games_completed}/${duel.data.games_requested}`, status: duel.data.status, date: "Saved locally" } : null,
    ].filter((row): row is NonNullable<typeof row> => row !== null);
    return result.filter((row) => `${row.id} ${row.kind} ${row.opponent}`.toLowerCase().includes(query.toLowerCase()));
  }, [arena.data, ratings.data, duel.data, query]);

  return (
    <div className="space-y-5">
      <SectionHeading eyebrow="Historical records" title="Game History" description="Tournament, rating, arena, and version-duel records with saved configuration." action={<input className="field w-52" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search history" />} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Arena" value={arena.data ? `${arena.data.games_completed}/${arena.data.total_games}` : "None"} />
        <Stat label="Rating run" value={ratings.data ? `${ratings.data.games_completed}/${ratings.data.settings.total_rated_games}` : "None"} />
        <Stat label="Version duel" value={duel.data ? `${duel.data.games_completed}/${duel.data.games_requested}` : "None"} />
      </div>
      {arena.error || ratings.error || duel.error ? <Notice tone="warn">One or more historical APIs are unavailable. Available records are still shown.</Notice> : null}
      <Panel title="Experiment history">
        {rows.length ? (
          <div className="overflow-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead><tr className="border-b border-line-soft text-[10px] uppercase tracking-[.16em] text-faint"><th className="py-2">Run ID</th><th>Type</th><th>Opponent</th><th>Progress</th><th>Status</th><th>Date</th></tr></thead>
              <tbody className="divide-y divide-line-soft">
                {rows.map((row) => <tr key={row.id}><td className="py-3 font-mono text-[11px] text-accent">{row.id}</td><td className="text-slate-300">{row.kind}</td><td className="text-muted">{row.opponent}</td><td className="font-mono text-slate-300">{row.progress}</td><td className="text-slate-300">{row.status}</td><td className="text-faint">{row.date}</td></tr>)}
              </tbody>
            </table>
          </div>
        ) : <EmptyState title="No matching history" detail="No current API run matches the search. Older runs remain in experiment folders until a history backend is added." />}
      </Panel>
    </div>
  );
}
