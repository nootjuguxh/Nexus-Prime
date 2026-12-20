import { useMemo, useState } from "react";
import { useApi } from "../api";
import { EmptyState, Notice, Panel, SectionHeading, Stat } from "../components/ui";

interface ComparisonRun {
  candidate?: { label: string };
  baseline?: { label: string };
  games_completed?: number;
  games_requested?: number;
  results?: { candidate_wins: number; baseline_wins: number; draws: number };
  score_rate?: number | null;
  score_rate_wilson_95_interval?: [number, number] | null;
  status?: string;
}

export function EngineComparisonSection() {
  const duel = useApi<ComparisonRun | null>("/api/duel/current");
  const [left, setLeft] = useState("5.0.0");
  const [right, setRight] = useState("6.0.0-dev");

  const compatible = useMemo(() => left !== right, [left, right]);
  const run = duel.data;
  const results = run?.results;

  return (
    <div className="space-y-5">
      <SectionHeading
        eyebrow="Engine comparison"
        title="Identity and build comparison"
        description="Compare recorded engines only when the executable, time control, opening set, hash, and hardware are compatible."
        action={<span className="chip">Real data when available</span>}
      />

      {!compatible ? (
        <Notice tone="danger">Select two different engine versions.</Notice>
      ) : (
        <Notice tone="info">
          Comparison settings are not assumed to be compatible across saved runs. Confirm the configuration before interpreting results.
        </Notice>
      )}

      <Panel eyebrow="Comparison control" title="Version selection">
        <div className="grid gap-3 md:grid-cols-[1fr_auto_1fr] md:items-end">
          <label>
            <span className="field-label">Left engine</span>
            <select className="field" value={left} onChange={(event) => setLeft(event.target.value)}>
              <option>0.1.0</option>
              <option>0.2.0</option>
              <option>0.3.0</option>
              <option>0.4.0-dev</option>
              <option>0.5.0</option>
              <option>5.0.0</option>
              <option>6.0.0-dev</option>
            </select>
          </label>
          <span className="pb-2 text-center font-mono text-xs text-faint">VERSUS</span>
          <label>
            <span className="field-label">Right engine</span>
            <select className="field" value={right} onChange={(event) => setRight(event.target.value)}>
              <option>0.1.0</option>
              <option>0.2.0</option>
              <option>0.3.0</option>
              <option>0.4.0-dev</option>
              <option>0.5.0</option>
              <option>5.0.0</option>
              <option>6.0.0-dev</option>
            </select>
          </label>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button className="btn btn-primary" disabled={!compatible}>Configure match</button>
          <button className="btn btn-ghost" disabled>Start comparison</button>
          <span className="chip">Awaiting integration</span>
        </div>
      </Panel>

      {duel.error ? <Notice tone="warn">No live duel API data: {duel.error}</Notice> : null}

      {run && results ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Games" value={`${run.games_completed ?? 0}/${run.games_requested ?? 0}`} />
            <Stat label={`${run.candidate?.label ?? "Candidate"} wins`} value={results.candidate_wins} tone="accent" />
            <Stat label="Draws" value={results.draws} />
            <Stat label={`${run.baseline?.label ?? "Baseline"} wins`} value={results.baseline_wins} tone="warn" />
          </div>
          <Panel eyebrow="Most recent recorded duel" title="Head-to-head summary">
            <div className="grid gap-3 md:grid-cols-3">
              <Stat label="Score" value={run.score_rate === null || run.score_rate === undefined ? "Not measured" : `${(run.score_rate * 100).toFixed(1)}%`} />
              <Stat label="95% interval" value={run.score_rate_wilson_95_interval ? `${(run.score_rate_wilson_95_interval[0] * 100).toFixed(1)}–${(run.score_rate_wilson_95_interval[1] * 100).toFixed(1)}%` : "Unavailable"} />
              <Stat label="Status" value={run.status ?? "Unknown"} />
            </div>
          </Panel>
        </>
      ) : (
        <EmptyState title="No compatible version match is selected" detail="Saved duel data can appear here once the selected identities match the existing run configuration." />
      )}
    </div>
  );
}
