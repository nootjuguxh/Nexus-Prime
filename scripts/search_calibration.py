"""Measure how closely NEXUS search matches Stockfish annotations.

Runs one persistent UCI engine process, searches each labelled position in
eval_calibration's PGN-derived test set with a fixed movetime, and compares the
reported score against Stockfish's annotation. Analysis only: never plays games.
"""

from __future__ import annotations

import argparse
import re
import statistics
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import eval_calibration as ec

SCORE_RE = re.compile(r"score (cp|mate) (-?\d+)")


def parse_score(line: str) -> int | None:
    match = SCORE_RE.search(line)
    if not match:
        return None
    kind, value = match.group(1), int(match.group(2))
    if kind == "cp":
        return value
    if value > 0:
        return 30000 - value
    return -30000 - value


class UciEngine:
    def __init__(self, engine: Path):
        self.proc = subprocess.Popen(
            [str(engine), "--uci"],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            text=True,
            bufsize=1,
        )

    def send(self, command: str) -> None:
        assert self.proc.stdin is not None
        self.proc.stdin.write(command + "\n")
        self.proc.stdin.flush()

    def read_until(self, token: str):
        assert self.proc.stdout is not None
        lines = []
        while True:
            line = self.proc.stdout.readline()
            if not line:
                raise RuntimeError(f"engine exited before {token!r}")
            line = line.strip()
            lines.append(line)
            if line.split(" ", 1)[0] == token:
                return lines

    def start(self, options=()) -> None:
        self.send("uci")
        self.read_until("uciok")
        for option in options:
            name, _, value = option.partition("=")
            self.send(f"setoption name {name.strip()} value {value.strip()}")
        if options:
            self.send("isready")
            self.read_until("readyok")

    def search(self, fen: str, movetime: int, nodes: int = 0) -> int:
        self.send(f"position fen {fen}")
        if nodes > 0:
            self.send(f"go nodes {nodes}")
        else:
            self.send(f"go movetime {movetime}")
        score = 0
        while True:
            assert self.proc.stdout is not None
            line = self.proc.stdout.readline()
            if not line:
                raise RuntimeError("engine exited during search")
            line = line.strip()
            parsed = parse_score(line)
            if parsed is not None:
                score = parsed
            if line.startswith("bestmove"):
                return score

    def close(self) -> None:
        try:
            self.send("quit")
        finally:
            try:
                self.proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                self.proc.kill()


def metrics(labels, predictions):
    errors = [pred - item["sf"] for item, pred in zip(labels, predictions)]
    abs_errors = [abs(e) for e in errors]
    n = len(errors)
    return {
        "n": n,
        "mae": statistics.fmean(abs_errors),
        "median_ae": statistics.median(abs_errors),
        "rmse": (statistics.fmean(e * e for e in errors)) ** 0.5,
        "bias": statistics.fmean(errors),
        "within_100": sum(e <= 100 for e in abs_errors) / n,
        "within_200": sum(e <= 200 for e in abs_errors) / n,
        "clear_n": sum(abs(item["sf"]) >= 100 for item in labels),
        "clear_mae": (statistics.fmean(
            abs(item["sf"] - pred) for item, pred in zip(labels, predictions)
            if abs(item["sf"]) >= 100)
            if any(abs(item["sf"]) >= 100 for item in labels) else 0.0),
        "clear_sign": (sum((item["sf"] > 0) == (pred > 0)
                           for item, pred in zip(labels, predictions)
                           if abs(item["sf"]) >= 100) /
                       max(1, sum(abs(item["sf"]) >= 100 for item in labels))),
    }


def print_metrics(title, stats):
    print(f"{title}: n={stats['n']} MAE={stats['mae']:.1f} "
          f"median={stats['median_ae']:.1f} RMSE={stats['rmse']:.1f} "
          f"bias={stats['bias']:+.1f} <=100={stats['within_100']:.1%} "
          f"<=200={stats['within_200']:.1%} clear_MAE={stats['clear_mae']:.1f} "
          f"sign={stats['clear_sign']:.1%}")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--pgn", type=Path, default=ec.DEFAULT_PGN)
    parser.add_argument("--engine", type=Path, default=ec.DEFAULT_ENGINE)
    parser.add_argument("--movetime", type=int, default=50)
    parser.add_argument("--nodes", type=int, default=0,
                        help="fixed-node deterministic search; overrides --movetime")
    parser.add_argument("--dataset", type=Path, default=None,
                        help="JSONL dataset with fen/sf/split/quiet fields")
    parser.add_argument("--split", choices=("all", "train", "heldout"), default="all")
    parser.add_argument("--limit", type=int, default=0,
                        help="evenly spaced subset size for quick checks")
    parser.add_argument("--option", action="append", default=[],
                        help="UCI option as NAME=VALUE (repeatable)")
    args = parser.parse_args()

    if args.dataset is not None:
        labels = load_jsonl_dataset(args.dataset, args.split)
    else:
        labels = ec.collect_positions(args.pgn)
    if args.limit and args.limit < len(labels):
        step = len(labels) / args.limit
        labels = [labels[int(i * step)] for i in range(args.limit)]
    if not labels:
        print("no labelled positions found", file=sys.stderr)
        return 1

    engine = UciEngine(args.engine)
    try:
        engine.start(args.option)
        predictions = [
            engine.search(item["fen"], args.movetime, args.nodes) for item in labels
        ]
    finally:
        engine.close()

    mode = f"{args.nodes} nodes" if args.nodes > 0 else f"{args.movetime} ms"
    subsets = [("all", list(range(len(labels))))]
    subsets.append(("quiet", [i for i, item in enumerate(labels) if item["quiet"]]))
    subsets.append(("balanced |SF|<=100",
                    [i for i, item in enumerate(labels) if abs(item["sf"]) <= 100]))
    for title, indices in subsets:
        if indices:
            print_metrics(f"{title} ({mode})",
                          metrics([labels[i] for i in indices],
                                  [predictions[i] for i in indices]))
    return 0


def load_jsonl_dataset(path: Path, split: str):
    import json
    labels = []
    with path.open(encoding="utf-8") as handle:
        for line in handle:
            if not line.strip():
                continue
            item = json.loads(line)
            if split != "all" and item.get("split") != split:
                continue
            labels.append({
                "fen": item["fen"],
                "sf": int(item["sf"]),
                "quiet": bool(item.get("quiet", True)),
            })
    return labels


if __name__ == "__main__":
    raise SystemExit(main())
