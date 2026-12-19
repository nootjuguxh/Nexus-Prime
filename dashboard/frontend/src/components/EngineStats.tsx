import type { EngineStatus } from "../types";

const labels: Record<string, string> = {
  search_depth: "Search depth",
  nodes: "Nodes searched",
  nodes_per_second: "Nodes per second",
  evaluation: "Evaluation",
  principal_variation: "Principal variation",
  best_move: "Best move",
  search_time_ms: "Search time",
  transposition_table: "Transposition table",
};

function display(field: { available: boolean; value: string | number | null } | undefined): string {
  if (!field || !field.available || field.value === null || field.value === "") {
    return "Unavailable";
  }
  return String(field.value);
}

export function EngineStats({ engine }: { engine: EngineStatus }) {
  const entries = Object.entries(engine.statistics);
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {entries.map(([key, field]) => (
          <div key={key} className="rounded-md border border-line bg-ink px-3 py-2">
            <p className="text-xs uppercase tracking-wide text-muted">{labels[key] ?? key}</p>
            <p className="mt-1 font-mono text-sm">{display(field)}</p>
          </div>
        ))}
      </div>
      <p className="text-sm leading-6 text-muted">
        Search is not running. Statistics stay blank until the engine reports them.
      </p>
    </div>
  );
}
