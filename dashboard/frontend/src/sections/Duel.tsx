import { useEffect, useMemo, useState } from "react";
import { Chessboard } from "react-chessboard";
import {
  EmptyState,
  Loading,
  Notice,
  Panel,
  Pill,
  ProgressBar,
  SectionHeading,
  Stat,
} from "../components/ui";

type DuelStatus =
  | "starting"
  | "running"
  | "stopping"
  | "stopped"
  | "completed"
  | "error"
  | "interrupted";

interface DuelSearch {
  engine: "candidate" | "baseline";
  bestmove: string;
  depth: number;
  score_cp_white: number;
  mate_white: number | null;
  nodes: number;
  nps: number;
  elapsed_ms: number;
  pv: string[];
}

interface DuelMove {
  ply: number;
  number: number;
  color: "w" | "b";
  engine: "candidate" | "baseline" | "opening";
  uci: string;
  san: string;
  fen_after: string;
  search: DuelSearch | null;
}

interface DuelGameSummary {
  number: number;
  candidate_color: "w" | "b";
  opening: string;
  result: string;
  termination: string;
  plies: number;
  candidate_points: number | null;
}

interface DuelState {
  schema: string;
  run_id: string;
  status: DuelStatus;
  error: string | null;
  started_at: string;
  updated_at: string;
  games_requested: number;
  games_completed: number;
  current_game: number;
  time_control?: "movetime" | "clock";
  movetime_ms: number;
  initial_ms?: number;
  increment_ms?: number;
  clocks?: { w: number; b: number } | null;
  candidate: { label: string; sha256: string };
  baseline: { label: string; sha256: string };
  results: {
    candidate_wins: number;
    baseline_wins: number;
    draws: number;
    unfinished: number;
  };
  score_rate: number | null;
  score_rate_wilson_95_interval: [number, number] | null;
  board: { fen: string; turn: "w" | "b"; ply: number };
  last_move: DuelMove | null;
  game: {
    number: number;
    candidate_color: "w" | "b";
    opening: string;
    result: string | null;
    termination: string | null;
    plies: number;
  } | null;
  moves: DuelMove[];
  history: DuelGameSummary[];
  search: { candidate: DuelSearch | null; baseline: DuelSearch | null };
  pgn_path: string | null;
  strength_improvement_demonstrated: boolean;
}

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

function formatScore(search: DuelSearch | null): string {
  if (!search) return "—";
  if (search.mate_white !== null) {
    return `${search.mate_white > 0 ? "+" : "-"}M${Math.abs(search.mate_white)}`;
  }
  const pawns = search.score_cp_white / 100;
  return `${pawns >= 0 ? "+" : "-"}${Math.abs(pawns).toFixed(2)}`;
}

function formatInterval(interval: [number, number] | null): string {
  if (!interval) return "Not enough decided games";
  return `${(interval[0] * 100).toFixed(1)}% to ${(interval[1] * 100).toFixed(1)}%`;
}

function formatClock(ms: number | null): string {
  if (ms === null) return "—";
  const clamped = Math.max(0, ms);
  if (clamped < 10_000) return `${(clamped / 1000).toFixed(1)}s`;
  const totalSeconds = Math.floor(clamped / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function clockRemaining(duel: DuelState | null, side: "w" | "b", now: number): number | null {
  if (!duel?.clocks) return null;
  let remaining = duel.clocks[side];
  const thinking =
    duel.status === "running" &&
    duel.game !== null &&
    duel.game.result === null &&
    duel.board.turn === side;
  if (thinking) {
    const last = Date.parse(duel.updated_at);
    if (Number.isFinite(last)) remaining -= Math.max(0, now - last);
  }
  return Math.max(0, remaining);
}

function resultText(game: DuelGameSummary, candidateLabel: string, baselineLabel: string): string {
  if (game.result === "*") return "Unfinished";
  if (game.result === "1/2-1/2") return "Draw";
  const candidateWon =
    (game.result === "1-0" && game.candidate_color === "w") ||
    (game.result === "0-1" && game.candidate_color === "b");
  return candidateWon ? `${candidateLabel} win` : `${baselineLabel} win`;
}

function resultTone(game: DuelGameSummary, candidateLabel: string): string {
  if (game.result === "*") return "text-faint";
  if (game.result === "1/2-1/2") return "text-muted";
  return resultText(game, candidateLabel, "baseline") === `${candidateLabel} win` ? "text-accent" : "text-danger";
}

function statusLine(duel: DuelState | null): string {
  if (!duel) return "No version duel has run yet.";
  if (duel.status === "starting") return "Launching both engines...";
  if (duel.status === "stopping") return "Stopping after the current move...";
  if (duel.status === "stopped") {
    return `Stopped with ${duel.games_completed}/${duel.games_requested} completed games.`;
  }
  if (duel.status === "interrupted") return "Interrupted by a backend restart. Start a new duel.";
  if (duel.status === "error") return duel.error ?? "The duel stopped with an error.";
  if (duel.status === "completed") return `All ${duel.games_requested} games finished.`;
  if (!duel.game) return "Waiting for the first engine move...";
  const colour = duel.game.candidate_color === "w" ? "White" : "Black";
  return `Game ${duel.game.number}/${duel.games_requested} - ${duel.game.opening} - ${duel.candidate.label} ${colour}`;
}

function engineTag(engine: DuelMove["engine"], candidateLabel: string, baselineLabel: string): { label: string; tone: string } {
  if (engine === "candidate") return { label: candidateLabel, tone: "text-accent" };
  if (engine === "baseline") return { label: baselineLabel, tone: "text-cyan" };
  return { label: "book", tone: "text-faint" };
}

function SearchCard({
  label,
  search,
  tone,
}: {
  label: string;
  search: DuelSearch | null;
  tone: "accent" | "cyan";
}) {
  const accent = tone === "accent" ? "text-accent" : "text-cyan";
  const dot = tone === "accent" ? "bg-accent" : "bg-cyan";
  return (
    <div className="panel-inset px-3.5 py-3">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
          <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
          {label}
        </p>
        <span className="chip">{search ? `depth ${search.depth}` : "idle"}</span>
      </div>
      <p className={`mt-2 font-mono text-2xl font-semibold leading-none ${accent}`}>
        {formatScore(search)}
      </p>
      <div className="mt-3 grid grid-cols-3 gap-2 text-[10px]">
        <div>
          <p className="eyebrow">Nodes</p>
          <p className="mt-1 font-mono text-slate-300">
            {search ? search.nodes.toLocaleString() : "—"}
          </p>
        </div>
        <div>
          <p className="eyebrow">NPS</p>
          <p className="mt-1 font-mono text-slate-300">
            {search ? search.nps.toLocaleString() : "—"}
          </p>
        </div>
        <div>
          <p className="eyebrow">Time</p>
          <p className="mt-1 font-mono text-slate-300">
            {search ? `${search.elapsed_ms.toFixed(0)} ms` : "—"}
          </p>
        </div>
      </div>
      <p className="mt-2 truncate font-mono text-[10px] text-faint" title={search?.pv.join(" ")}>
        {search?.pv.length ? search.pv.slice(0, 8).join(" ") : "No search recorded yet."}
      </p>
    </div>
  );
}

export function DuelSection() {
  const [duel, setDuel] = useState<DuelState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [games, setGames] = useState(10);
  const [movetime, setMovetime] = useState(200);
  const [timeMode, setTimeMode] = useState<"movetime" | "clock">("movetime");
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let cancelled = false;
    let timer = 0;

    async function load() {
      try {
        const response = await fetch("/api/duel/current");
        if (!response.ok) throw new Error(`Request failed (${response.status})`);
        const body = (await response.json()) as DuelState | null;
        if (!cancelled) {
          setDuel(body);
          setError(null);
        }
      } catch (reason) {
        if (!cancelled) {
          setError(reason instanceof Error ? reason.message : "Could not read the duel state.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
          timer = window.setTimeout(load, 500);
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!duel) return;
    setTimeMode(duel.time_control === "clock" ? "clock" : "movetime");
  }, [duel?.run_id]);

  useEffect(() => {
    if (!duel) return;
    if (
      duel.status === "starting" ||
      duel.status === "running" ||
      duel.status === "stopping"
    ) {
      setGames(duel.games_requested);
      if (duel.time_control !== "clock") setMovetime(duel.movetime_ms);
    }
  }, [duel?.run_id, duel?.status]);

  const active =
    duel?.status === "starting" ||
    duel?.status === "running" ||
    duel?.status === "stopping";

  useEffect(() => {
    if (!active || duel?.time_control !== "clock") return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [active, duel?.time_control]);

  const results = duel?.results;
  const scorePercent =
    duel?.score_rate === null || duel?.score_rate === undefined
      ? null
      : duel.score_rate * 100;

  const progress =
    duel && duel.games_requested > 0 ? (100 * duel.games_completed) / duel.games_requested : 0;

  const moveRows = useMemo(() => {
    const moves = duel?.moves ?? [];
    return Array.from({ length: Math.ceil(moves.length / 2) }, (_, index) => [
      moves[index * 2],
      moves[index * 2 + 1],
    ] as const);
  }, [duel?.moves]);

  const squareStyles = useMemo(() => {
    const move = duel?.last_move;
    if (!move) return {};
    return {
      [move.uci.slice(0, 2)]: { backgroundColor: "rgba(94,234,212,0.24)" },
      [move.uci.slice(2, 4)]: { backgroundColor: "rgba(94,234,212,0.4)" },
    };
  }, [duel?.last_move]);

  function changeTimeMode(mode: "movetime" | "clock") {
    setTimeMode(mode);
    setGames((current) => {
      if (mode === "clock") return current === 1 ? current : 1;
      return current >= 2 && current % 2 === 0 ? current : 10;
    });
  }

  async function startDuel() {
    setBusy(true);
    setError(null);
    try {
      const payload =
        timeMode === "clock"
          ? { games, time_control: "clock", initial_ms: 600_000, increment_ms: 0 }
          : { games, time_control: "movetime", movetime_ms: movetime };
      const response = await fetch("/api/duel/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const detail =
          typeof body === "object" && body !== null && "detail" in body
            ? String((body as { detail: unknown }).detail)
            : `Request failed (${response.status})`;
        throw new Error(detail);
      }
      setDuel(body as DuelState);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not start the duel.");
    } finally {
      setBusy(false);
    }
  }

  async function stopDuel() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/duel/stop", { method: "POST" });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const detail =
          typeof body === "object" && body !== null && "detail" in body
            ? String((body as { detail: unknown }).detail)
            : `Request failed (${response.status})`;
        throw new Error(detail);
      }
      setDuel(body as DuelState);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not stop the duel.");
    } finally {
      setBusy(false);
    }
  }

  const history = duel?.history ?? [];
  const timeChip = duel
    ? duel.time_control === "clock"
      ? `${Math.round((duel.initial_ms ?? 0) / 60000)}+${Math.round((duel.increment_ms ?? 0) / 1000)} min`
      : `${duel.movetime_ms} ms/move`
    : timeMode === "clock"
      ? "10+0 min"
      : `${movetime} ms/move`;

  return (
    <div className="space-y-5">
      <SectionHeading
        eyebrow="Command"
        title="Version duel"
        description="Watch the current build play the preserved 0.4.0 engine, one real UCI search at a time."
        action={
          <>
            <span className="chip">{duel ? `${duel.candidate.label} vs ${duel.baseline.label}` : "V5 vs V4"}</span>
            <Pill status={duel?.status ?? "not_started"} />
          </>
        }
      />

      <section className="panel panel-glow px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="eyebrow">Live match</p>
            <h3 className="mt-1 text-lg font-semibold tracking-tight text-white">
              {statusLine(duel)}
            </h3>
            <p className="mt-1 text-xs leading-5 text-muted" aria-live="polite">
              {duel
                ? `${duel.candidate.label} vs ${duel.baseline.label}. Colours alternate each game; openings repeat in colour-swapped pairs.`
                : "The current build plays the frozen 0.4.0 binary. Every move is recorded with search telemetry."}
            </p>
          </div>
          <span className="chip">{timeChip}</span>
        </div>
        <ProgressBar value={progress} className="mt-3" />
        {duel?.time_control === "clock" ? (
          <div className="mt-3 grid grid-cols-2 gap-2">
            {(["w", "b"] as const).map((side) => {
              const remaining = clockRemaining(duel, side, now);
              const thinking =
                duel.status === "running" &&
                duel.game !== null &&
                duel.game.result === null &&
                duel.board.turn === side;
              return (
                <div key={side} className="panel-inset flex items-baseline justify-between px-3 py-2">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                    {side === "w" ? "White" : "Black"} clock
                  </span>
                  <span className={`font-mono text-xl font-semibold ${thinking ? "text-accent" : "text-slate-200"}`}>
                    {formatClock(remaining)}
                  </span>
                </div>
              );
            })}
          </div>
        ) : null}
      </section>

      {duel?.status === "completed" && !duel.strength_improvement_demonstrated ? (
        <Notice tone="warn">
          All games finished, but the score interval does not clear 50%. This short match does not
          demonstrate a strength improvement.
        </Notice>
      ) : null}
      {duel?.status === "interrupted" ? (
        <Notice tone="warn">
          The saved session was interrupted by a backend restart. Completed games remain on disk; start
          a new duel to continue watching.
        </Notice>
      ) : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {duel?.status === "error" && duel.error ? <Notice tone="danger">{duel.error}</Notice> : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Stat
          label={`${duel?.candidate.label ?? "V5"} wins`}
          value={results?.candidate_wins ?? 0}
          tone="accent"
          detail={duel?.candidate.label}
        />
        <Stat label="Draws" value={results?.draws ?? 0} detail="Threefold and fifty-move counted" />
        <Stat
          label={`${duel?.baseline.label ?? "V4"} wins`}
          value={results?.baseline_wins ?? 0}
          tone="cyan"
          detail={duel?.baseline.label}
        />
        <Stat
          label={`${duel?.candidate.label ?? "V5"} score`}
          value={scorePercent === null ? "—" : `${scorePercent.toFixed(1)}%`}
          tone={scorePercent !== null && scorePercent >= 50 ? "accent" : "neutral"}
          detail={`95% interval ${formatInterval(duel?.score_rate_wilson_95_interval ?? null)}`}
        />
        <Stat
          label="Progress"
          value={`${duel?.games_completed ?? 0}/${duel?.games_requested ?? games}`}
          detail={
            duel && duel.current_game <= duel.games_requested
              ? `Game ${duel.current_game}`
              : "Awaiting start"
          }
        />
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(340px,.85fr)]">
        <Panel
          title="Live board"
          eyebrow="Candidate vs baseline"
          action={
            <span className="chip">
              {duel ? `${duel.moves.length} plies` : "No game"}
            </span>
          }
        >
          {loading && !duel ? (
            <Loading label="Reading the saved duel state..." />
          ) : (
            <div className="mx-auto w-full max-w-[620px] overflow-hidden rounded-xl bg-[#0e1216] p-2 ring-1 ring-white/10">
              <Chessboard
                options={{
                  id: "nexus-version-duel-board",
                  position: duel?.board.fen ?? START_FEN,
                  boardOrientation: "white",
                  allowDragging: false,
                  showAnimations: true,
                  animationDurationInMs: 180,
                  darkSquareStyle: { backgroundColor: "#567565" },
                  lightSquareStyle: { backgroundColor: "#e7e8d8" },
                  squareStyles,
                }}
              />
            </div>
          )}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <span>
              {duel?.game
                ? `${duel.game.opening} - ${duel.candidate.label} ${duel.game.candidate_color === "w" ? "White" : "Black"}`
                : "No game in progress"}
            </span>
            <span className="font-mono text-faint">
              {duel?.game?.result ? `Result ${duel.game.result}` : "Live"}
            </span>
          </div>
          <div className="mt-3 grid max-h-56 grid-cols-2 gap-x-4 gap-y-1 overflow-y-auto rounded-lg bg-[#10151a] p-3 font-mono text-xs">
            {moveRows.map(([white, black], index) => (
              <div key={index} className="contents">
                <span className="text-slate-300">
                  <span className="mr-2 text-slate-600">{index + 1}.</span>
                  {white ? (
                    <>
                      {white.san}{" "}
                      <span className={engineTag(white.engine, duel?.candidate.label ?? "V5", duel?.baseline.label ?? "V4").tone}>
                        {engineTag(white.engine, duel?.candidate.label ?? "V5", duel?.baseline.label ?? "V4").label}
                      </span>
                    </>
                  ) : (
                    ""
                  )}
                </span>
                <span className="text-slate-400">
                  {black ? (
                    <>
                      {black.san}{" "}
                      <span className={engineTag(black.engine, duel?.candidate.label ?? "V5", duel?.baseline.label ?? "V4").tone}>
                        {engineTag(black.engine, duel?.candidate.label ?? "V5", duel?.baseline.label ?? "V4").label}
                      </span>
                    </>
                  ) : (
                    ""
                  )}
                </span>
              </div>
            ))}
            {moveRows.length === 0 ? (
              <p className="col-span-2 py-4 text-slate-500">
                Moves appear as soon as the first engine search completes.
              </p>
            ) : null}
          </div>
        </Panel>

        <div className="space-y-5">
          <Panel title="Duel control" eyebrow="Fixed limits">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs text-muted">
                Time control
                <select
                  value={timeMode}
                  onChange={(event) => changeTimeMode(event.target.value as "movetime" | "clock")}
                  disabled={active || busy}
                  className="field mt-1.5"
                >
                  <option value="movetime">Time per move</option>
                  <option value="clock">10 min game (10+0)</option>
                </select>
              </label>
              {timeMode === "movetime" ? (
                <label className="block text-xs text-muted">
                  Time per move
                  <select
                    value={movetime}
                    onChange={(event) => setMovetime(Number(event.target.value))}
                    disabled={active || busy}
                    className="field mt-1.5"
                  >
                    <option value={100}>100 ms</option>
                    <option value={200}>200 ms</option>
                    <option value={500}>500 ms</option>
                  </select>
                </label>
              ) : (
                <div className="rounded-lg bg-white/[0.04] px-3 py-2 text-[11px] leading-5 text-muted">
                  10 minutes per side, no increment. Clocks start after the opening.
                </div>
              )}
              <label className="block text-xs text-muted">
                Games
                <select
                  value={games}
                  onChange={(event) => setGames(Number(event.target.value))}
                  disabled={active || busy}
                  className="field mt-1.5"
                >
                  {timeMode === "clock" ? (
                    <>
                      <option value={1}>1 game</option>
                      <option value={2}>2 games</option>
                      <option value={4}>4 games</option>
                      <option value={10}>10 games</option>
                    </>
                  ) : (
                    <>
                      <option value={2}>2 games</option>
                      <option value={10}>10 games</option>
                      <option value={20}>20 games</option>
                      <option value={40}>40 games</option>
                    </>
                  )}
                </select>
              </label>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void startDuel()}
                disabled={active || busy}
              >
                {duel?.status === "completed" || duel?.status === "stopped" || duel?.status === "interrupted"
                  ? "Run another duel"
                  : "Start duel"}
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => void stopDuel()}
                disabled={!active || busy}
              >
                Stop
              </button>
            </div>
            <p className="mt-3 text-[11px] leading-5 text-faint">
              Both engines receive the same time control. The candidate uses the current{" "}
              <code className="font-mono">build/nexus.exe</code>; the baseline is the preserved
              <code className="ml-1 font-mono">build/opponents/baseline-0.4.0-v4/nexus.exe</code>.
            </p>
            <p className="mt-2 text-[11px] leading-5 text-faint">
              Finished games are saved to <code className="font-mono">experiments/version_duel/</code>{" "}
              with PGN and search telemetry.
            </p>
          </Panel>

          <SearchCard
            label={duel?.candidate.label ?? "NEXUS V5"}
            search={duel?.search.candidate ?? null}
            tone="accent"
          />
          <SearchCard
            label={duel?.baseline.label ?? "NEXUS V4"}
            search={duel?.search.baseline ?? null}
            tone="cyan"
          />
        </div>
      </div>

      <Panel
        title="Game history"
        eyebrow="Saved results"
        action={
          <span className="text-xs text-faint">
            {duel?.pgn_path ?? (history.length ? `${history.length} saved games` : "No PGN yet")}
          </span>
        }
      >
        <div className="max-h-64 overflow-y-auto rounded-lg border border-line-soft">
          {history.map((game) => (
            <div
              key={game.number}
              className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft px-3 py-2 last:border-0"
            >
              <span className="font-mono text-xs text-slate-300">
                Game {game.number} - {duel?.candidate.label ?? "V5"} {game.candidate_color === "w" ? "White" : "Black"}
              </span>
              <span className="text-xs text-muted">{game.opening}</span>
              <span className={`text-xs font-semibold ${resultTone(game, duel?.candidate.label ?? "V5")}`}>{resultText(game, duel?.candidate.label ?? "V5", duel?.baseline.label ?? "V4")}</span>
              <span className="font-mono text-[10px] text-faint">
                {game.plies} plies - {game.termination}
              </span>
            </div>
          ))}
          {history.length === 0 ? (
            <div className="p-3">
              <EmptyState
                title="No completed games yet"
                detail="Start a duel to watch the first game and write its result here."
              />
            </div>
          ) : null}
        </div>
      </Panel>
    </div>
  );
}
