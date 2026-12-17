"""Compare search switches on a fixed, bounded position suite."""

from __future__ import annotations

import argparse
import json
import subprocess
import time
from datetime import datetime
from pathlib import Path
from typing import Any

import chess

ROOT = Path(__file__).resolve().parents[1]
ENGINE = ROOT / "build" / "nexus.exe"
OUTPUT = ROOT / "benchmarks" / "benchmark_run.json"
POSITIONS = (
    ("startpos", "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"),
    ("mate-in-one", "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4"),
    ("hanging-queen", "4k3/8/8/q7/8/8/8/R3K3 w - - 0 1"),
)
PROFILES = {
    "baseline": {"UsePVS": False, "UseNullMove": False, "UseLMR": False, "UseEvalCache": False},
    "pvs": {"UsePVS": True, "UseNullMove": False, "UseLMR": False, "UseEvalCache": False},
    "null_move": {"UsePVS": False, "UseNullMove": True, "UseLMR": False, "UseEvalCache": False},
    "lmr": {"UsePVS": False, "UseNullMove": False, "UseLMR": True, "UseEvalCache": False},
    "eval_cache": {"UsePVS": False, "UseNullMove": False, "UseLMR": False, "UseEvalCache": True},
    "combined": {"UsePVS": True, "UseNullMove": True, "UseLMR": True, "UseEvalCache": True},
    "singular_extensions_baseline": {
        "UsePVS": True,
        "UseNullMove": True,
        "UseLMR": True,
        "UseEvalCache": True,
        "UseSingularExtensions": False,
    },
    "singular_extensions": {
        "UsePVS": True,
        "UseNullMove": True,
        "UseLMR": True,
        "UseEvalCache": True,
        "UseSingularExtensions": True,
    },
    "mvv_lva_baseline": {
        "UsePVS": True,
        "UseNullMove": True,
        "UseLMR": True,
        "UseEvalCache": True,
        "UseMVVLVA": False,
    },
    "mvv_lva": {
        "UsePVS": True,
        "UseNullMove": True,
        "UseLMR": True,
        "UseEvalCache": True,
        "UseMVVLVA": True,
    },
    "tt_16k": {
        "UsePVS": True,
        "UseNullMove": True,
        "UseLMR": True,
        "UseEvalCache": True,
        "UseMVVLVA": True,
        "Hash": 16384,
    },
    "tt_256k": {
        "UsePVS": True,
        "UseNullMove": True,
        "UseLMR": True,
        "UseEvalCache": True,
        "UseMVVLVA": True,
        "Hash": 262144,
    },
}


def run_search(fen: str, max_nodes: int, switches: dict[str, bool | int]) -> dict[str, Any]:
    commands = ["uci"]
    commands.extend(
        f"setoption name {name} value "
        f"{'true' if enabled else 'false'}"
        if isinstance(enabled, bool)
        else f"setoption name {name} value {enabled}"
        for name, enabled in switches.items()
    )
    commands.extend([f"position fen {fen}", f"go depth 20 nodes {max_nodes}", "quit"])
    started = time.perf_counter()
    result = subprocess.run(
        [str(ENGINE), "--uci"],
        input="\n".join(commands) + "\n",
        capture_output=True,
        text=True,
        cwd=ROOT,
        timeout=30,
        check=False,
    )
    elapsed_ms = (time.perf_counter() - started) * 1000
    if result.returncode:
        raise RuntimeError(f"Engine exited with status {result.returncode}: {result.stderr.strip()}")

    info: dict[str, Any] = {}
    bestmove = None
    for line in result.stdout.splitlines():
        if line.startswith("info string singular_extensions "):
            info["singular_extensions"] = int(line.rsplit(" ", 1)[1])
        elif line.startswith("info "):
            fields = line.split()
            for key in ("depth", "nodes", "nps"):
                if key in fields:
                    info[key] = int(fields[fields.index(key) + 1])
            if "cp" in fields:
                info["score_cp"] = int(fields[fields.index("cp") + 1])
        elif line.startswith("bestmove "):
            bestmove = line.split()[1]
    if not bestmove or bestmove == "0000":
        raise RuntimeError(f"Engine returned no best move for FEN: {fen}")
    if chess.Move.from_uci(bestmove) not in chess.Board(fen).legal_moves:
        raise RuntimeError(f"Engine returned an illegal best move: {bestmove} for {fen}")
    return {"info": info, "bestmove": bestmove, "wall_ms": round(elapsed_ms, 3)}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--nodes", type=int, default=50000)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    if args.nodes < 1:
        parser.error("nodes must be positive")
    if not ENGINE.is_file():
        raise FileNotFoundError(f"Engine binary is missing: {ENGINE}")

    results = []
    run_started_at = datetime.now().astimezone().isoformat(timespec="seconds")
    for profile, switches in PROFILES.items():
        for position_name, fen in POSITIONS:
            results.append(
                {
                    "profile": profile,
                    "switches": switches,
                    "position": position_name,
                    "fen": fen,
                    **run_search(fen, args.nodes, switches),
                }
            )
    report = {
        "run_started_at": run_started_at,
        "engine": str(ENGINE.relative_to(ROOT)),
        "node_limit_per_search": args.nodes,
        "positions": [name for name, _ in POSITIONS],
        "profiles": list(PROFILES),
        "results": results,
        "rating_claim": None,
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
