import { useCallback, useEffect, useRef, useState } from "react";

export interface StockfishLine {
  multipv: number;
  depth: number;
  scoreCp: number | null;
  mate: number | null;
  nodes: number | null;
  nps: number | null;
  pv: string[];
}

interface SearchResult {
  bestmove: string | null;
  lines: StockfishLine[];
}

interface ActiveSearch {
  turnSign: 1 | -1;
  lines: Map<number, StockfishLine>;
  resolve?: (result: SearchResult) => void;
  timeout?: number;
}

export interface StockfishLimits {
  depth?: number;
  movetimeMs?: number;
  multipv?: number;
  hashMb?: number;
}

function parseInfo(line: string, turnSign: 1 | -1): StockfishLine | null {
  const tokens = line.trim().split(/\s+/);
  const depthIndex = tokens.indexOf("depth");
  const scoreIndex = tokens.indexOf("score");
  if (depthIndex < 0 || scoreIndex < 0 || !tokens[depthIndex + 1]) return null;

  const depth = Number(tokens[depthIndex + 1]);
  const multipvIndex = tokens.indexOf("multipv");
  const multipv = multipvIndex >= 0 ? Number(tokens[multipvIndex + 1]) : 1;
  const scoreKind = tokens[scoreIndex + 1];
  const rawScore = Number(tokens[scoreIndex + 2]);
  if (!Number.isFinite(depth) || !Number.isFinite(multipv) || !Number.isFinite(rawScore)) return null;

  const pvIndex = tokens.indexOf("pv");
  const nodesIndex = tokens.indexOf("nodes");
  const npsIndex = tokens.indexOf("nps");
  return {
    multipv,
    depth,
    scoreCp: scoreKind === "cp" ? rawScore * turnSign : null,
    mate: scoreKind === "mate" ? rawScore * turnSign : null,
    nodes: nodesIndex >= 0 ? Number(tokens[nodesIndex + 1]) : null,
    nps: npsIndex >= 0 ? Number(tokens[npsIndex + 1]) : null,
    pv: pvIndex >= 0 ? tokens.slice(pvIndex + 1) : [],
  };
}

export function formatStockfishScore(line: StockfishLine): string {
  if (line.mate !== null) return `${line.mate > 0 ? "+" : ""}M${line.mate}`;
  if (line.scoreCp === null) return "—";
  const pawns = line.scoreCp / 100;
  return `${pawns > 0 ? "+" : ""}${pawns.toFixed(2)}`;
}

export function useStockfish() {
  const workerRef = useRef<Worker | null>(null);
  const readyRef = useRef(false);
  const readyPromiseRef = useRef<Promise<void> | null>(null);
  const activeRef = useRef<ActiveSearch | null>(null);
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);
  const [searching, setSearching] = useState(false);
  const [lines, setLines] = useState<StockfishLine[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback((): Promise<void> => {
    if (readyRef.current) return Promise.resolve();
    if (readyPromiseRef.current) return readyPromiseRef.current;

    setLoading(true);
    setError(null);
    readyPromiseRef.current = new Promise<void>((resolve, reject) => {
      const worker = new Worker("/stockfish/stockfish-19-single.js");
      workerRef.current = worker;
      worker.onerror = (event) => {
        const message = event.message || "Stockfish worker failed to load.";
        setError(message);
        setLoading(false);
        readyPromiseRef.current = null;
        reject(new Error(message));
      };
      worker.onmessage = (event: MessageEvent<string>) => {
        const message = String(event.data);
        if (message.includes("uciok")) {
          worker.postMessage("isready");
          return;
        }
        if (message.includes("readyok")) {
          readyRef.current = true;
          setReady(true);
          setLoading(false);
          resolve();
          return;
        }
        if (message.startsWith("info ")) {
          const active = activeRef.current;
          if (!active) return;
          const parsed = parseInfo(message, active.turnSign);
          if (!parsed) return;
          active.lines.set(parsed.multipv, parsed);
          setLines(Array.from(active.lines.values()).sort((a, b) => a.multipv - b.multipv));
          return;
        }
        if (message.startsWith("bestmove ")) {
          const active = activeRef.current;
          if (!active) return;
          if (active.timeout !== undefined) window.clearTimeout(active.timeout);
          activeRef.current = null;
          setSearching(false);
          active.resolve?.({
            bestmove: message.split(/\s+/)[1] ?? null,
            lines: Array.from(active.lines.values()).sort((a, b) => a.multipv - b.multipv),
          });
        }
      };
      worker.postMessage("uci");
    });
    return readyPromiseRef.current;
  }, []);

  const begin = useCallback(
    async (fen: string, limits: StockfishLimits, continuous: boolean): Promise<SearchResult | void> => {
      const worker = workerRef.current;
      if (!worker || !readyRef.current) throw new Error("Load Stockfish before searching.");
      if (activeRef.current) throw new Error("Stockfish is already searching.");

      const turnSign: 1 | -1 = fen.split(/\s+/)[1] === "b" ? -1 : 1;
      const active: ActiveSearch = { turnSign, lines: new Map() };
      activeRef.current = active;
      setLines([]);
      setSearching(true);
      worker.postMessage(`setoption name MultiPV value ${limits.multipv ?? 3}`);
      if (limits.hashMb !== undefined) {
        const hashMb = Math.max(1, Math.min(256, Math.trunc(limits.hashMb)));
        worker.postMessage(`setoption name Hash value ${hashMb}`);
      }
      worker.postMessage(`position fen ${fen}`);

      if (continuous) {
        worker.postMessage("go infinite");
        return;
      }

      const depth = Math.max(1, Math.min(30, Math.trunc(limits.depth ?? 12)));
      const movetimeMs = Math.max(100, Math.min(30_000, Math.trunc(limits.movetimeMs ?? 1000)));
      worker.postMessage(limits.depth ? `go depth ${depth}` : `go movetime ${movetimeMs}`);
      return new Promise<SearchResult>((resolve) => {
        active.resolve = resolve;
        active.timeout = window.setTimeout(() => {
          if (activeRef.current === active) worker.postMessage("stop");
        }, Math.max(movetimeMs + 10_000, 30_000));
      });
    },
    [],
  );

  const search = useCallback(
    async (fen: string, limits: StockfishLimits): Promise<SearchResult> => {
      await load();
      const result = await begin(fen, limits, false);
      if (!result) throw new Error("Stockfish search did not return a result.");
      return result;
    },
    [begin, load],
  );

  const startContinuous = useCallback(
    async (fen: string, multipv = 3) => {
      await load();
      await begin(fen, { multipv }, true);
    },
    [begin, load],
  );

  const stop = useCallback(() => {
    if (activeRef.current) workerRef.current?.postMessage("stop");
  }, []);

  useEffect(
    () => () => {
      if (activeRef.current?.timeout !== undefined) {
        window.clearTimeout(activeRef.current.timeout);
      }
      workerRef.current?.terminate();
    },
    [],
  );

  return { loading, ready, searching, lines, error, load, search, startContinuous, stop };
}
