import { Chess } from "chess.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chessboard } from "react-chessboard";
import { useStockfish, type StockfishLine } from "../useStockfish";

type TournamentStatus = "ready" | "running" | "paused" | "stopped" | "analyzing" | "completed" | "error";
type ResultCounts = { nexus_wins: number; stockfish_wins: number; draws: number; nexus_score: number };

interface Tournament {
  run_id: string;
  status: TournamentStatus;
  controller_id?: string | null;
  total_games: number;
  games_completed: number;
  analysis_completed: number;
  current_game: number;
  config: {
    movetime_ms: number;
    analysis_ms: number;
    nexus_hash_entries: number;
    stockfish_hash_mb: number;
    nexus: string;
  };
  results: ResultCounts;
  error?: string | null;
}

interface SearchSnapshot {
  score_cp_white: number | null;
  mate_white: number | null;
  depth: number | null;
  nodes: number | null;
  nps: number | null;
  elapsed_ms: number | null;
  pv: string[];
  bestmove: string | null;
}

interface ArenaMove {
  ply: number;
  move_number: number;
  mover_color: "w" | "b";
  engine: "NEXUS" | "Stockfish" | "Opening";
  san: string;
  uci: string;
  fen: string;
  fen_after: string;
  captured: string | null;
  search: SearchSnapshot | null;
}

interface StoredGame {
  number: number;
  nexus_color: "w" | "b";
  opening: string;
  result: "1-0" | "0-1" | "1/2-1/2";
  plies: number;
  pgn: string;
  moves: ArenaMove[];
  analysis: {
    positions: AnalysisPosition[];
    critical_positions: AnalysisPosition[];
  } | null;
}

interface GameSummary {
  number: number;
  nexus_color: "w" | "b";
  opening: string;
  result: string;
  plies: number;
  analyzed: boolean;
  critical_positions: number;
}

interface AnalysisPosition {
  move_number: number;
  ply: number;
  fen: string;
  nexus_move: string;
  nexus_color: "w" | "b";
  nexus_search: SearchSnapshot;
  stockfish_bestmove: string | null;
  stockfish_before_cp_white: number | null;
  stockfish_before_mate_white: number | null;
  stockfish_before_depth: number | null;
  stockfish_before_pv: string[];
  stockfish_after_cp_white: number | null;
  stockfish_after_mate_white: number | null;
  stockfish_after_depth: number | null;
  stockfish_after_pv: string[];
  loss_cp: number | null;
  classification: "unavailable" | "sound" | "inaccuracy" | "mistake" | "blunder";
  possible_tactical_miss: boolean;
  game_number?: number;
}

interface TournamentReport {
  run_id: string;
  status: string;
  games_completed: number;
  analysis_completed: number;
  results: ResultCounts;
  score_percent: number;
  analysis_source: string;
  critical_threshold_cp: number;
  critical_positions: AnalysisPosition[];
  critical_count: number;
  classification_counts: Record<string, number>;
  stockfish_candidate_disagreements: number;
  possible_tactical_misses: number;
  mean_critical_loss_cp: number | null;
  recommendations: string[];
}

interface Opening {
  name: string;
  moves: string[];
}

interface NexusResponse {
  bestmove: string;
  score_cp: number;
  score_mate: number | null;
  depth: number;
  nodes: number;
  nps: number;
  pv: string;
  elapsed_ms: number;
}

const panel = "panel p-4";
const quietButton = "btn btn-ghost";

async function requestJson<T>(url: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    const detail = await response.json().catch(() => null);
    throw new Error(detail?.detail ?? `Request failed (${response.status}).`);
  }
  return response.json() as Promise<T>;
}

function scoreCp(line: StockfishLine | undefined): number | null {
  if (!line) return null;
  if (line.scoreCp !== null) return line.scoreCp;
  if (line.mate !== null) return line.mate > 0 ? 30_000 - line.mate : -30_000 - line.mate;
  return null;
}

function snapshotFromStockfish(line: StockfishLine | undefined, bestmove: string | null): SearchSnapshot {
  return {
    score_cp_white: line?.scoreCp ?? null,
    mate_white: line?.mate ?? null,
    depth: line?.depth ?? null,
    nodes: line?.nodes ?? null,
    nps: line?.nps ?? null,
    elapsed_ms: null,
    pv: line?.pv ?? [],
    bestmove,
  };
}

function scoreText(cp: number | null, mate: number | null): string {
  if (mate !== null) return `${mate > 0 ? "+" : ""}M${mate}`;
  if (cp === null) return "—";
  const pawns = cp / 100;
  return `${pawns > 0 ? "+" : ""}${pawns.toFixed(2)}`;
}

function resultText(result: string, nexusColor: "w" | "b"): string {
  if (result === "1/2-1/2") return "Draw";
  const nexusWon = (result === "1-0" && nexusColor === "w") || (result === "0-1" && nexusColor === "b");
  return nexusWon ? "NEXUS win" : "Stockfish win";
}

function gameStatus(game: Chess): string {
  if (game.isCheckmate()) return `${game.turn() === "w" ? "Black" : "White"} wins by checkmate`;
  if (game.isStalemate()) return "Draw by stalemate";
  if (game.isDraw()) return "Game drawn";
  if (game.isCheck()) return `${game.turn() === "w" ? "White" : "Black"} to move · check`;
  return `${game.turn() === "w" ? "White" : "Black"} to move`;
}

function toMove(game: Chess, uci: string) {
  if (uci.length < 4) throw new Error(`Engine returned an invalid move: ${uci || "empty"}`);
  const move = game.move({
    from: uci.slice(0, 2),
    to: uci.slice(2, 4),
    promotion: uci.length > 4 ? uci[4] : undefined,
  });
  if (!move) throw new Error(`Engine returned an illegal move: ${uci}`);
  return move;
}

function classification(loss: number | null): AnalysisPosition["classification"] {
  if (loss === null) return "unavailable";
  if (loss >= 300) return "blunder";
  if (loss >= 100) return "mistake";
  if (loss >= 50) return "inaccuracy";
  return "sound";
}

function SearchCard({
  title,
  accent,
  data,
  active,
  liveLine,
}: {
  title: string;
  accent: "emerald" | "cyan";
  data: SearchSnapshot | null;
  active: boolean;
  liveLine?: StockfishLine;
}) {
  const cp = liveLine ? liveLine.scoreCp : data?.score_cp_white ?? null;
  const mate = liveLine ? liveLine.mate : data?.mate_white ?? null;
  const depth = liveLine?.depth ?? data?.depth;
  const nodes = liveLine?.nodes ?? data?.nodes;
  const nps = liveLine?.nps ?? data?.nps;
  const pv = liveLine?.pv.join(" ") ?? data?.pv.join(" ");
  const color = accent === "emerald" ? "text-emerald-200" : "text-cyan-200";
  return (
    <div className="min-w-0 rounded-xl border border-white/[0.07] bg-[#10151a] p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className={`text-xs font-semibold ${color}`}>{title}</h3>
        <span className="text-[10px] text-slate-500">{active ? "Thinking" : "Last search"}</span>
      </div>
      <p className={`mt-2 font-mono text-lg ${color}`}>{scoreText(cp, mate)} <span className="text-[10px] text-slate-500">White POV</span></p>
      <div className="mt-2 grid grid-cols-3 gap-1 text-[10px] text-slate-400">
        <span>Depth {depth ?? "—"}</span>
        <span>{nodes?.toLocaleString() ?? "—"} nodes</span>
        <span>{nps?.toLocaleString() ?? "—"} n/s</span>
      </div>
      <p className="mt-2 min-h-8 break-words font-mono text-[10px] leading-4 text-slate-500">{pv || "PV unavailable"}</p>
      {data?.elapsed_ms !== null && data?.elapsed_ms !== undefined
        ? <p className="text-[10px] text-slate-500">Search time {data.elapsed_ms.toFixed(1)} ms</p>
        : null}
    </div>
  );
}

function Metric({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="rounded-xl border border-white/[0.06] bg-[#10151a] p-3">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 font-mono text-xl font-semibold text-white">{value}</p>
      {detail ? <p className="mt-1 text-[10px] text-slate-500">{detail}</p> : null}
    </div>
  );
}

function Captured({ label, pieces }: { label: string; pieces: string[] }) {
  return (
    <div className="rounded-lg bg-[#10151a] px-3 py-2">
      <p className="text-[10px] uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 min-h-5 font-mono text-sm text-slate-200">{pieces.length ? pieces.join(" ") : "—"}</p>
    </div>
  );
}

export function ArenaSection() {
  const matchWorker = useStockfish();
  const analysisWorker = useStockfish();
  const runRef = useRef(false);
  const creatingRef = useRef(false);
  const pausedRef = useRef(false);
  const stopRef = useRef(false);
  const runIdRef = useRef<string | null>(null);
  const controllerRef = useRef<string | null>(null);
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [openings, setOpenings] = useState<Opening[]>([]);
  const [games, setGames] = useState<GameSummary[]>([]);
  const [liveFen, setLiveFen] = useState(new Chess().fen());
  const [liveMoves, setLiveMoves] = useState<ArenaMove[]>([]);
  const [latestNexus, setLatestNexus] = useState<SearchSnapshot | null>(null);
  const [latestStockfish, setLatestStockfish] = useState<SearchSnapshot | null>(null);
  const [activeEngine, setActiveEngine] = useState<"NEXUS" | "Stockfish" | null>(null);
  const [currentStatus, setCurrentStatus] = useState("Ready for a 100-game match.");
  const [error, setError] = useState<string | null>(null);
  const [movetimeMs, setMovetimeMs] = useState(200);
  const [analysisMs, setAnalysisMs] = useState(100);
  const [replay, setReplay] = useState<StoredGame | null>(null);
  const [replayPly, setReplayPly] = useState(0);
  const [replayFenOverride, setReplayFenOverride] = useState<string | null>(null);
  const [report, setReport] = useState<TournamentReport | null>(null);

  const updateStatus = useCallback(async (runId: string, status: TournamentStatus, currentGame?: number, message?: string | null) => {
    const updated = await requestJson<Tournament>(`/api/arena/${runId}/status`, "PUT", {
      status,
      current_game: currentGame,
      error: message ?? null,
      controller_id: controllerRef.current,
    });
    setTournament(updated);
    return updated;
  }, []);

  const refreshGames = useCallback(async (runId: string) => {
    const response = await requestJson<{ games: GameSummary[] }>(`/api/arena/${runId}/games`);
    setGames(response.games);
    return response.games;
  }, []);

  const loadExisting = useCallback(async () => {
    const [existing, openingData] = await Promise.all([
      requestJson<Tournament | null>("/api/arena/current"),
      requestJson<{ openings: Opening[] }>("/api/arena/openings"),
    ]);
    setOpenings(openingData.openings);
    if (!existing) return;
    runIdRef.current = existing.run_id;
    setTournament(existing);
    setMovetimeMs(existing.config.movetime_ms);
    setAnalysisMs(existing.config.analysis_ms);
    await refreshGames(existing.run_id);
    if (existing.status === "running") {
      const paused = await requestJson<Tournament>(`/api/arena/${existing.run_id}/status`, "PUT", {
        status: "paused",
        current_game: existing.current_game,
        error: null,
      });
      setTournament(paused);
      setCurrentStatus("Previous page closed. Completed games are saved; resume from the next game.");
    } else if (existing.status === "analyzing") {
      setCurrentStatus("Tournament games are saved. Resume the remaining post-game analysis.");
    } else if (existing.status === "completed") {
      setCurrentStatus("100 games and post-game analysis are complete.");
      setReport(await requestJson<TournamentReport>(`/api/arena/${existing.run_id}/report`));
    }
  }, [refreshGames]);

  useEffect(() => {
    let active = true;
    void loadExisting().catch((reason) => {
      if (active) setError(reason instanceof Error ? reason.message : "Could not load tournament data.");
    });
    return () => {
      active = false;
      if (runRef.current && runIdRef.current) {
        runRef.current = false;
        pausedRef.current = true;
        void fetch(`/api/arena/${runIdRef.current}/status`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "paused", error: null, controller_id: controllerRef.current }),
        }).then((response) => {
          if (!response.ok) console.error("Could not persist paused tournament status.");
        }).catch((reason) => console.error("Could not persist paused tournament status.", reason));
      }
    };
  }, [loadExisting]);

  const liveGame = useMemo(() => {
    const game = new Chess();
    for (const move of liveMoves) {
      try {
        game.move({ from: move.uci.slice(0, 2), to: move.uci.slice(2, 4), promotion: move.uci[4] });
      } catch {
        break;
      }
    }
    return game;
  }, [liveMoves]);
  const liveStatus = gameStatus(liveGame);
  const capturedByWhite = liveMoves.filter((move) => move.mover_color === "w" && move.captured).map((move) => move.captured!.toUpperCase());
  const capturedByBlack = liveMoves.filter((move) => move.mover_color === "b" && move.captured).map((move) => move.captured!.toUpperCase());
  const nextGame = Math.min((tournament?.games_completed ?? 0) + 1, 100);
  const scorePercent = tournament && tournament.games_completed > 0
    ? 100 * tournament.results.nexus_score / tournament.games_completed
    : null;
  const selectedReplayFen = useMemo(() => {
    if (replayFenOverride) return replayFenOverride;
    if (!replay) return null;
    const game = new Chess();
    for (const move of replay.moves.slice(0, replayPly)) {
      try {
        game.move({ from: move.uci.slice(0, 2), to: move.uci.slice(2, 4), promotion: move.uci[4] });
      } catch {
        break;
      }
    }
    return game.fen();
  }, [replay, replayPly, replayFenOverride]);

  async function createRun(): Promise<Tournament> {
    const created = await requestJson<Tournament>("/api/arena", "POST", {
      games: 100,
      movetime_ms: movetimeMs,
      analysis_ms: analysisMs,
      nexus_hash_entries: 65_536,
    });
    runIdRef.current = created.run_id;
    setTournament(created);
    setGames([]);
    setReport(null);
    setReplay(null);
    setLiveMoves([]);
    setLiveFen(new Chess().fen());
    setLatestNexus(null);
    setLatestStockfish(null);
    return created;
  }

  async function awaitResume(): Promise<boolean> {
    while (pausedRef.current && runRef.current && !stopRef.current) {
      await new Promise((resolve) => window.setTimeout(resolve, 150));
    }
    return runRef.current && !stopRef.current;
  }

  async function saveGame(runId: string, gameNo: number, nexusColor: "w" | "b", opening: Opening, game: Chess, moves: ArenaMove[], nexusName: string) {
    const result = game.isCheckmate()
      ? game.turn() === "w" ? "0-1" : "1-0"
      : "1/2-1/2";
    game.header(
      "Event", "NEXUS vs Stockfish 19.0.2 — 100 Game Arena",
      "Site", "Local",
      "Round", `${gameNo}/100`,
      "White", nexusColor === "w" ? nexusName : "Stockfish 19.0.2",
      "Black", nexusColor === "b" ? nexusName : "Stockfish 19.0.2",
      "Result", result,
    );
    const pgn = game.pgn({ maxWidth: 100 });
    await requestJson(`/api/arena/${runId}/games`, "POST", {
      number: gameNo,
      nexus_color: nexusColor,
      opening: opening.name,
      pgn,
      moves,
      controller_id: controllerRef.current,
    });
  }

  async function playTournament(run: Tournament) {
    if (runRef.current) return;
    runRef.current = true;
    pausedRef.current = false;
    stopRef.current = false;
    setError(null);
    setReport(null);
    const runId = run.run_id;
    let savedGames = run.games_completed;
    try {
      const controllerId = crypto.randomUUID().replace(/-/g, "");
      controllerRef.current = controllerId;
      await requestJson<Tournament>(`/api/arena/${runId}/claim`, "POST", {
        controller_id: controllerId,
        mode: "running",
      });
      await matchWorker.load();
      await updateStatus(runId, "running", Math.max(1, run.games_completed + 1));
      for (let gameNo = run.games_completed + 1; gameNo <= 100; gameNo += 1) {
        if (!(await awaitResume())) break;
        const opening = openings[Math.floor((gameNo - 1) / 2) % openings.length];
        const nexusColor: "w" | "b" = gameNo % 2 === 1 ? "w" : "b";
        const game = new Chess();
        const moveRecords: ArenaMove[] = [];
        await updateStatus(runId, "running", gameNo);
        setCurrentStatus(`Game ${gameNo}/100 · ${opening.name} · NEXUS ${nexusColor === "w" ? "White" : "Black"}`);
        setLiveFen(game.fen());
        setLiveMoves([]);

        for (const uci of opening.moves) {
          const before = game.fen();
          const move = toMove(game, uci);
          moveRecords.push({
            ply: moveRecords.length + 1,
            move_number: Math.floor(moveRecords.length / 2) + 1,
            mover_color: move.color,
            engine: "Opening",
            san: move.san,
            uci,
            fen: before,
            fen_after: game.fen(),
            captured: move.captured ?? null,
            search: null,
          });
        }
        setLiveMoves([...moveRecords]);
        setLiveFen(game.fen());

        while (!game.isGameOver()) {
          if (!(await awaitResume())) break;
          const side = game.turn();
          const fen = game.fen();
          const isNexus = side === nexusColor;
          setActiveEngine(isNexus ? "NEXUS" : "Stockfish");
          let uci: string;
          let snapshot: SearchSnapshot;
          if (isNexus) {
            const response = await requestJson<NexusResponse>("/api/engine/move", "POST", {
              fen,
              movetime_ms: run.config.movetime_ms,
              hash_entries: run.config.nexus_hash_entries,
            });
            const sign = side === "w" ? 1 : -1;
            snapshot = {
              score_cp_white: response.score_cp * sign,
              mate_white: response.score_mate === null ? null : response.score_mate * sign,
              depth: response.depth,
              nodes: response.nodes,
              nps: response.nps,
              elapsed_ms: response.elapsed_ms,
              pv: response.pv ? response.pv.split(/\s+/) : [],
              bestmove: response.bestmove,
            };
            setLatestNexus(snapshot);
            uci = response.bestmove;
          } else {
            const searchStarted = performance.now();
            const search = await matchWorker.search(fen, {
              movetimeMs: run.config.movetime_ms,
              multipv: 1,
              hashMb: run.config.stockfish_hash_mb,
            });
            uci = search.bestmove ?? "";
            snapshot = snapshotFromStockfish(search.lines[0], search.bestmove);
            snapshot.elapsed_ms = performance.now() - searchStarted;
            setLatestStockfish(snapshot);
          }
          if (!runRef.current || stopRef.current) break;
          const move = toMove(game, uci);
          moveRecords.push({
            ply: moveRecords.length + 1,
            move_number: Math.floor(moveRecords.length / 2) + 1,
            mover_color: move.color,
            engine: isNexus ? "NEXUS" : "Stockfish",
            san: move.san,
            uci,
            fen,
            fen_after: game.fen(),
            captured: move.captured ?? null,
            search: snapshot,
          });
          setLiveMoves([...moveRecords]);
          setLiveFen(game.fen());
        }
        setActiveEngine(null);
        if (!runRef.current || stopRef.current) break;
        await saveGame(runId, gameNo, nexusColor, opening, game, moveRecords, run.config.nexus);
        const updated = await requestJson<Tournament>("/api/arena/current");
        setTournament(updated);
        savedGames = updated.games_completed;
        await refreshGames(runId);
      }
      if (stopRef.current) {
        await updateStatus(runId, "stopped", savedGames + 1);
        setCurrentStatus("Tournament stopped. Completed PGNs and results remain saved.");
      } else if (runRef.current) {
        const updated = await requestJson<Tournament>("/api/arena/current");
        setTournament(updated);
        if (updated.games_completed === 100) {
          runRef.current = false;
          await analyzeTournament(updated, controllerRef.current ?? undefined);
        }
        else if (!pausedRef.current) {
          await updateStatus(runId, "paused", updated.games_completed + 1);
        }
      }
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Tournament failed.";
      setError(message);
      setCurrentStatus("Tournament stopped after an engine or storage error.");
      try {
        await updateStatus(runId, "error", tournament?.current_game ?? 1, message);
      } catch (persistReason) {
        console.error("Could not persist tournament error status.", persistReason);
      }
    } finally {
      runRef.current = false;
      setActiveEngine(null);
    }
  }

  async function analyzeTournament(run: Tournament, existingControllerId?: string) {
    if (runRef.current) return;
    runRef.current = true;
    pausedRef.current = false;
    stopRef.current = false;
    const runId = run.run_id;
    try {
      const controllerId = existingControllerId ?? crypto.randomUUID().replace(/-/g, "");
      controllerRef.current = controllerId;
      await requestJson<Tournament>(`/api/arena/${runId}/claim`, "POST", {
        controller_id: controllerId,
        mode: "analyzing",
      });
      await analysisWorker.load();
      const stored = await requestJson<{ games: GameSummary[] }>(`/api/arena/${runId}/games`);
      await updateStatus(runId, "analyzing", run.current_game);
      const pending = stored.games.filter((game) => !game.analyzed);
      for (let index = 0; index < pending.length; index += 1) {
        if (!(await awaitResume())) break;
        const summary = pending[index];
        setCurrentStatus(`Post-game Stockfish analysis · game ${summary.number}/100 · ${index + 1}/${pending.length} remaining`);
        const saved = await requestJson<StoredGame>(`/api/arena/${runId}/games/${summary.number}`);
        const positions: AnalysisPosition[] = [];
        for (const ply of saved.moves.filter((move) => move.engine === "NEXUS")) {
          if (!(await awaitResume())) break;
          setActiveEngine("Stockfish");
          const before = await analysisWorker.search(ply.fen, {
            movetimeMs: run.config.analysis_ms,
            multipv: 3,
            hashMb: run.config.stockfish_hash_mb,
          });
          const after = await analysisWorker.search(ply.fen_after, {
            movetimeMs: run.config.analysis_ms,
            multipv: 1,
            hashMb: run.config.stockfish_hash_mb,
          });
          const beforeLine = before.lines[0];
          const afterLine = after.lines[0];
          const beforeCp = scoreCp(beforeLine);
          const afterCp = scoreCp(afterLine);
          const moverSign = ply.mover_color === "w" ? 1 : -1;
          const loss = beforeCp === null || afterCp === null
            ? null
            : Math.max(0, Math.round(moverSign * (beforeCp - afterCp)));
          const category = classification(loss);
          positions.push({
            move_number: ply.move_number,
            ply: ply.ply,
            fen: ply.fen,
            nexus_move: ply.uci,
            nexus_color: ply.mover_color,
            nexus_search: ply.search ?? {
              score_cp_white: null,
              mate_white: null,
              depth: null,
              nodes: null,
              nps: null,
              elapsed_ms: null,
              pv: [],
              bestmove: ply.uci,
            },
            stockfish_bestmove: before.bestmove,
            stockfish_before_cp_white: beforeLine?.scoreCp ?? null,
            stockfish_before_mate_white: beforeLine?.mate ?? null,
            stockfish_before_depth: beforeLine?.depth ?? null,
            stockfish_before_pv: beforeLine?.pv ?? [],
            stockfish_after_cp_white: afterLine?.scoreCp ?? null,
            stockfish_after_mate_white: afterLine?.mate ?? null,
            stockfish_after_depth: afterLine?.depth ?? null,
            stockfish_after_pv: afterLine?.pv ?? [],
            loss_cp: loss,
            classification: category,
            possible_tactical_miss: loss !== null && loss >= 300 && before.bestmove !== ply.uci,
          });
        }
        if (stopRef.current) break;
        await requestJson(`/api/arena/${runId}/games/${summary.number}/analysis`, "PUT", {
          analysis_ms: run.config.analysis_ms,
          positions,
          controller_id: controllerRef.current,
        });
        const updated = await requestJson<Tournament>("/api/arena/current");
        setTournament(updated);
        await refreshGames(runId);
      }
      if (stopRef.current) {
        await updateStatus(runId, "stopped", run.current_game);
        setCurrentStatus("Analysis paused by stop request; completed game analyses are saved.");
      } else if (runRef.current && !pausedRef.current) {
        const updated = await requestJson<Tournament>("/api/arena/current");
        if (updated.games_completed === 100 && updated.analysis_completed === 100) {
          const complete = await updateStatus(runId, "completed", 101);
          setTournament(complete);
          setReport(await requestJson<TournamentReport>(`/api/arena/${runId}/report`));
          setCurrentStatus("100 games and Stockfish reference analysis are complete.");
        } else {
          await updateStatus(runId, "analyzing", updated.current_game);
          setCurrentStatus("Analysis remains incomplete. Resume to continue with the next saved game.");
        }
      } else if (pausedRef.current) {
        await updateStatus(runId, "analyzing", run.current_game);
      }
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Post-game analysis failed.";
      setError(message);
      try {
        await updateStatus(runId, "error", run.current_game, message);
      } catch (persistReason) {
        console.error("Could not persist analysis error status.", persistReason);
      }
    } finally {
      runRef.current = false;
      setActiveEngine(null);
    }
  }

  async function startOrResume() {
    if (runRef.current || creatingRef.current) return;
    creatingRef.current = true;
    setCurrentStatus("Preparing the local engines and tournament record.");
    try {
      let run = tournament;
      if (!run || run.status === "completed") run = await createRun();
      setError(null);
      creatingRef.current = false;
      if (run.games_completed === 100) {
        await analyzeTournament(run);
      } else {
        await playTournament(run);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not start tournament.");
    } finally {
      creatingRef.current = false;
    }
  }

  async function pauseTournament() {
    if (!runRef.current || !tournament) return;
    pausedRef.current = true;
    setCurrentStatus("Pause requested; the current engine move will finish first.");
    try {
      await updateStatus(tournament.run_id, "paused", tournament.current_game);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not pause tournament.");
    }
  }

  async function resumeTournament() {
    if (!runRef.current || !tournament) return;
    pausedRef.current = false;
    setCurrentStatus("Resuming after the current checkpoint.");
    try {
      await updateStatus(tournament.run_id, tournament.games_completed === 100 ? "analyzing" : "running", tournament.current_game);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not resume tournament.");
    }
  }

  async function stopTournament() {
    if (!runRef.current || !tournament) return;
    stopRef.current = true;
    pausedRef.current = false;
    matchWorker.stop();
    analysisWorker.stop();
    setCurrentStatus("Stopping after the active search. Completed games remain saved.");
  }

  async function loadReplay(gameNumber: number) {
    if (!tournament) return;
    try {
      const game = await requestJson<StoredGame>(`/api/arena/${tournament.run_id}/games/${gameNumber}`);
      setReplay(game);
      setReplayPly(game.plies);
      setReplayFenOverride(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load saved game.");
    }
  }

  async function openCritical(position: AnalysisPosition) {
    await loadReplay(position.game_number ?? 1);
    setReplayPly(Math.max(0, position.ply - 1));
    setReplayFenOverride(position.fen);
  }

  const [whiteMoves, blackMoves] = useMemo(() => {
    const white: string[] = [];
    const black: string[] = [];
    liveMoves.forEach((move) => (move.mover_color === "w" ? white : black).push(move.san));
    return [white, black];
  }, [liveMoves]);

  const buttonBusy = runRef.current || creatingRef.current;
  const isComplete = tournament?.status === "completed";
  const canStart = !buttonBusy && !isComplete;
  const liveNexusColor = (tournament?.current_game ?? 1) % 2 === 1 ? "w" : "b";

  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-5">
      <section className={`${panel} overflow-hidden`}>
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.07] pb-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[.2em] text-emerald-300">Competitive testing</p>
            <h2 className="mt-1 text-2xl font-semibold text-white">100-game NEXUS vs Stockfish arena</h2>
            <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-400">
              Real NEXUS UCI searches and the local Stockfish 19.0.2 worker. Completed games are saved individually so a reload can resume from the next game.
            </p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${tournament?.status === "running" || tournament?.status === "analyzing" ? "bg-emerald-400/10 text-emerald-200" : "bg-white/[0.06] text-slate-300"}`}>
            {tournament?.status ?? "not started"}
          </span>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <Metric label="Tournament progress" value={`${tournament?.games_completed ?? 0}/100`} detail={tournament?.status === "completed" ? "Match and analysis complete" : `Game ${nextGame} of 100`} />
          <Metric label="NEXUS wins" value={String(tournament?.results.nexus_wins ?? 0)} />
          <Metric label="Stockfish wins" value={String(tournament?.results.stockfish_wins ?? 0)} />
          <Metric label="Draws" value={String(tournament?.results.draws ?? 0)} />
          <Metric label="NEXUS score" value={scorePercent === null ? "—" : `${scorePercent.toFixed(1)}%`} detail={`${games.filter((game) => game.nexus_color === "w").length} White · ${games.filter((game) => game.nexus_color === "b").length} Black`} />
        </div>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/[0.06]">
          <div className="h-full rounded-full bg-emerald-400 transition-all" style={{ width: `${100 * (tournament?.games_completed ?? 0) / 100}%` }} />
        </div>
        <p className="mt-2 text-xs text-slate-400" aria-live="polite">{currentStatus}</p>
        {error ? <p role="alert" className="mt-2 rounded-lg border border-rose-400/20 bg-rose-400/[0.07] px-3 py-2 text-sm text-rose-200">{error}</p> : null}
      </section>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(330px,.9fr)]">
        <section className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold text-white">Live game {tournament ? `${Math.min(tournament.current_game, 100)}/100` : "—"}</h3>
              <p className="mt-1 text-sm text-slate-400">{gameStatus(liveGame)} · NEXUS {liveNexusColor === "w" ? "White" : "Black"}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {!buttonBusy && tournament?.status !== "completed" ? (
                <button type="button" className="rounded-lg bg-emerald-400 px-4 py-2 text-sm font-semibold text-[#082019] hover:bg-emerald-300 disabled:opacity-40" onClick={() => void startOrResume()} disabled={!canStart}>
                  {tournament ? (tournament.games_completed === 100 ? "Resume analysis" : tournament.games_completed > 0 ? "Resume tournament" : "Start 100 games") : "Start 100 games"}
                </button>
              ) : null}
              {buttonBusy && tournament?.status !== "paused" ? <button type="button" className={quietButton} onClick={() => void pauseTournament()}>Pause</button> : null}
              {buttonBusy && tournament?.status === "paused" ? <button type="button" className={quietButton} onClick={() => void resumeTournament()}>Resume</button> : null}
              {buttonBusy ? <button type="button" className={quietButton} onClick={() => void stopTournament()}>Stop</button> : null}
              {isComplete ? <button type="button" className={quietButton} onClick={() => void startOrResume()}>New tournament</button> : null}
            </div>
          </div>
          <div className="mx-auto mt-4 w-full max-w-[640px] overflow-hidden rounded-xl bg-[#0e1216] p-2 ring-1 ring-white/10">
            <Chessboard options={{
              id: "nexus-stockfish-100-game-board",
              position: liveFen,
              boardOrientation: "white",
              allowDragging: false,
              showAnimations: true,
              animationDurationInMs: 180,
              darkSquareStyle: { backgroundColor: "#567565" },
              lightSquareStyle: { backgroundColor: "#e7e8d8" },
            }} />
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Captured label="Captured by White" pieces={capturedByWhite} />
            <Captured label="Captured by Black" pieces={capturedByBlack} />
          </div>
          <div className="mt-4 grid gap-3 lg:grid-cols-2">
            <SearchCard title="NEXUS · latest match search" accent="emerald" data={latestNexus} active={activeEngine === "NEXUS"} />
            <SearchCard title="Stockfish · latest search" accent="cyan" data={latestStockfish} active={activeEngine === "Stockfish"} liveLine={analysisWorker.searching ? analysisWorker.lines[0] : matchWorker.searching ? matchWorker.lines[0] : undefined} />
          </div>
          <p className="mt-3 text-[11px] leading-5 text-slate-500">
            Both engines receive {tournament?.config.movetime_ms ?? movetimeMs} ms per move. NEXUS uses 65,536 TT entries; Stockfish uses 1 MB Hash. Live scores are engine outputs, not adjudicated ground truth.
          </p>
        </section>

        <aside className="space-y-5">
          <section className={panel}>
            <h3 className="font-semibold text-white">Controlled match settings</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="text-xs text-slate-400">
                Equal time per move (ms)
                <input type="number" min={100} max={10000} step={100} value={movetimeMs} onChange={(event) => setMovetimeMs(Math.max(100, Math.min(10000, Number(event.target.value) || 100)))} disabled={buttonBusy || (!!tournament && !isComplete)} className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#0d1116] px-3 py-2.5 font-mono text-sm text-slate-100" />
              </label>
              <label className="text-xs text-slate-400">
                Post-game analysis per position (ms)
                <input type="number" min={100} max={5000} step={100} value={analysisMs} onChange={(event) => setAnalysisMs(Math.max(100, Math.min(5000, Number(event.target.value) || 100)))} disabled={buttonBusy || (!!tournament && !isComplete)} className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#0d1116] px-3 py-2.5 font-mono text-sm text-slate-100" />
              </label>
            </div>
            <p className="mt-3 text-xs leading-5 text-slate-500">
              Colours alternate every game: NEXUS White in odd games and Black in even games. Openings cycle through the local fixed suite in colour-swapped pairs. Post-game Stockfish reviews every NEXUS move before and after it; this analysis is labeled as a reference, not ground truth.
            </p>
            <p className="mt-2 text-xs leading-5 text-amber-200/80">
              The browser worker keeps the dashboard responsive. Keep the dashboard open while the active game runs; finished PGNs and result totals are saved on the backend after each game and remain available after a restart.
            </p>
          </section>

          <section className={panel}>
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-white">Live move history</h3>
                <p className="mt-1 text-xs text-slate-500">{liveMoves.length} plies · {liveStatus}</p>
              </div>
            </div>
            <div className="grid max-h-64 grid-cols-2 gap-x-3 gap-y-1 overflow-y-auto rounded-lg bg-[#10151a] p-3 font-mono text-xs">
              {Array.from({ length: Math.ceil(liveMoves.length / 2) }, (_, index) => (
                <div key={index} className="contents">
                  <span className="text-slate-300"><span className="mr-2 text-slate-600">{index + 1}.</span>{whiteMoves[index] ?? ""}</span>
                  <span className="text-slate-400">{blackMoves[index] ?? ""}</span>
                </div>
              ))}
              {liveMoves.length === 0 ? <p className="col-span-2 py-4 text-slate-500">The opening and engine moves will appear here.</p> : null}
            </div>
          </section>
        </aside>
      </div>

      <section className={panel}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="font-semibold text-white">Saved games</h3>
            <p className="mt-1 text-xs text-slate-500">Each completed PGN and move telemetry is written incrementally.</p>
          </div>
          {tournament ? <span className="text-xs text-slate-400">{games.length} saved games</span> : null}
        </div>
        <div className="mt-3 max-h-56 overflow-y-auto rounded-lg border border-white/[0.06]">
          {games.map((game) => (
            <div key={game.number} className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.05] px-3 py-2 last:border-0">
              <span className="font-mono text-xs text-slate-300">Game {game.number} · NEXUS {game.nexus_color === "w" ? "White" : "Black"} · {game.opening}</span>
              <div className="flex items-center gap-3">
                <span className="text-xs text-slate-400">{resultText(game.result, game.nexus_color)}</span>
                <span className="text-[10px] text-slate-500">{game.analyzed ? `${game.critical_positions} critical` : "analysis pending"}</span>
                <button type="button" className={quietButton} onClick={() => void loadReplay(game.number)}>Replay</button>
              </div>
            </div>
          ))}
          {games.length === 0 ? <p className="px-3 py-5 text-sm text-slate-500">No completed games yet.</p> : null}
        </div>
      </section>

      {replay ? (
        <section className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold text-white">Replay · game {replay.number}</h3>
              <p className="mt-1 text-xs text-slate-400">{resultText(replay.result, replay.nexus_color)} · {replay.opening}</p>
            </div>
            <button type="button" className={quietButton} onClick={() => { setReplay(null); setReplayFenOverride(null); }}>Close replay</button>
          </div>
          <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(280px,.8fr)_minmax(0,1.2fr)]">
            <div className="overflow-hidden rounded-xl bg-[#0e1216] p-2 ring-1 ring-white/10">
              <Chessboard options={{ id: "nexus-arena-replay-board", position: selectedReplayFen ?? new Chess().fen(), boardOrientation: "white", allowDragging: false }} />
            </div>
            <div>
              <label className="text-xs text-slate-400">
                Move {replayPly}/{replay.plies}
                <input type="range" min={0} max={replay.plies} value={replayPly} onChange={(event) => { setReplayPly(Number(event.target.value)); setReplayFenOverride(null); }} className="mt-2 w-full accent-emerald-400" />
              </label>
              <div className="mt-3 grid max-h-64 grid-cols-2 gap-x-4 gap-y-1 overflow-y-auto rounded-lg bg-[#10151a] p-3 font-mono text-xs">
                {replay.moves.map((move) => (
                  <button key={move.ply} type="button" className={`rounded px-1 py-1 text-left ${move.ply === replayPly ? "bg-emerald-400/10 text-emerald-200" : "text-slate-400 hover:bg-white/5"}`} onClick={() => { setReplayPly(move.ply); setReplayFenOverride(null); }}>
                    {move.move_number}{move.mover_color === "w" ? "." : "..."} {move.san} <span className="text-slate-600">{move.engine}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {report ? (
        <section className={panel}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h3 className="text-lg font-semibold text-white">Tournament performance report</h3>
              <p className="mt-1 text-sm text-slate-400">{report.games_completed} games · {report.analysis_completed} games analyzed · {report.analysis_source}</p>
            </div>
            <div className="rounded-lg bg-white/[0.04] px-3 py-2 text-right">
              <p className="text-[10px] uppercase text-slate-500">NEXUS score</p>
              <p className="font-mono text-lg text-emerald-200">{report.score_percent.toFixed(1)}%</p>
            </div>
          </div>
          <p className="mt-3 text-xs text-amber-200/80">
            These are automated Stockfish comparisons at {report.critical_threshold_cp} cp thresholds. They identify review candidates; they do not prove a move is objectively bad or classify a weakness with human certainty.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric label="Critical positions" value={String(report.critical_count)} />
            <Metric label="Inaccuracies" value={String(report.classification_counts.inaccuracy ?? 0)} />
            <Metric label="Mistakes" value={String(report.classification_counts.mistake ?? 0)} />
            <Metric label="Blunders" value={String(report.classification_counts.blunder ?? 0)} />
            <Metric label="Possible tactical misses" value={String(report.possible_tactical_misses)} />
          </div>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div>
              <h4 className="text-sm font-semibold text-slate-200">Recommendations</h4>
              <ul className="mt-2 list-disc space-y-2 pl-5 text-sm leading-6 text-slate-400">
                {report.recommendations.map((item) => <li key={item}>{item}</li>)}
              </ul>
              <p className="mt-3 text-xs text-slate-500">Mean loss among recorded critical positions: {report.mean_critical_loss_cp === null ? "—" : `${report.mean_critical_loss_cp} cp`}. Stockfish preferred a different move in {report.stockfish_candidate_disagreements} critical positions.</p>
            </div>
            <div>
              <h4 className="text-sm font-semibold text-slate-200">Critical positions · replay to inspect</h4>
              <div className="mt-2 max-h-72 space-y-2 overflow-y-auto">
                {report.critical_positions.map((position, index) => (
                  <div key={`${position.game_number}-${position.ply}-${index}`} className="rounded-lg border border-white/[0.06] bg-[#10151a] p-3">
                    <span className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-amber-200">Game {position.game_number} · move {position.move_number} · {position.classification}</span>
                      <span className="font-mono text-slate-300">{position.loss_cp} cp</span>
                    </span>
                    <p className="mt-1 font-mono text-[10px] text-slate-500">NEXUS {position.nexus_move} · SF {position.stockfish_bestmove ?? "—"} · {scoreText(position.stockfish_before_cp_white, position.stockfish_before_mate_white)} → {scoreText(position.stockfish_after_cp_white, position.stockfish_after_mate_white)}</p>
                    <p className="mt-1 break-all font-mono text-[10px] text-slate-600">{position.fen}</p>
                    <details className="mt-2 text-[10px] text-slate-500">
                      <summary className="cursor-pointer">Search details and principal variations</summary>
                      <p className="mt-2">NEXUS: depth {position.nexus_search.depth ?? "—"}, {position.nexus_search.nodes?.toLocaleString() ?? "—"} nodes, {position.nexus_search.elapsed_ms?.toFixed(1) ?? "—"} ms · {position.nexus_search.pv.join(" ") || "PV unavailable"}</p>
                      <p className="mt-2">Stockfish before: depth {position.stockfish_before_depth ?? "—"} · {position.stockfish_before_pv.join(" ") || "PV unavailable"}</p>
                      <p className="mt-2">Stockfish after: depth {position.stockfish_after_depth ?? "—"} · {position.stockfish_after_pv.join(" ") || "PV unavailable"}</p>
                    </details>
                    <button type="button" className={`${quietButton} mt-2`} onClick={() => void openCritical(position)}>Replay this position</button>
                  </div>
                ))}
                {report.critical_positions.length === 0 ? <p className="rounded-lg bg-[#10151a] p-3 text-sm text-slate-500">No positions crossed the configured critical threshold.</p> : null}
              </div>
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );

}
