import { Chess } from "chess.js";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Chessboard } from "react-chessboard";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Loading,
  Notice,
  Panel,
  Pill,
  ProgressBar,
  SectionHeading,
  Stat,
} from "../components/ui";
import type { RatingTournament } from "../types";

async function fetchRun(): Promise<RatingTournament | null> {
  const response = await fetch("/api/ratings/current");
  if (!response.ok) throw new Error(`Could not load rating tournament (${response.status}).`);
  return response.json() as Promise<RatingTournament | null>;
}

function intervalText(interval: [number | null, number | null] | null): string {
  if (!interval) return "Not yet measured";
  const lower = interval[0] === null ? "−∞" : Math.round(interval[0]).toLocaleString();
  const upper = interval[1] === null ? "+∞" : Math.round(interval[1]).toLocaleString();
  return `${lower}–${upper}`;
}

function eloText(level: RatingTournament["levels"][number]): string {
  if (level.estimated_elo !== null) return Math.round(level.estimated_elo).toLocaleString();
  if (level.score_rate === null) return "Not yet measured";
  if (level.score_rate === 0) return "Below finite estimate";
  if (level.score_rate === 1) return "Above finite estimate";
  return "Unavailable";
}

const chartTip = {
  background: "#0f151b",
  border: "1px solid #22303a",
  borderRadius: 10,
  fontSize: 12,
};

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

interface BoardPosition {
  elo: number;
  moves: string[];
  fens: string[];
  result: string;
  white: string;
  black: string;
}

function lastHeader(text: string, name: string): string {
  const matches = [...text.matchAll(new RegExp(`^\\[${name} "([^"]*)"\\]`, "gm"))];
  return matches.length ? matches[matches.length - 1][1] : "";
}

function parseLatestGame(pgn: string, elo: number): BoardPosition {
  const starts = [...pgn.matchAll(/^\[Event /gm)].map((match) => match.index ?? 0);
  if (starts.length === 0) throw new Error("The PGN does not contain a completed game.");
  const text = pgn.slice(starts[starts.length - 1]);
  const game = new Chess();
  game.loadPgn(text);
  const moves = game.history();
  const replay = new Chess();
  const fens = [replay.fen()];
  for (const san of moves) {
    replay.move(san);
    fens.push(replay.fen());
  }
  return {
    elo,
    moves,
    fens,
    result: lastHeader(text, "Result") || "*",
    white: lastHeader(text, "White") || "White",
    black: lastHeader(text, "Black") || "Black",
  };
}

function RatingBoard({ run }: { run: RatingTournament }) {
  const latestLevel = useMemo(() => {
    const levels = [...run.levels].reverse();
    return levels.find((level) => level.games_completed > 0) ?? null;
  }, [run.levels]);
  const latestElo = latestLevel?.opponent_elo ?? null;
  const latestGames = latestLevel?.games_completed ?? 0;
  const [position, setPosition] = useState<BoardPosition | null>(null);
  const [ply, setPly] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (latestElo === null || latestGames <= 0) {
      setPosition(null);
      setPly(0);
      setLoading(false);
      setError(null);
      return;
    }
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const response = await fetch(`/api/ratings/runs/${run.run_id}/pgn/${latestElo}`);
        if (!response.ok) throw new Error(`Could not load PGN (${response.status}).`);
        const pgn = await response.text();
        const latest = parseLatestGame(pgn, latestElo);
        if (active) {
          setPosition(latest);
          setPly(latest.fens.length - 1);
          setError(null);
        }
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "Unable to load the rating board.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [latestElo, latestGames, run.run_id]);

  const fens = position?.fens ?? [START_FEN];
  const displayPly = Math.max(0, Math.min(ply, fens.length - 1));
  const moveRows = useMemo(() => {
    const moves = position?.moves ?? [];
    return Array.from({ length: Math.ceil(moves.length / 2) }, (_, index) => [
      moves[index * 2] ?? "",
      moves[index * 2 + 1] ?? "",
    ]);
  }, [position]);

  return (
    <Panel
      eyebrow="Rating board"
      title="Latest completed game"
      action={
        <span className="chip">
          {latestLevel ? `UCI_Elo ${latestLevel.opponent_elo}` : "No game"}
        </span>
      }
    >
      {position ? (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(300px,.85fr)]">
          <div className="mx-auto w-full max-w-[620px] overflow-hidden rounded-xl bg-[#0e1216] p-2 ring-1 ring-white/10">
            <Chessboard
              options={{
                id: "nexus-rating-board",
                position: fens[displayPly],
                boardOrientation: "white",
                allowDragging: false,
                showAnimations: true,
                animationDurationInMs: 180,
                darkSquareStyle: { backgroundColor: "#567565" },
                lightSquareStyle: { backgroundColor: "#e7e8d8" },
              }}
            />
          </div>
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="btn btn-ghost" onClick={() => setPly(0)} disabled={displayPly === 0}>
                Start
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setPly((value) => Math.max(0, value - 1))}
                disabled={displayPly === 0}
              >
                Prev
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setPly((value) => Math.min(fens.length - 1, value + 1))}
                disabled={displayPly >= fens.length - 1}
              >
                Next
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setPly(fens.length - 1)}
                disabled={displayPly >= fens.length - 1}
              >
                Latest
              </button>
              <span className="chip">
                ply {displayPly}/{fens.length - 1}
              </span>
            </div>
            <p className="text-xs text-muted">
              {position.white} vs {position.black} · result {position.result} · game{" "}
              {latestLevel?.games_completed ?? 0}/{run.settings.games_per_level} at UCI_Elo {position.elo}
            </p>
            <div className="grid max-h-64 grid-cols-2 gap-x-4 gap-y-1 overflow-y-auto rounded-lg bg-[#10151a] p-3 font-mono text-xs">
              {moveRows.map(([white, black], index) => (
                <div key={index} className="contents">
                  <span className="text-slate-300">
                    <span className="mr-2 text-slate-600">{index + 1}.</span>
                    {white}
                  </span>
                  <span className="text-slate-400">{black}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <p className="py-8 text-center text-sm text-muted">
          {loading ? "Loading the latest completed game…" : "The board appears after the first rated game finishes."}
        </p>
      )}
      {error ? (
        <div className="mt-3">
          <Notice tone="danger">{error}</Notice>
        </div>
      ) : null}
    </Panel>
  );
}

export function RatingsSection() {
  const [run, setRun] = useState<RatingTournament | null>(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const current = await fetchRun();
      setRun(current);
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to load Elo results.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const current = await fetchRun();
        if (active) {
          setRun(current);
          setError(null);
        }
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "Unable to load Elo results.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    const timer = window.setInterval(() => void load(), 4000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  async function start() {
    setWorking(true);
    setError(null);
    try {
      const response = await fetch("/api/ratings", { method: "POST" });
      if (!response.ok) {
        const detail = await response.json().catch(() => null);
        throw new Error(detail?.detail ?? `Could not start Elo tournament (${response.status}).`);
      }
      setRun((await response.json()) as RatingTournament);
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to start Elo tournament.");
    } finally {
      setWorking(false);
    }
  }

  async function stop() {
    if (!run) return;
    setWorking(true);
    setError(null);
    try {
      const response = await fetch(`/api/ratings/runs/${run.run_id}/stop`, { method: "POST" });
      if (!response.ok) {
        const detail = await response.json().catch(() => null);
        throw new Error(detail?.detail ?? `Could not stop Elo tournament (${response.status}).`);
      }
      setRun((await response.json()) as RatingTournament);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to stop Elo tournament.");
    } finally {
      setWorking(false);
    }
  }

  const active = run?.status === "queued" || run?.status === "running" || run?.status === "stopping";
  const chartRows = useMemo(
    () =>
      (run?.levels ?? [])
        .filter((level) => level.estimated_elo !== null)
        .map((level) => ({
          opponent: level.opponent_elo,
          nexus: level.estimated_elo,
          stockfish: level.opponent_elo,
        })),
    [run],
  );
  const progress = run ? Math.round((100 * run.games_completed) / run.settings.total_rated_games) : 0;
  const gamesPerLevel = run?.settings.games_per_level ?? 10;
  const totalRatedGames = run?.settings.total_rated_games ?? 10;
  const aggregate = useMemo(() => {
    const levels = run?.levels ?? [];
    const games = levels.reduce((sum, level) => sum + level.games_completed, 0);
    const wins = levels.reduce((sum, level) => sum + level.nexus_wins, 0);
    const draws = levels.reduce((sum, level) => sum + level.draws, 0);
    const losses = levels.reduce((sum, level) => sum + level.nexus_losses, 0);
    return { games, wins, draws, losses, score: games ? (wins + draws / 2) / games : null };
  }, [run]);

  if (loading && !run) return <Loading label="Loading independent Elo tournament…" />;

  return (
    <div className="space-y-5">
      <SectionHeading
        eyebrow="Independent evidence"
        title="Elo estimate against Stockfish strength levels"
        description={`A separate ${totalRatedGames}-game Cute Chess series across Stockfish UCI_Elo levels. It estimates performance against Stockfish's configured UCI_Elo, not an official rating.`}
        action={
          <>
            <button
              type="button"
              className="btn btn-primary"
              disabled={working || active}
              onClick={() => void start()}
            >
              {working ? "Working…" : active ? "Tournament running" : `Start ${totalRatedGames}-game series`}
            </button>
            {active ? (
              <button
                type="button"
                className="btn btn-ghost"
                disabled={working || run?.status === "stopping"}
                onClick={() => void stop()}
              >
                Stop
              </button>
            ) : null}
          </>
        }
      />

      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Notice tone="info">
        Stockfish.js 19.0.2 with{" "}
        <span className="font-mono">UCI_LimitStrength=true</span>; 1 thread and 16 MB hash
        each; 0.2 seconds per move with a 1000 ms margin; one concurrent game. Running this and the arena at the same
        time can add CPU contention.
      </Notice>

      <Panel
        eyebrow="Run"
        title="Series control"
        action={run ? <Pill status={run.status} /> : null}
      >
        {run ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Stat
                label="Aggregate score"
                value={aggregate.score === null ? "—" : `${(aggregate.score * 100).toFixed(1)}%`}
                detail={`${aggregate.wins}-${aggregate.draws}-${aggregate.losses} W-D-L over ${aggregate.games} rated games`}
                tone="accent"
              />
              <Stat
                label="Rated games"
                value={`${run.games_completed}/${run.settings.total_rated_games}`}
                detail={`${run.settings.games_per_level} games at each of ${run.settings.opponent_elo_levels.length} levels`}
              />
              <Stat
                label="Preflight"
                value={`${run.smoke_test.games_completed}/2`}
                detail={`${run.smoke_test.status} · ${run.smoke_test.nexus_wins}-${run.smoke_test.draws}-${run.smoke_test.nexus_losses}`}
              />
              <Stat
                label="Phase"
                value={run.phase.replaceAll("_", " ")}
                detail={`Updated ${new Date(run.updated_at).toLocaleString()}`}
                tone="cyan"
              />
            </div>
            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between text-[11px] text-muted">
                <span>
                  {run.current_opponent_elo
                    ? `Stockfish ${run.current_opponent_elo} · game ${run.current_level_games_completed}/${gamesPerLevel}`
                    : "Preflight"}
                </span>
                <span className="font-mono">{progress}%</span>
              </div>
              <ProgressBar value={progress} />
            </div>
            {run.error ? <p className="mt-3 text-sm text-danger">{run.error}</p> : null}
            <p className="mt-3 break-all font-mono text-[10px] text-faint">Run ID · {run.run_id}</p>
          </>
        ) : (
          <p className="text-sm text-muted">No rating run is registered yet.</p>
        )}
      </Panel>

      {run ? (
        <>
          <RatingBoard run={run} />

          <Panel eyebrow="Results" title="Results by Stockfish strength" action={<span className="chip">Paired colours</span>}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead className="text-[10px] uppercase tracking-[.16em] text-faint">
                  <tr className="border-b border-line-soft">
                    <th className="py-2.5 pr-3 font-semibold">Opponent</th>
                    <th className="py-2.5 pr-3 font-semibold">Games</th>
                    <th className="py-2.5 pr-3 font-semibold">NEXUS W-D-L</th>
                    <th className="py-2.5 pr-3 font-semibold">Score</th>
                    <th className="py-2.5 pr-3 font-semibold">Est. Elo</th>
                    <th className="py-2.5 pr-3 font-semibold">Approx. 95% Elo interval</th>
                    <th className="py-2.5 font-semibold">PGN</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-soft">
                  {run.levels.map((level) => (
                    <tr key={level.opponent_elo} className="hover:bg-white/[0.02]">
                      <td className="py-3 pr-3">
                        <>
                          <span className="font-mono font-medium text-slate-200">{level.opponent_elo}</span>
                          <span className="ml-2 text-[10px] uppercase tracking-wide text-faint">UCI_Elo</span>
                        </>
                      </td>
                      <td className="py-3 pr-3 tabular text-slate-300">
                        {level.games_completed}/{gamesPerLevel}
                      </td>
                      <td className="py-3 pr-3 font-mono tabular text-slate-300">
                        {level.nexus_wins}-{level.draws}-{level.nexus_losses}
                      </td>
                      <td className="py-3 pr-3 tabular text-slate-300">
                        {level.score_rate === null ? "—" : `${(level.score_rate * 100).toFixed(1)}%`}
                      </td>
                      <td className="py-3 pr-3 font-mono text-accent">{eloText(level)}</td>
                      <td className="py-3 pr-3 font-mono text-xs text-muted">
                        {intervalText(level.estimated_elo_95_interval)}
                      </td>
                      <td className="py-3">
                        {level.games_completed > 0 ? (
                          <a
                            className="text-info underline decoration-info/30 underline-offset-2 hover:text-white"
                            href={`/api/ratings/runs/${run.run_id}/pgn/${level.opponent_elo}`}
                            download
                          >
                            Download
                          </a>
                        ) : (
                          <span className="text-faint">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          <div className="grid gap-4 xl:grid-cols-2">
            <Panel eyebrow="Estimate" title="NEXUS performance vs Stockfish setting">
              {chartRows.length === 0 ? (
                <p className="py-12 text-center text-sm text-muted">
                  {`Ratings appear as ${gamesPerLevel}-game levels complete.`}
                </p>
              ) : (
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartRows} margin={{ top: 8, right: 16, bottom: 8, left: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1f2c35" />
                      <XAxis dataKey="opponent" stroke="#93a3ad" tickLine={false} fontSize={11} />
                      <YAxis stroke="#93a3ad" tickLine={false} fontSize={11} width={42} />
                      <Tooltip contentStyle={chartTip} labelStyle={{ color: "#e8eef2" }} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Line
                        type="monotone"
                        dataKey="nexus"
                        name="NEXUS estimated Elo"
                        stroke="#5eead4"
                        strokeWidth={2}
                        dot={{ r: 3, fill: "#5eead4" }}
                        connectNulls
                      />
                      <Line
                        type="monotone"
                        dataKey="stockfish"
                        name="Stockfish UCI_Elo"
                        stroke="#67e8f9"
                        strokeDasharray="5 4"
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Panel>
            <Panel eyebrow="Distribution" title="Wins, draws and losses">
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={run.levels} margin={{ top: 8, right: 12, bottom: 8, left: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1f2c35" />
                    <XAxis dataKey="opponent_elo" stroke="#93a3ad" tickLine={false} fontSize={11} />
                    <YAxis allowDecimals={false} stroke="#93a3ad" tickLine={false} fontSize={11} width={30} />
                    <Tooltip contentStyle={chartTip} labelStyle={{ color: "#e8eef2" }} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="nexus_wins" name="NEXUS wins" stackId="results" fill="#5eead4" />
                    <Bar dataKey="draws" name="Draws" stackId="results" fill="#41525c" />
                    <Bar dataKey="nexus_losses" name="NEXUS losses" stackId="results" fill="#fb7185" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </div>

          <div className="panel-inset px-4 py-3 text-[11px] leading-5 text-faint">
            Elo estimate = Stockfish UCI_Elo setting + 400 × log10(score / (1 − score)). Intervals transform a Wilson
            95% score interval; 0% or 100% endpoints are unbounded. UCI_Elo is Stockfish&apos;s strength-limiting
            control, not a certified external rating scale. Termination fields in every saved PGN must be audited
            before treating the series as a formal rating result.
          </div>
        </>
      ) : null}
    </div>
  );
}
