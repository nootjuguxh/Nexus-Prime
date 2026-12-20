"""Label quiet positions for V6 NNUE training.

Reads the UHO EPD or the 8moves_v3 PGN, labels each FEN with full-strength
Stockfish at a fixed node count, and writes JSONL. Lopsided scores, mates,
and in-check positions are dropped. The output stays out of git.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import random
import time
from multiprocessing import Process, Queue
from pathlib import Path
from queue import Empty

import chess
import chess.engine
import chess.pgn

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_UHO = REPO_ROOT / "benchmarks" / "openings" / "UHO_Lichess_4852_v1.epd"
DEFAULT_BOOK = REPO_ROOT / "benchmarks" / "openings" / "8moves_v3.pgn"
DEFAULT_ENGINE = REPO_ROOT / "stockfish" / "native" / "stockfish.exe"
DEFAULT_OUT = REPO_ROOT / "datasets" / "processed" / "v6_nnue_labels_500k.jsonl"


def split_for_fen(fen: str) -> str:
    digest = hashlib.sha256(fen.encode("utf-8")).hexdigest()
    return "heldout" if int(digest[:8], 16) % 5 == 0 else "train"


def load_done_fens(path: Path) -> set[str]:
    done: set[str] = set()
    if not path.exists():
        return done
    with path.open(encoding="utf-8") as handle:
        for line in handle:
            if not line.strip():
                continue
            done.add(json.loads(line)["fen"])
    return done


def uho_fens(path: Path, limit: int, skip: set[str], seed: int) -> list[str]:
    fens: list[str] = []
    seen = set(skip)
    with path.open(encoding="utf-8") as handle:
        for line in handle:
            fen = line.strip()
            if not fen or fen in seen:
                continue
            board = chess.Board(fen)
            if board.is_game_over() or board.is_check():
                continue
            seen.add(fen)
            fens.append(fen)
            if limit > 0 and len(fens) >= limit:
                break
    rng = random.Random(seed)
    rng.shuffle(fens)
    return fens


def pgn_fens(path: Path, openings: int, skip: set[str], seed: int) -> list[str]:
    rng = random.Random(seed)
    fens: list[str] = []
    seen = set(skip)
    taken = 0
    with path.open(encoding="utf-8") as handle:
        while openings <= 0 or taken < openings:
            game = chess.pgn.read_game(handle)
            if game is None:
                break
            board = game.end().board()
            if board.is_game_over() or board.is_check():
                continue
            taken += 1
            for extra in (0, 4, 8, 12):
                probe = board.copy(stack=False)
                ok = True
                for _ in range(extra):
                    if probe.is_game_over():
                        ok = False
                        break
                    probe.push(rng.choice(list(probe.legal_moves)))
                if not ok or probe.is_game_over() or probe.is_check():
                    continue
                fen = probe.fen()
                if fen not in seen:
                    seen.add(fen)
                    fens.append(fen)
    rng.shuffle(fens)
    return fens


def mixed_fens(
    roots: list[Path],
    stride: int,
    skip: set[str],
    limit: int,
    seed: int,
) -> list[str]:
    fens: list[str] = []
    seen = set(skip)
    for root in roots:
        if not root.exists():
            continue
        for path in sorted(root.rglob("*.pgn")):
            try:
                handle = path.open(encoding="utf-8", errors="ignore")
            except OSError:
                continue
            with handle:
                while True:
                    try:
                        game = chess.pgn.read_game(handle)
                    except Exception:
                        break
                    if game is None:
                        break
                    try:
                        moves = list(game.mainline_moves())
                    except Exception:
                        continue
                    board = game.board()
                    for ply, move in enumerate(moves):
                        if ply % stride == 0 and not board.is_check() and not board.is_game_over():
                            fen = board.fen()
                            if fen not in seen:
                                seen.add(fen)
                                fens.append(fen)
                                if limit > 0 and len(fens) >= limit:
                                    break
                        try:
                            board.push(move)
                        except Exception:
                            break
                    if limit > 0 and len(fens) >= limit:
                        break
    rng = random.Random(seed)
    rng.shuffle(fens)
    return fens


def worker_main(
    worker_id: int,
    engine_path: str,
    nodes: int,
    max_abs_sf: int,
    jobs: Queue,
    results: Queue,
) -> None:
    with chess.engine.SimpleEngine.popen_uci(engine_path) as engine:
        engine.configure({"Threads": 1, "Hash": 64})
        while True:
            fen = jobs.get()
            if fen is None:
                break
            board = chess.Board(fen)
            info = engine.analyse(board, chess.engine.Limit(nodes=nodes))
            score = info["score"].pov(board.turn)
            if score.is_mate():
                results.put((fen, None))
                continue
            sf = int(score.score())
            if abs(sf) > max_abs_sf:
                results.put((fen, None))
                continue
            results.put((fen, sf))
    results.put(("__done__", worker_id))


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", choices=("uho", "pgn", "mixed"), default="uho")
    parser.add_argument("--uho", type=Path, default=DEFAULT_UHO)
    parser.add_argument("--book", type=Path, default=DEFAULT_BOOK)
    parser.add_argument(
        "--pgn-root",
        type=Path,
        action="append",
        default=[],
        help="Extra PGN directory to scan for --source mixed.",
    )
    parser.add_argument("--pgn-stride", type=int, default=1)
    parser.add_argument("--engine", type=Path, default=DEFAULT_ENGINE)
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    parser.add_argument("--target", type=int, default=500_000)
    parser.add_argument("--openings", type=int, default=0)
    parser.add_argument("--nodes", type=int, default=20000)
    parser.add_argument("--max-abs-sf", type=int, default=250)
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--seed", type=int, default=20261219)
    parser.add_argument("--resume", action="store_true")
    parser.add_argument("--progress-every", type=int, default=200)
    args = parser.parse_args()

    if args.workers < 1 or args.workers > 3:
        raise SystemExit("workers must be 1, 2, or 3")
    if not args.engine.exists():
        raise SystemExit(f"missing engine: {args.engine}")

    args.out.parent.mkdir(parents=True, exist_ok=True)
    done = load_done_fens(args.out) if args.resume else set()
    kept = len(done)
    if kept >= args.target:
        print(f"already have {kept} positions in {args.out}")
        return 0

    # Over-sample candidates because lopsided scores and mates are dropped.
    candidate_limit = max(args.target * 3, args.target - kept + 1000)
    if args.source == "uho":
        candidates = uho_fens(args.uho, candidate_limit, done, args.seed)
    elif args.source == "mixed":
        roots = [
            REPO_ROOT / "experiments",
            REPO_ROOT.parent / "NEXUS-0.4.0-dev" / "experiments",
        ] + list(args.pgn_root)
        candidates = mixed_fens(roots, args.pgn_stride, done, candidate_limit, args.seed)
    else:
        candidates = pgn_fens(args.book, args.openings, done, args.seed)
    if not candidates:
        raise SystemExit("no candidate positions")

    jobs: Queue = Queue(maxsize=args.workers * 8)
    results: Queue = Queue()
    workers = [
        Process(
            target=worker_main,
            args=(
                worker_id,
                str(args.engine),
                args.nodes,
                args.max_abs_sf,
                jobs,
                results,
            ),
        )
        for worker_id in range(args.workers)
    ]
    for process in workers:
        process.start()

    dropped = 0
    submitted = 0
    finished_workers = 0
    started = time.time()
    mode = "a" if args.resume and args.out.exists() else "w"
    try:
        with args.out.open(mode, encoding="utf-8") as handle:
            candidate_iter = iter(candidates)
            inflight = 0
            while kept < args.target:
                while inflight < args.workers * 4:
                    try:
                        fen = next(candidate_iter)
                    except StopIteration:
                        break
                    jobs.put(fen)
                    submitted += 1
                    inflight += 1
                if inflight == 0:
                    break
                try:
                    fen, sf = results.get(timeout=30)
                except Empty:
                    alive = sum(1 for process in workers if process.is_alive())
                    if alive == 0:
                        raise RuntimeError("all labeling workers exited")
                    continue
                if fen == "__done__":
                    finished_workers += 1
                    continue
                inflight -= 1
                if sf is None:
                    dropped += 1
                else:
                    record = {
                        "fen": fen,
                        "sf": sf,
                        "quiet": True,
                        "split": split_for_fen(fen),
                        "nodes": args.nodes,
                    }
                    handle.write(json.dumps(record) + "\n")
                    handle.flush()
                    kept += 1
                    if kept % args.progress_every == 0 or kept >= args.target:
                        elapsed = max(time.time() - started, 1e-6)
                        rate = (kept - len(done)) / elapsed
                        remain = max(args.target - kept, 0)
                        eta = remain / rate if rate > 0 else 0
                        print(
                            f"kept={kept} dropped={dropped} submitted={submitted} "
                            f"rate={rate:.2f}/s eta_s={eta:.0f}",
                            flush=True,
                        )
            for _ in workers:
                jobs.put(None)
            while finished_workers < len(workers):
                fen, _sf = results.get()
                if fen == "__done__":
                    finished_workers += 1
    finally:
        for process in workers:
            process.join(timeout=10)
            if process.is_alive():
                process.terminate()

    print(f"wrote {kept} positions to {args.out} (dropped {dropped})")
    return 0 if kept else 1


if __name__ == "__main__":
    raise SystemExit(main())
