"""Measure how closely NEXUS static evaluation matches Stockfish annotations.

Extracts every annotated Stockfish move from a PGN, takes the position before
that move (Stockfish to move) and compares Stockfish's reported score with
NEXUS's static evaluation of the same FEN. This is an analysis-only benchmark:
it never plays games.
"""

from __future__ import annotations

import argparse
import math
import re
import statistics
import subprocess
import sys
from pathlib import Path

import chess
import chess.pgn

SCORE_RE = re.compile(r"^([+-]?M?\d+(?:\.\d+)?)/(\d+)\s+([0-9.]+)s")
REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_PGN = (REPO_ROOT / "experiments" / "max_stockfish_v5" / "runs" /
               "fullstrength-10g-20261219" / "full-strength-10g.pgn")
DEFAULT_ENGINE = REPO_ROOT / "build" / "nexus.exe"
COLUMNS = ["mat", "pst", "mob", "pawn", "ksafe", "katt", "bish", "rook",
           "coord", "threat", "space", "end", "tempo", "TOTAL"]


def collect_positions(pgn_path: Path):
    labels = []
    with pgn_path.open(encoding="utf-8") as handle:
        game_index = 0
        while True:
            game = chess.pgn.read_game(handle)
            if game is None:
                break
            game_index += 1
            white = game.headers.get("White", "")
            black = game.headers.get("Black", "")
            if white.startswith("Stockfish"):
                sf_color = chess.WHITE
            elif black.startswith("Stockfish"):
                sf_color = chess.BLACK
            else:
                continue
            board = game.board()
            for node in game.mainline():
                move = node.move
                san = board.san(move)
                match = SCORE_RE.search(node.comment or "")
                if (board.turn == sf_color and match and
                        not match.group(1).lstrip("+-").startswith("M")):
                    quiet = not board.is_capture(move)
                    board.push(move)
                    gives_check = board.is_check()
                    board.pop()
                    score_cp = int(round(float(match.group(1)) * 100))
                    labels.append({
                        "game": game_index,
                        "ply": board.ply(),
                        "fen": board.fen(),
                        "sf": score_cp,
                        "san": san,
                        "quiet": quiet and not gives_check,
                    })
                board.push(move)
    return labels


def run_engine(engine: Path, labels):
    fen_lines = "\n".join(item["fen"] for item in labels) + "\n"
    proc = subprocess.run([str(engine), "--eval-batch"], input=fen_lines,
                          capture_output=True, text=True, check=True)
    lines = [line for line in proc.stdout.splitlines() if line.strip()]
    if len(lines) != len(labels):
        raise RuntimeError(f"expected {len(labels)} eval rows, got {len(lines)}")
    breakdowns = []
    for line in lines:
        fields = [int(value) for value in line.split()]
        breakdowns.append(dict(zip(COLUMNS, fields)))
    return breakdowns


def metrics(labels, predictions):
    errors = [pred - item["sf"] for item, pred in zip(labels, predictions)]
    abs_errors = [abs(e) for e in errors]
    n = len(errors)
    if not n:
        return None
    mae = statistics.fmean(abs_errors)
    rmse = math.sqrt(statistics.fmean(e * e for e in errors))
    bias = statistics.fmean(errors)

    def pearson(xs, ys):
        mx, my = statistics.fmean(xs), statistics.fmean(ys)
        num = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
        den = math.sqrt(sum((x - mx) ** 2 for x in xs) * sum((y - my) ** 2 for y in ys))
        return num / den if den else 0.0

    sf_scores = [item["sf"] for item in labels]
    clear = [(item, pred) for item, pred in zip(labels, predictions) if abs(item["sf"]) >= 100]
    clear_sign = (sum((item["sf"] > 0) == (pred > 0) for item, pred in clear) / len(clear)
                  if clear else 0.0)
    return {
        "n": n,
        "mae": mae,
        "median_ae": statistics.median(abs_errors),
        "rmse": rmse,
        "bias": bias,
        "within_100": sum(e <= 100 for e in abs_errors) / n,
        "within_200": sum(e <= 200 for e in abs_errors) / n,
        "corr": pearson(sf_scores, predictions),
        "clear_n": len(clear),
        "clear_mae": (statistics.fmean(abs(item["sf"] - pred) for item, pred in clear)
                      if clear else 0.0),
        "clear_sign": clear_sign,
        "sign_errors": sum((item["sf"] > 0) != (pred > 0) for item, pred in
                           zip(labels, predictions) if abs(item["sf"]) >= 100),
    }


def print_metrics(title, stats):
    if stats is None:
        print(f"{title}: no positions")
        return
    print(f"{title}: n={stats['n']} MAE={stats['mae']:.1f} median={stats['median_ae']:.1f} "
          f"RMSE={stats['rmse']:.1f} bias={stats['bias']:+.1f} "
          f"<=100={stats['within_100']:.1%} <=200={stats['within_200']:.1%} "
          f"r={stats['corr']:.3f} |SF|>=100: MAE={stats['clear_mae']:.1f} "
          f"sign={stats['clear_sign']:.1%} sign_err={stats['sign_errors']}/{stats['clear_n']}")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--pgn", type=Path, default=DEFAULT_PGN)
    parser.add_argument("--engine", type=Path, default=DEFAULT_ENGINE)
    parser.add_argument("--worst", type=int, default=10)
    parser.add_argument("--quiet-only", action="store_true")
    args = parser.parse_args()
    labels = collect_positions(args.pgn)
    if not labels:
        print("no labelled positions found", file=sys.stderr)
        return 1
    breakdowns = run_engine(args.engine, labels)

    subsets = [("all", labels, breakdowns)]
    quiet_idx = [i for i, item in enumerate(labels) if item["quiet"]]
    subsets.append(("quiet", [labels[i] for i in quiet_idx],
                    [breakdowns[i] for i in quiet_idx]))
    balanced_idx = [i for i, item in enumerate(labels) if abs(item["sf"]) <= 100]
    subsets.append(("|SF|<=100", [labels[i] for i in balanced_idx],
                    [breakdowns[i] for i in balanced_idx]))
    if args.quiet_only:
        subsets = [subsets[1]]

    for title, sub_labels, sub_breakdowns in subsets:
        total = [b["TOTAL"] for b in sub_breakdowns]
        material = [b["mat"] + b["tempo"] + 30 for b in sub_breakdowns]
        print_metrics(title + " total", metrics(sub_labels, total))
        print_metrics(title + " material-only", metrics(sub_labels, material))
        print()

    labels_q = [labels[i] for i in quiet_idx]
    breakdowns_q = [breakdowns[i] for i in quiet_idx]
    total_q = [b["TOTAL"] for b in breakdowns_q]
    name = "quiet" if args.quiet_only else "all"
    base_labels = labels_q if args.quiet_only else labels
    base_total = total_q if args.quiet_only else [b["TOTAL"] for b in breakdowns]
    if args.worst:
        worst = sorted(zip(base_labels, base_total),
                       key=lambda pair: abs(pair[0]["sf"] - pair[1]), reverse=True)[:args.worst]
        print(f"worst errors ({name}):")
        for item, value in worst:
            print(f"  G{item['game']} ply {item['ply']} SF {item['san']} "
                  f"sf={item['sf']:+d} nexus={value:+d} err={value - item['sf']:+d}")
            print(f"    {item['fen']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
