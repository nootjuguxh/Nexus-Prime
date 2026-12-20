"""Build a balanced Stockfish-labelled calibration set with a held-out split.

Positions come from the 8moves_v3 opening book plus short seeded legal
playouts. Full-strength Stockfish labels each FEN at a fixed node count.
Lopsided scores and mates are dropped. The JSONL output stays out of git.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import random
from pathlib import Path

import chess
import chess.engine
import chess.pgn

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_BOOK = REPO_ROOT / "benchmarks" / "openings" / "8moves_v3.pgn"
DEFAULT_ENGINE = REPO_ROOT / "stockfish" / "native" / "stockfish.exe"
DEFAULT_OUT = REPO_ROOT / "datasets" / "processed" / "v6_balanced_calibration.jsonl"


def split_for_fen(fen: str) -> str:
    digest = hashlib.sha256(fen.encode("utf-8")).hexdigest()
    return "heldout" if int(digest[:8], 16) % 5 == 0 else "train"


def book_positions(book: Path, limit: int) -> list[chess.Board]:
    boards: list[chess.Board] = []
    with book.open(encoding="utf-8") as handle:
        while len(boards) < limit:
            game = chess.pgn.read_game(handle)
            if game is None:
                break
            board = game.end().board()
            if board.is_game_over() or board.is_check():
                continue
            boards.append(board)
    return boards


def playout_fens(start: chess.Board, rng: random.Random, extra_plies: tuple[int, ...]) -> list[str]:
    fens = []
    for extra in extra_plies:
        board = start.copy(stack=False)
        ok = True
        for _ in range(extra):
            if board.is_game_over():
                ok = False
                break
            board.push(rng.choice(list(board.legal_moves)))
        if ok and not board.is_game_over() and not board.is_check():
            fens.append(board.fen())
    return fens


def label_fen(engine: chess.engine.SimpleEngine, fen: str, nodes: int) -> int | None:
    board = chess.Board(fen)
    info = engine.analyse(board, chess.engine.Limit(nodes=nodes))
    score = info["score"].pov(board.turn)
    if score.is_mate():
        return None
    return int(score.score())


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--book", type=Path, default=DEFAULT_BOOK)
    parser.add_argument("--engine", type=Path, default=DEFAULT_ENGINE)
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    parser.add_argument("--openings", type=int, default=400)
    parser.add_argument("--nodes", type=int, default=20000)
    parser.add_argument("--max-abs-sf", type=int, default=250)
    parser.add_argument("--seed", type=int, default=20261219)
    args = parser.parse_args()

    rng = random.Random(args.seed)
    openings = book_positions(args.book, args.openings)
    fens: list[str] = []
    seen: set[str] = set()
    for board in openings:
        for fen in playout_fens(board, rng, (0, 4, 8, 12)):
            if fen not in seen:
                seen.add(fen)
                fens.append(fen)

    args.out.parent.mkdir(parents=True, exist_ok=True)
    kept = 0
    dropped = 0
    with chess.engine.SimpleEngine.popen_uci(str(args.engine)) as engine:
        engine.configure({"Threads": 1, "Hash": 64})
        with args.out.open("w", encoding="utf-8") as handle:
            for fen in fens:
                sf = label_fen(engine, fen, args.nodes)
                if sf is None or abs(sf) > args.max_abs_sf:
                    dropped += 1
                    continue
                board = chess.Board(fen)
                record = {
                    "fen": fen,
                    "sf": sf,
                    "quiet": not board.is_check(),
                    "split": split_for_fen(fen),
                    "nodes": args.nodes,
                }
                handle.write(json.dumps(record) + "\n")
                kept += 1

    print(f"wrote {kept} positions to {args.out} (dropped {dropped})")
    return 0 if kept else 1


if __name__ == "__main__":
    raise SystemExit(main())
