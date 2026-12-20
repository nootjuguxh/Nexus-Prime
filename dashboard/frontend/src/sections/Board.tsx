import { Chess, type Square } from "chess.js";
import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chessboard } from "react-chessboard";
import { useApi } from "../api";
import { formatStockfishScore, useStockfish, type StockfishLine } from "../useStockfish";

type GameMode = "human-nexus" | "nexus-stockfish" | "nexus-self" | "stockfish-self";
type EvalEngine = "nexus" | "stockfish";
type RunState = "ready" | "running" | "paused" | "finished";

interface EngineSearch {
  fen: string;
  scoreCp: number;
  scoreMate: number | null;
  depth: number;
  nodes: number;
  nps: number;
  elapsedMs: number;
  pv: string;
  bestmove: string;
}

interface StockfishStatus {
  installed: boolean;
  ready: boolean;
  version: string;
  status: string;
  engine: string;
}

const panel = "panel";
const quietButton = "btn btn-ghost";

function statusText(game: Chess): string {
  if (game.isCheckmate()) return `${game.turn() === "w" ? "Black" : "White"} wins by checkmate`;
  if (game.isStalemate()) return "Draw by stalemate";
  if (game.isDraw()) return "Game drawn";
  if (game.isCheck()) return `${game.turn() === "w" ? "White" : "Black"} to move · check`;
  return `${game.turn() === "w" ? "White" : "Black"} to move`;
}

function evalLabel(cp: number | null | undefined): string {
  if (cp === null || cp === undefined || !Number.isFinite(cp)) return "—";
  const value = cp / 100;
  return `${value > 0 ? "+" : ""}${value.toFixed(2)}`;
}

function engineScoreLabel(info: EngineSearch): string {
  if (info.scoreMate !== null) return `${info.scoreMate > 0 ? "+" : ""}M${info.scoreMate}`;
  return evalLabel(info.scoreCp);
}

function EvalBar({ scoreCp, scoreLabel, provider }: { scoreCp: number | null; scoreLabel: string; provider: EvalEngine }) {
  const whiteShare =
    scoreCp === null ? 50 : 50 + (Math.max(-1200, Math.min(1200, scoreCp)) / 1200) * 46;
  return (
    <div className="flex h-full min-h-[300px] w-12 flex-col items-center justify-between py-1">
      <span className="font-mono text-xs font-semibold text-slate-100">{scoreLabel}</span>
      <div className="relative my-2 w-3 flex-1 overflow-hidden rounded-full bg-slate-700 ring-1 ring-white/10">
        <div
          className="absolute inset-x-0 bg-slate-100 transition-[height] duration-300"
          style={{ height: `${whiteShare}%`, bottom: 0 }}
        />
      </div>
      <span className={`text-[9px] font-semibold uppercase tracking-wide ${provider === "nexus" ? "text-emerald-300" : "text-cyan-300"}`}>
        {provider === "nexus" ? "NEXUS" : "Stockfish"}
      </span>
    </div>
  );
}

function scoreFor(line: StockfishLine | null): number | null {
  if (!line) return null;
  if (line.scoreCp !== null) return line.scoreCp;
  if (line.mate !== null) return line.mate > 0 ? 30000 - line.mate : -30000 - line.mate;
  return null;
}

async function requestNexus(fen: string, movetimeMs: number): Promise<EngineSearch> {
  const response = await fetch("/api/engine/move", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fen, movetime_ms: movetimeMs }),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.detail ?? `NEXUS search failed (${response.status}).`);
  }
  const data = (await response.json()) as {
    bestmove: string;
    score_cp: number;
    score_mate: number | null;
    depth: number;
    nodes: number;
    nps: number;
    pv: string;
    elapsed_ms: number;
  };
  if (!data.bestmove || data.bestmove === "0000") {
    throw new Error("NEXUS returned no legal move for this position.");
  }
  const perspective = fen.split(/\s+/)[1] === "b" ? -1 : 1;
  return {
    fen,
    scoreCp: perspective * data.score_cp,
    scoreMate: data.score_mate === null ? null : perspective * data.score_mate,
    depth: data.depth,
    nodes: data.nodes,
    nps: data.nps,
    elapsedMs: data.elapsed_ms,
    pv: data.pv,
    bestmove: data.bestmove,
  };
}

function moveFromUci(game: Chess, uci: string) {
  if (!uci || uci === "0000" || uci.length < 4) throw new Error(`Invalid engine move: ${uci || "empty"}`);
  const move = game.move({
    from: uci.slice(0, 2),
    to: uci.slice(2, 4),
    promotion: uci.length > 4 ? uci[4] : undefined,
  });
  return move;
}

export function BoardSection() {
  const gameRef = useRef(new Chess());
  const sessionRef = useRef(0);
  const runningRef = useRef(false);
  const pausedRef = useRef(false);
  const loopPromiseRef = useRef<Promise<void> | null>(null);
  const nexusWhiteWorker = useStockfish();
  const stockfishBlackWorker = useStockfish();
  const { data: stockfishStatus } = useApi<StockfishStatus>("/api/stockfish");

  const [fen, setFen] = useState(gameRef.current.fen());
  const [fenDraft, setFenDraft] = useState(gameRef.current.fen());
  const [history, setHistory] = useState<string[]>([]);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [mode, setMode] = useState<GameMode>("human-nexus");
  const [nexusColor, setNexusColor] = useState<"w" | "b">("w");
  const [humanColor, setHumanColor] = useState<"w" | "b">("w");
  const [copied, setCopied] = useState<string | null>(null);
  const [evalEngine, setEvalEngine] = useState<EvalEngine>("nexus");
  const [thinkingMs, setThinkingMs] = useState(400);
  const [searchDepth, setSearchDepth] = useState(12);
  const [runState, setRunState] = useState<RunState>("ready");
  const [activeEngine, setActiveEngine] = useState<"NEXUS" | "Stockfish" | null>(null);
  const [nexusInfo, setNexusInfo] = useState<EngineSearch | null>(null);
  const [stockfishInfo, setStockfishInfo] = useState<{ fen: string; line: StockfishLine } | null>(null);
  const [candidateLines, setCandidateLines] = useState<StockfishLine[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [savedPgn, setSavedPgn] = useState<string | null>(null);
  const [selectedMove, setSelectedMove] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: string; to: string } | null>(null);
  const [teacherSaved, setTeacherSaved] = useState<string | null>(null);

  useEffect(() => {
    if (mode === "human-nexus") setFlipped(humanColor === "b");
  }, [humanColor, mode]);

  const publish = useCallback((game: Chess, move: { from: string; to: string } | null) => {
    setFen(game.fen());
    setFenDraft(game.fen());
    setHistory(game.history());
    setLastMove(move);
    setSelectedMove(null);
    setCandidateLines([]);
  }, []);

  const pause = useCallback(() => {
    if (!runningRef.current) return;
    pausedRef.current = true;
    setRunState("paused");
  }, []);

  const stop = useCallback(() => {
    runningRef.current = false;
    pausedRef.current = false;
    sessionRef.current += 1;
    nexusWhiteWorker.stop();
    stockfishBlackWorker.stop();
    setActiveEngine(null);
    setRunState("ready");
  }, [nexusWhiteWorker, stockfishBlackWorker]);

  const playLoop = useCallback(
    async (session: number) => {
      while (runningRef.current && sessionRef.current === session) {
        while (pausedRef.current && runningRef.current && sessionRef.current === session) {
          await new Promise((resolve) => window.setTimeout(resolve, 120));
        }
        if (!runningRef.current || sessionRef.current !== session) break;

        const game = gameRef.current;
        if (game.isGameOver()) {
          runningRef.current = false;
          setRunState("finished");
          setActiveEngine(null);
          break;
        }

        const side = game.turn();
        const isNexus =
          mode === "nexus-self" ||
          (mode === "nexus-stockfish" && side === nexusColor);
        const fenBefore = game.fen();
        setActiveEngine(isNexus ? "NEXUS" : "Stockfish");
        setError(null);
        try {
          let uci: string;
          if (isNexus) {
            const result = await requestNexus(fenBefore, thinkingMs);
            if (!runningRef.current || sessionRef.current !== session) break;
            setNexusInfo(result);
            uci = result.bestmove;
          } else {
            const worker = mode === "stockfish-self" && side === "w"
              ? nexusWhiteWorker
              : stockfishBlackWorker;
            const result = await worker.search(fenBefore, {
              depth: searchDepth,
              movetimeMs: thinkingMs,
              multipv: 1,
            });
            if (!runningRef.current || sessionRef.current !== session) break;
            const line = result.lines[0] ?? null;
            if (line) setStockfishInfo({ fen: fenBefore, line });
            setCandidateLines(result.lines);
            if (!result.bestmove || result.bestmove === "0000") {
              throw new Error("Stockfish returned no legal move for this position.");
            }
            uci = result.bestmove;
          }
          const move = moveFromUci(game, uci);
          publish(game, { from: move.from, to: move.to });
          await new Promise((resolve) => window.setTimeout(resolve, 450));
        } catch (reason) {
          if (runningRef.current && sessionRef.current === session) {
            setError(reason instanceof Error ? reason.message : "Engine move failed.");
            runningRef.current = false;
            setRunState("paused");
          }
          break;
        }
      }
      if (sessionRef.current === session) {
        setActiveEngine(null);
        if (!runningRef.current && !gameRef.current.isGameOver()) setRunState("paused");
      }
    },
    [mode, nexusColor, nexusWhiteWorker, publish, searchDepth, stockfishBlackWorker, thinkingMs],
  );

  const playNexusReply = useCallback(async () => {
    const game = gameRef.current;
    if (game.isGameOver()) return;
    const fenBefore = game.fen();
    setActiveEngine("NEXUS");
    setError(null);
    try {
      const result = await requestNexus(fenBefore, thinkingMs);
      if (gameRef.current.fen() !== fenBefore) return;
      setNexusInfo(result);
      const move = moveFromUci(gameRef.current, result.bestmove);
      publish(gameRef.current, { from: move.from, to: move.to });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "NEXUS reply failed.");
    } finally {
      setActiveEngine(null);
    }
  }, [publish, thinkingMs]);

  const start = useCallback(async () => {
    if (mode === "human-nexus") {
      setError(null);
      if (!gameRef.current.isGameOver() && gameRef.current.turn() !== humanColor) {
        await playNexusReply();
      }
      return;
    }
    if (pausedRef.current && runningRef.current) {
      pausedRef.current = false;
      setRunState("running");
      return;
    }
    if (runningRef.current) return;

    setError(null);
    setSavedPgn(null);
    if (mode !== "nexus-self") {
      try {
        if (mode === "stockfish-self") {
          await Promise.all([nexusWhiteWorker.load(), stockfishBlackWorker.load()]);
        } else {
          await stockfishBlackWorker.load();
        }
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : "Stockfish failed to load.");
        return;
      }
    }
    runningRef.current = true;
    pausedRef.current = false;
    setRunState("running");
    const session = ++sessionRef.current;
    const promise = playLoop(session);
    loopPromiseRef.current = promise;
    await promise;
  }, [humanColor, mode, nexusWhiteWorker, playLoop, playNexusReply, stockfishBlackWorker]);

  const restart = useCallback(async () => {
    const oldLoop = loopPromiseRef.current;
    runningRef.current = false;
    pausedRef.current = false;
    sessionRef.current += 1;
    nexusWhiteWorker.stop();
    stockfishBlackWorker.stop();
    setActiveEngine(null);
    if (oldLoop) await oldLoop;
    const fresh = new Chess();
    gameRef.current = fresh;
    setNexusInfo(null);
    setStockfishInfo(null);
    setCandidateLines([]);
    setSavedPgn(null);
    setError(null);
    setPendingPromotion(null);
    publish(fresh, null);
    setRunState("ready");
    if (mode === "human-nexus") {
      setFlipped(humanColor === "b");
      if (humanColor === "b") void playNexusReply();
    }
  }, [humanColor, mode, nexusWhiteWorker, playNexusReply, publish, stockfishBlackWorker]);

  const analyzeCurrent = useCallback(async () => {
    const position = gameRef.current.fen();
    setError(null);
    try {
      if (evalEngine === "nexus") {
        setActiveEngine("NEXUS");
        const info = await requestNexus(position, thinkingMs);
        setNexusInfo(info);
      } else {
        const worker = mode === "stockfish-self" && gameRef.current.turn() === "w"
          ? nexusWhiteWorker
          : stockfishBlackWorker;
        setActiveEngine("Stockfish");
        const result = await worker.search(position, {
          depth: searchDepth,
          movetimeMs: thinkingMs,
          multipv: 3,
        });
        const line = result.lines[0];
        setStockfishInfo(line ? { fen: position, line } : null);
        setCandidateLines(result.lines);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Position analysis failed.");
    } finally {
      setActiveEngine(null);
    }
  }, [evalEngine, mode, nexusWhiteWorker, searchDepth, stockfishBlackWorker, thinkingMs]);

  const makeManualMove = useCallback(
    (from: string, to: string, promotion?: string) => {
      if (runningRef.current || activeEngine) return false;
      if (mode === "human-nexus" && gameRef.current.turn() !== humanColor) return false;
      try {
        const game = gameRef.current;
        const piece = game.get(from as Square);
        const needsPromotion = piece?.type === "p" && (to.endsWith("8") || to.endsWith("1"));
        if (needsPromotion && !promotion) {
          const legal = game.moves({ square: from as Square, verbose: true }).some((move) => move.to === to);
          if (!legal) return false;
          setPendingPromotion({ from, to });
          setSelectedMove(null);
          return true;
        }
        const move = game.move({ from, to, promotion: needsPromotion ? promotion : undefined });
        setPendingPromotion(null);
        publish(game, { from: move.from, to: move.to });
        if (mode === "human-nexus" && !game.isGameOver() && game.turn() !== humanColor) {
          void playNexusReply();
        }
        return true;
      } catch {
        return false;
      }
    },
    [activeEngine, humanColor, mode, playNexusReply, publish],
  );

  const onSquareClick = useCallback((square: string) => {
    if (!selectedMove) {
      if (gameRef.current.get(square as Square)?.color === gameRef.current.turn()) setSelectedMove(square);
      return;
    }
    if (!makeManualMove(selectedMove, square)) setSelectedMove(square);
    else setSelectedMove(null);
  }, [makeManualMove, selectedMove]);

  const legalMoveStyles = useMemo(() => {
    const styles: Record<string, CSSProperties> = {};
    if (selectedMove) {
      for (const move of gameRef.current.moves({ square: selectedMove as Square, verbose: true })) {
        styles[move.to] = gameRef.current.get(move.to as Square)
          ? { background: "radial-gradient(transparent 62%, rgba(45, 212, 191, .58) 64%)" }
          : { background: "radial-gradient(rgba(45, 212, 191, .48) 0 18%, transparent 20%)" };
      }
    }
    return styles;
  }, [selectedMove, fen]);

  const recommendedMoveArrow = evalEngine === "stockfish" && stockfishInfo?.fen === fen
    ? stockfishInfo.line.pv[0]
    : evalEngine === "nexus" && nexusInfo?.fen === fen
      ? nexusInfo.bestmove
      : undefined;

  const boardOptions = useMemo(
    () => ({
      id: "nexus-lab-board",
      position: fen,
      boardOrientation: flipped ? ("black" as const) : ("white" as const),
      showAnimations: true,
      animationDurationInMs: 180,
      allowDrawingArrows: false,
      darkSquareStyle: { backgroundColor: "#567565" },
      lightSquareStyle: { backgroundColor: "#e7e8d8" },
      darkSquareNotationStyle: { color: "#e3eee6" },
      lightSquareNotationStyle: { color: "#52675a" },
      arrows: recommendedMoveArrow && recommendedMoveArrow.length >= 4
        ? [{ startSquare: recommendedMoveArrow.slice(0, 2), endSquare: recommendedMoveArrow.slice(2, 4), color: "rgba(45, 212, 191, .88)" }]
        : [],
      clearArrowsOnPositionChange: true,
      squareStyles: {
        ...legalMoveStyles,
        ...(lastMove
          ? {
              [lastMove.from]: { backgroundColor: "rgba(151, 190, 96, .36)" },
              [lastMove.to]: { backgroundColor: "rgba(151, 190, 96, .56)" },
            }
          : {}),
        ...(selectedMove ? { [selectedMove]: { outline: "3px solid #39c99a", outlineOffset: "-3px" } } : {}),
      },
      onSquareClick: ({ square }: { square: string }) => onSquareClick(square),
      onPieceDrop: ({ sourceSquare, targetSquare }: { sourceSquare: string; targetSquare: string | null }) =>
        targetSquare ? makeManualMove(sourceSquare, targetSquare) : false,
    }),
    [fen, flipped, lastMove, legalMoveStyles, makeManualMove, onSquareClick, recommendedMoveArrow, selectedMove],
  );

  const currentGame = gameRef.current;
  const currentScore = evalEngine === "nexus"
    ? nexusInfo?.scoreCp ?? null
    : stockfishInfo ? scoreFor(stockfishInfo.line) : null;
  const currentScoreLabel = evalEngine === "nexus"
    ? nexusInfo ? engineScoreLabel(nexusInfo) : "—"
    : stockfishInfo ? formatStockfishScore(stockfishInfo.line) : "—";
  const activeModeName = mode === "human-nexus"
    ? "Play against NEXUS"
    : mode === "nexus-stockfish"
      ? "NEXUS vs Stockfish"
      : mode === "nexus-self"
        ? "NEXUS self-play"
        : "Stockfish self-play";
  const currentTurnLabel = currentGame.turn() === "w" ? "White" : "Black";

  const loadFen = () => {
    try {
      const next = new Chess(fenDraft);
      stop();
      gameRef.current = next;
      setError(null);
      setNexusInfo(null);
      setStockfishInfo(null);
      setCandidateLines([]);
      setTeacherSaved(null);
      setPendingPromotion(null);
      publish(next, null);
      if (mode === "human-nexus" && !next.isGameOver() && next.turn() !== humanColor) {
        void playNexusReply();
      }
    } catch {
      setError("That FEN is invalid.");
    }
  };

  const undoMove = () => {
    if (runningRef.current || activeEngine) return;
    const game = gameRef.current;
    game.undo();
    if (mode === "human-nexus" && game.history().length > 0 && game.turn() !== humanColor) {
      game.undo();
    }
    setNexusInfo(null);
    setStockfishInfo(null);
    setPendingPromotion(null);
    publish(game, null);
  };

  const copyText = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      window.setTimeout(() => setCopied((current) => (current === label ? null : current)), 1600);
    } catch {
      setError(`Could not copy ${label}.`);
    }
  };

  const saveGame = async () => {
    const game = gameRef.current;
    if (!game.isGameOver()) return;
    try {
      const pgn = game.pgn();
      const response = await fetch("/api/stockfish/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pgn }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.detail ?? "Could not save PGN.");
      }
      const result = await response.json();
      setSavedPgn(result.path);
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save PGN.");
    }
  };

  const saveTeacherSample = async () => {
    if (stockfishInfo?.fen !== fen || candidateLines.length === 0) return;
    try {
      const response = await fetch("/api/stockfish/teacher-samples", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fen,
          candidates: candidateLines.map((line) => ({
            depth: line.depth,
            score_cp: line.scoreCp,
            mate: line.mate,
            pv: line.pv,
          })),
        }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.detail ?? "Could not save teacher data.");
      }
      const result = await response.json();
      setTeacherSaved(result.path);
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save teacher data.");
    }
  };

  const playCandidate = (uci: string) => {
    try {
      const move = moveFromUci(gameRef.current, uci);
      publish(gameRef.current, { from: move.from, to: move.to });
      setError(null);
      if (mode === "human-nexus" && !gameRef.current.isGameOver() && gameRef.current.turn() !== humanColor) {
        void playNexusReply();
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Candidate move could not be played.");
    }
  };

  const providerInfo = evalEngine === "nexus" && nexusInfo?.fen === fen ? nexusInfo : null;
  const providerStockfish = evalEngine === "stockfish" && stockfishInfo?.fen === fen ? stockfishInfo.line : null;

  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-5">
      <section className={`${panel} overflow-hidden`}>
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.07] px-5 py-5 lg:px-7">
          <div>
            <div className="mb-1 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[.2em] text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Chess laboratory
            </div>
            <h2 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">{activeModeName}</h2>
            <p className="mt-1 text-sm text-slate-400">
              {mode === "human-nexus" && !currentGame.isGameOver()
                ? currentGame.turn() === humanColor
                  ? `${statusText(currentGame)} · your move`
                  : `${statusText(currentGame)} · NEXUS to move`
                : statusText(currentGame)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="mr-1 text-xs font-medium text-slate-400" htmlFor="eval-provider">Evaluation</label>
            <select
              id="eval-provider"
              value={evalEngine}
              onChange={(event) => setEvalEngine(event.target.value as EvalEngine)}
              className="rounded-lg border border-white/10 bg-[#0f1318] px-3 py-2 text-sm text-slate-100 outline-none focus:border-emerald-400/60"
            >
              <option value="nexus">NEXUS Engine</option>
              <option value="stockfish">Stockfish 19.0.2</option>
            </select>
            <button type="button" className={quietButton} onClick={() => setFlipped((value) => !value)}>Flip board</button>
            <button type="button" className={quietButton} onClick={() => void copyText("FEN", fen)}>Copy FEN</button>
          </div>
        </div>

        <div className="grid gap-5 p-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(320px,.7fr)] lg:gap-7 lg:p-7">
          <div className="min-w-0">
            <div className="mx-auto flex w-full max-w-[760px] items-stretch gap-3 sm:gap-5">
              <EvalBar scoreCp={currentScore} scoreLabel={currentScoreLabel} provider={evalEngine} />
              <div className="min-w-0 flex-1 overflow-hidden rounded-xl bg-[#0e1216] p-1.5 shadow-[0_20px_65px_rgba(0,0,0,.35)] ring-1 ring-white/10 sm:p-2">
                <Chessboard options={boardOptions} />
              </div>
            </div>
            {pendingPromotion ? (
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-emerald-400/20 bg-emerald-400/[0.06] px-3 py-2">
                <span className="text-xs text-emerald-100">Promote pawn</span>
                {(["q", "r", "b", "n"] as const).map((piece) => (
                  <button
                    key={piece}
                    type="button"
                    className={quietButton}
                    onClick={() => makeManualMove(pendingPromotion.from, pendingPromotion.to, piece)}
                  >
                    {piece === "q" ? "Queen" : piece === "r" ? "Rook" : piece === "b" ? "Bishop" : "Knight"}
                  </button>
                ))}
                <button type="button" className={quietButton} onClick={() => setPendingPromotion(null)}>Cancel</button>
              </div>
            ) : null}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm">
                <span className={`h-2 w-2 rounded-full ${runState === "running" || activeEngine ? "animate-pulse bg-emerald-400" : "bg-slate-600"}`} />
                <span className="text-slate-300">
                  {activeEngine
                    ? `${activeEngine} thinking`
                    : mode === "human-nexus"
                      ? currentGame.isGameOver()
                        ? "Game complete"
                        : currentGame.turn() === humanColor
                          ? "Your move"
                          : "Waiting for NEXUS"
                      : runState === "paused"
                        ? "Match paused"
                        : runState === "finished"
                          ? "Game complete"
                          : "Ready"}
                </span>
                {runState === "running" ? <span className="text-slate-500">· {currentTurnLabel} to move</span> : null}
              </div>
              <div className="flex flex-wrap gap-2">
                {mode === "human-nexus" ? (
                  <button type="button" className="inline-flex items-center justify-center rounded-lg bg-emerald-400 px-4 py-2 text-sm font-semibold text-[#082019] shadow-lg shadow-emerald-950/30 transition hover:bg-emerald-300" onClick={() => void start()} disabled={activeEngine !== null || currentGame.isGameOver() || currentGame.turn() === humanColor}>
                    Ask NEXUS to move
                  </button>
                ) : runState === "running" ? (
                  <button type="button" className={quietButton} onClick={pause}>Pause after move</button>
                ) : runState === "paused" ? (
                  <button type="button" className={`${quietButton} border-emerald-400/30 text-emerald-200`} onClick={() => void start()}>Resume</button>
                ) : (
                  <button type="button" className="inline-flex items-center justify-center rounded-lg bg-emerald-400 px-4 py-2 text-sm font-semibold text-[#082019] shadow-lg shadow-emerald-950/30 transition hover:bg-emerald-300" onClick={() => void start()} disabled={runState === "finished"}>
                    Start match
                  </button>
                )}
                <button type="button" className={quietButton} onClick={() => void restart()} disabled={runState === "ready" && currentGame.history().length === 0}>Restart</button>
                {mode === "human-nexus" ? null : (
                  <button type="button" className={quietButton} onClick={stop} disabled={!runningRef.current}>Stop</button>
                )}
              </div>
            </div>
          </div>

          <aside className="flex min-w-0 flex-col gap-4">
            <div className="rounded-xl border border-white/[0.07] bg-[#10151a] p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-100">Match setup</h3>
                <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider ${stockfishStatus?.installed ? "bg-cyan-400/10 text-cyan-200" : "bg-amber-400/10 text-amber-200"}`}>
                  {stockfishStatus?.installed ? "SF installed" : "SF unavailable"}
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs text-slate-400">
                  Game mode
                  <select value={mode} onChange={(event) => setMode(event.target.value as GameMode)} disabled={runState === "running" || runState === "paused"} className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#0d1116] px-3 py-2.5 text-sm text-slate-100">
                    <option value="human-nexus">Play against NEXUS</option>
                    <option value="nexus-stockfish">NEXUS vs Stockfish</option>
                    <option value="nexus-self">NEXUS vs NEXUS</option>
                    <option value="stockfish-self">Stockfish vs Stockfish</option>
                  </select>
                </label>
                {mode === "human-nexus" ? (
                  <label className="text-xs text-slate-400">
                    You play
                    <select value={humanColor} onChange={(event) => setHumanColor(event.target.value as "w" | "b")} disabled={activeEngine !== null || history.length > 0} className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#0d1116] px-3 py-2.5 text-sm text-slate-100">
                      <option value="w">White</option><option value="b">Black</option>
                    </select>
                  </label>
                ) : null}
                {mode === "nexus-stockfish" ? (
                  <label className="text-xs text-slate-400">
                    NEXUS plays
                    <select value={nexusColor} onChange={(event) => setNexusColor(event.target.value as "w" | "b")} disabled={runState === "running" || runState === "paused"} className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#0d1116] px-3 py-2.5 text-sm text-slate-100">
                      <option value="w">White</option><option value="b">Black</option>
                    </select>
                  </label>
                ) : null}
                <label className="text-xs text-slate-400">
                  Thinking time (ms)
                  <input type="number" min={100} max={10000} step={100} value={thinkingMs} onChange={(event) => setThinkingMs(Math.max(100, Math.min(10000, Number(event.target.value) || 100)))} disabled={runState === "running"} className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#0d1116] px-3 py-2.5 font-mono text-sm text-slate-100" />
                </label>
                <label className="text-xs text-slate-400">
                  Stockfish depth
                  <input type="number" min={1} max={30} value={searchDepth} onChange={(event) => setSearchDepth(Math.max(1, Math.min(30, Number(event.target.value) || 1)))} disabled={runState === "running"} className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#0d1116] px-3 py-2.5 font-mono text-sm text-slate-100" />
                </label>
              </div>
              <button type="button" onClick={() => void analyzeCurrent()} disabled={runState === "running" || activeEngine !== null} className={`${quietButton} mt-3 w-full border-emerald-400/20 text-emerald-100`}>
                Analyze current position with {evalEngine === "nexus" ? "NEXUS" : "Stockfish"}
              </button>
              <div className="mt-3 flex items-center justify-between border-t border-white/[0.06] pt-3 text-xs">
                <span className="text-slate-500">Stockfish worker</span>
                <span className={stockfishStatus?.installed ? "text-cyan-200" : "text-amber-200"}>
                  {stockfishStatus?.engine ?? "Checking local engine"}
                </span>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 2xl:grid-cols-2">
              <EngineCard title="NEXUS Engine" accent="emerald" info={nexusInfo} active={activeEngine === "NEXUS"} />
              <EngineCard title="Stockfish 19.0.2" accent="cyan" line={stockfishInfo?.line} active={activeEngine === "Stockfish"} />
            </div>
            {error ? <div role="alert" className="rounded-lg border border-rose-400/20 bg-rose-400/[0.07] px-3 py-2 text-sm text-rose-200">{error}</div> : null}
          </aside>
        </div>
      </section>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(300px,.9fr)]">
        <section className={`${panel} p-4 sm:p-5`}>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Move history</h3>
              <p className="mt-1 text-xs text-slate-500">{history.length} half-moves</p>
            </div>
            <button type="button" className={quietButton} onClick={undoMove} disabled={history.length === 0 || runState === "running"}>Undo</button>
          </div>
          {history.length === 0 ? <p className="rounded-lg bg-white/[0.025] px-3 py-4 text-sm text-slate-500">Moves will appear here as the game progresses.</p> : (
            <div className="grid max-h-64 grid-cols-2 gap-x-4 gap-y-1 overflow-y-auto rounded-lg bg-[#10151a] p-3 font-mono text-sm">
              {Array.from({ length: Math.ceil(history.length / 2) }, (_, index) => (
                <div key={index} className="contents">
                  <div className="text-slate-300"><span className="mr-2 text-slate-600">{index + 1}.</span>{history[index * 2]}</div>
                  <div className="text-slate-400">{history[index * 2 + 1] ?? ""}</div>
                </div>
              ))}
            </div>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <input value={fenDraft} onChange={(event) => setFenDraft(event.target.value)} aria-label="FEN position" placeholder="Paste FEN position" className="min-w-[220px] flex-1 rounded-lg border border-white/10 bg-[#0d1116] px-3 py-2 font-mono text-xs text-slate-200 outline-none focus:border-emerald-400/40" />
            <button type="button" className={quietButton} onClick={loadFen} disabled={runState === "running"}>Load FEN</button>
            <button type="button" className={quietButton} onClick={() => void copyText("PGN", currentGame.pgn() || fen)} disabled={history.length === 0}>Copy PGN</button>
            <button type="button" className={quietButton} onClick={() => void saveGame()} disabled={!currentGame.isGameOver()}>Save PGN</button>
          </div>
          {copied ? <p className="mt-2 text-xs text-emerald-300">Copied {copied}.</p> : null}
          {savedPgn ? <p className="mt-2 text-xs text-emerald-300">Saved: {savedPgn}</p> : null}
          {currentGame.isGameOver() ? <p className="mt-2 text-sm font-medium text-emerald-200">{statusText(currentGame)}</p> : null}
        </section>

        <section className={`${panel} p-4 sm:p-5`}>
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-white">Position analysis</h3>
              <p className="mt-1 text-xs text-slate-500">White-perspective score from the selected engine's latest search.</p>
            </div>
            <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase ${evalEngine === "nexus" ? "bg-emerald-400/10 text-emerald-200" : "bg-cyan-400/10 text-cyan-200"}`}>{evalEngine === "nexus" ? "NEXUS score" : "Stockfish score"}</span>
          </div>
          {evalEngine === "stockfish" && candidateLines.length > 0 && stockfishInfo?.fen === fen ? (
            <div className="space-y-3">
              <div className="space-y-2">
                {candidateLines.map((line) => (
                  <button key={line.multipv} type="button" onClick={() => {
                    const uci = line.pv[0];
                    if (uci) playCandidate(uci);
                  }} className="flex w-full items-start justify-between gap-3 rounded-lg border border-white/[0.06] bg-[#10151a] p-3 text-left hover:border-cyan-300/20">
                    <span className="min-w-0">
                      <span className="block font-mono text-sm text-cyan-100">{line.multipv}. {line.pv[0] ?? "—"} <span className="text-white">{formatStockfishScore(line)}</span></span>
                      <span className="mt-1 block truncate font-mono text-[11px] text-slate-500">{line.pv.join(" ")}</span>
                    </span>
                    <span className="shrink-0 text-right text-[10px] text-slate-500">d{line.depth}<br />{line.nodes?.toLocaleString() ?? "—"} nodes</span>
                  </button>
                ))}
              </div>
              <button type="button" className={quietButton} onClick={() => void saveTeacherSample()}>Save Stockfish teacher sample</button>
              {teacherSaved ? <p className="text-xs text-emerald-300">Saved: {teacherSaved}</p> : null}
            </div>
          ) : evalEngine === "nexus" && providerInfo ? (
            <div className="rounded-lg border border-emerald-300/10 bg-emerald-300/[0.035] p-4">
              <p className="font-mono text-lg text-emerald-100">{engineScoreLabel(providerInfo)} <span className="text-xs text-slate-500">White perspective</span></p>
              <p className="mt-2 font-mono text-xs text-slate-400">Best: {providerInfo.bestmove}</p>
              <p className="mt-2 font-mono text-xs leading-5 text-slate-500">{providerInfo.pv || "Principal variation unavailable"}</p>
              <button type="button" className={`${quietButton} mt-3`} onClick={() => playCandidate(providerInfo.bestmove)} disabled={runState === "running" || activeEngine !== null}>
                Play NEXUS best move
              </button>
            </div>
          ) : (
            <p className="rounded-lg bg-[#10151a] px-3 py-5 text-sm text-slate-500">Analyze the current position to display real {evalEngine === "nexus" ? "NEXUS" : "Stockfish"} evaluation and search information.</p>
          )}
          <div className="mt-4 grid grid-cols-3 gap-2">
            <SmallMetric label="Depth" value={evalEngine === "nexus" ? providerInfo?.depth : providerStockfish?.depth} />
            <SmallMetric label="Nodes" value={evalEngine === "nexus" ? providerInfo?.nodes : providerStockfish?.nodes} />
            <SmallMetric label="Time" value={evalEngine === "nexus" ? providerInfo?.elapsedMs : null} suffix="ms" />
          </div>
        </section>
      </div>
    </div>
  );
}

function EngineCard({
  title,
  accent,
  info,
  line,
  active,
}: {
  title: string;
  accent: "emerald" | "cyan";
  info?: EngineSearch | null;
  line?: StockfishLine | null;
  active: boolean;
}) {
  const color = accent === "emerald" ? "text-emerald-200" : "text-cyan-200";
  const score = info ? engineScoreLabel(info) : line ? formatStockfishScore(line) : "—";
  const depth = info?.depth ?? line?.depth;
  const nodes = info?.nodes ?? line?.nodes;
  const elapsed = info?.elapsedMs;
  const pv = info?.pv ?? line?.pv.join(" ");
  return (
    <div className="rounded-xl border border-white/[0.07] bg-[#10151a] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <h4 className={`text-xs font-semibold ${color}`}>{title}</h4>
        <span className={`inline-flex items-center gap-1.5 text-[10px] ${active ? "text-emerald-200" : "text-slate-500"}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${active ? "animate-pulse bg-emerald-400" : "bg-slate-600"}`} />
          {active ? "Thinking" : "Idle"}
        </span>
      </div>
      <div className="mt-2 flex items-baseline justify-between">
        <span className={`font-mono text-lg ${color}`}>{score}</span>
        <span className="text-[10px] text-slate-500">White perspective</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-slate-500">
        <span>Depth {depth ?? "—"}</span>
        <span>{nodes?.toLocaleString() ?? "—"} nodes</span>
        {line?.nps ? <span>{line.nps.toLocaleString()} NPS</span> : null}
        {elapsed !== undefined ? <span>{elapsed} ms</span> : null}
      </div>
      <p className="mt-2 truncate font-mono text-[10px] text-slate-500" title={pv}>{pv || "No search line yet"}</p>
    </div>
  );
}

function SmallMetric({ label, value, suffix }: { label: string; value?: number | null; suffix?: string }) {
  return (
    <div className="rounded-lg bg-[#10151a] px-3 py-2">
      <p className="text-[10px] uppercase tracking-wide text-slate-600">{label}</p>
      <p className="mt-1 font-mono text-sm text-slate-300">{value === undefined || value === null ? "—" : `${value.toLocaleString()}${suffix ? ` ${suffix}` : ""}`}</p>
    </div>
  );
}
