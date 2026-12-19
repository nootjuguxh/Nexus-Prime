import { type FormEvent, useState } from "react";
import { useApi } from "../api";
import { EngineStats } from "../components/EngineStats";
import {
  Loading,
  Notice,
  Panel,
  SectionHeading,
  Stat,
} from "../components/ui";
import type { EngineStatus } from "../types";

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const KIWIPETE = "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1";
const ENDGAME = "8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1";

const presets = [
  { label: "Start position", fen: START_FEN },
  { label: "Kiwipete", fen: KIWIPETE },
  { label: "Endgame study", fen: ENDGAME },
];

interface SearchResult {
  bestmove: string | null;
  info: string;
  score_cp: number;
  score_mate: number | null;
  depth: number;
  nodes: number;
  nps: number;
  elapsed_ms: number;
  pv: string;
}

function scoreText(result: SearchResult): string {
  if (result.score_mate !== null) {
    return `${result.score_mate >= 0 ? "+" : ""}M${Math.abs(result.score_mate)}`;
  }
  const pawns = result.score_cp / 100;
  return `${pawns >= 0 ? "+" : ""}${pawns.toFixed(2)}`;
}

export function EngineSection() {
  const { data, error } = useApi<EngineStatus>("/api/engine");
  const [fen, setFen] = useState(START_FEN);
  const [movetime, setMovetime] = useState(500);
  const [hashEntries, setHashEntries] = useState(65536);
  const [busy, setBusy] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [result, setResult] = useState<SearchResult | null>(null);

  if (!data && error) return <Notice tone="danger">{error}</Notice>;
  if (!data) return <Loading label="Loading engine status…" />;

  async function runSearch(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setSearchError(null);
    try {
      const response = await fetch("/api/engine/move", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fen, movetime_ms: movetime, hash_entries: hashEntries }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(body?.detail ?? `Search failed (${response.status}).`);
      }
      setResult(body as SearchResult);
    } catch (reason) {
      setSearchError(reason instanceof Error ? reason.message : "Search failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <SectionHeading
        eyebrow="Engine laboratory"
        title="Identity and live search telemetry"
        description="The search panel spawns the built engine, sends UCI commands, and returns the real info line and best move. Nothing here is simulated."
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Status"
          value={data.running_search ? "Searching" : "Idle"}
          detail="A live search is synchronous and short-lived."
          tone={data.running_search ? "accent" : "neutral"}
        />
        <Stat label="Version" value={data.version ?? "Unavailable"} detail="Read from the version header." tone="cyan" />
        <Stat
          label="Executable"
          value={data.executable.found ? "Built" : "Missing"}
          detail={data.executable.path}
          tone={data.executable.found ? "accent" : "danger"}
        />
        <Stat
          label="Recorded exit code"
          value={data.executable.exit_code === null ? "—" : String(data.executable.exit_code)}
          detail={data.executable.found ? "From the last probe." : "Build the engine first."}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <Panel eyebrow="POST /api/engine/move" title="Run a live search">
          <form onSubmit={(event) => void runSearch(event)} className="space-y-3">
            <div>
              <label className="field-label" htmlFor="engine-fen">
                FEN position
              </label>
              <textarea
                id="engine-fen"
                value={fen}
                onChange={(event) => setFen(event.target.value)}
                rows={3}
                spellCheck={false}
                className="field resize-y font-mono text-[11px] leading-5"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {presets.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  className={`chip transition ${
                    fen === preset.fen ? "border-accent/30 bg-accent/10 text-accent" : "hover:border-line"
                  }`}
                  onClick={() => setFen(preset.fen)}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="field-label" htmlFor="engine-movetime">
                  Movetime
                </label>
                <select
                  id="engine-movetime"
                  className="field"
                  value={movetime}
                  onChange={(event) => setMovetime(Number(event.target.value))}
                >
                  {[100, 200, 500, 1000, 2000, 5000].map((value) => (
                    <option key={value} value={value}>
                      {value} ms
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label" htmlFor="engine-hash">
                  Hash entries
                </label>
                <select
                  id="engine-hash"
                  className="field"
                  value={hashEntries}
                  onChange={(event) => setHashEntries(Number(event.target.value))}
                >
                  {[4096, 16384, 65536, 262144, 1048576].map((value) => (
                    <option key={value} value={value}>
                      {value.toLocaleString()}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {searchError ? <Notice tone="danger">{searchError}</Notice> : null}
            <button type="submit" className="btn btn-primary w-full" disabled={busy || !fen.trim()}>
              {busy ? "Searching…" : "Run engine search"}
            </button>
            <p className="text-[11px] leading-5 text-faint">
              Scores are from the side to move. Mate scores are reported as M-distances. The server enforces a
              50–10000 ms range and validates the FEN.
            </p>
          </form>
        </Panel>

        <Panel
          eyebrow="Real output"
          title="Search telemetry"
          action={result ? <span className="chip font-mono">{result.elapsed_ms} ms</span> : null}
        >
          {result ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Stat label="Depth" value={result.depth} tone="accent" />
                <Stat label="Score" value={scoreText(result)} detail={result.score_mate !== null ? "Mate distance" : "Centipawns / 100"} tone="cyan" />
                <Stat label="Nodes" value={result.nodes.toLocaleString()} />
                <Stat label="NPS" value={result.nps.toLocaleString()} />
              </div>
              <div className="panel-inset px-3.5 py-3">
                <p className="eyebrow">Best move</p>
                <p className="mt-1 font-mono text-xl font-semibold text-accent">{result.bestmove ?? "—"}</p>
              </div>
              <div className="panel-inset px-3.5 py-3">
                <p className="eyebrow">Principal variation</p>
                <p className="mt-1.5 break-words font-mono text-[11px] leading-5 text-slate-300">
                  {result.pv || "No PV reported."}
                </p>
              </div>
              <details className="group">
                <summary className="cursor-pointer text-[11px] font-medium text-faint hover:text-muted">
                  Raw final info line
                </summary>
                <pre className="mt-2 overflow-x-auto rounded-lg border border-line-soft bg-ink px-3 py-2 font-mono text-[10px] leading-5 text-slate-400">
                  {result.info || "No info line reported."}
                </pre>
              </details>
            </div>
          ) : (
            <div className="panel-inset flex min-h-[260px] flex-col items-center justify-center px-6 py-10 text-center">
              <span className="dot-live mb-4" />
              <p className="text-sm font-medium text-slate-300">No search run in this session</p>
              <p className="mt-1 max-w-xs text-xs leading-5 text-faint">
                Run a search to replace this placeholder with the engine&apos;s real depth, nodes, NPS, score, and PV.
              </p>
            </div>
          )}
        </Panel>
      </div>

      <Panel eyebrow="Identity probe" title="Recorded engine statistics">
        <EngineStats engine={data} />
      </Panel>

      <Panel eyebrow="Stdout" title="Executable output">
        {data.executable.stdout ? (
          <pre className="overflow-x-auto rounded-lg border border-line-soft bg-ink px-3 py-3 font-mono text-[11px] leading-5 text-slate-300">
            {data.executable.stdout}
          </pre>
        ) : (
          <p className="text-sm text-muted">
            {data.executable.found
              ? "The executable produced no output."
              : "Build the engine before an output can be shown."}
          </p>
        )}
        {data.executable.stderr ? (
          <pre className="mt-2 overflow-x-auto rounded-lg border border-danger/20 bg-danger/[0.05] px-3 py-3 font-mono text-[11px] text-danger">
            {data.executable.stderr}
          </pre>
        ) : null}
        {data.executable.exit_code !== null ? (
          <p className="mt-2 font-mono text-[11px] text-faint">Exit code {data.executable.exit_code}</p>
        ) : null}
      </Panel>
    </div>
  );
}
