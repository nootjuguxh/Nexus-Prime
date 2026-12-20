"""Fit a linear NEXUS-to-Stockfish eval map on the train split only.

Reports uncalibrated and calibrated MAE/bias on train and held-out positions.
Does not change the engine. Analysis only.
"""

from __future__ import annotations

import argparse
import json
import statistics
import subprocess
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DATASET = REPO_ROOT / "datasets" / "processed" / "v6_balanced_calibration.jsonl"
DEFAULT_ENGINE = REPO_ROOT / "build" / "nexus.exe"


def load_dataset(path: Path) -> list[dict]:
    rows = []
    with path.open(encoding="utf-8") as handle:
        for line in handle:
            if line.strip():
                rows.append(json.loads(line))
    return rows


def nexus_static(engine: Path, fens: list[str]) -> list[int]:
    proc = subprocess.run(
        [str(engine), "--eval-batch"],
        input="\n".join(fens) + "\n",
        capture_output=True,
        text=True,
        check=True,
    )
    scores = []
    for line in proc.stdout.splitlines():
        if line.strip():
            scores.append(int(line.split()[-1]))
    if len(scores) != len(fens):
        raise RuntimeError(f"expected {len(fens)} eval rows, got {len(scores)}")
    return scores


def fit_linear(xs: list[float], ys: list[float]) -> tuple[float, float]:
    n = len(xs)
    mean_x = statistics.fmean(xs)
    mean_y = statistics.fmean(ys)
    var_x = sum((x - mean_x) ** 2 for x in xs)
    if var_x == 0:
        return 1.0, mean_y - mean_x
    cov = sum((x - mean_x) * (y - mean_y) for x, y in zip(xs, ys))
    scale = cov / var_x
    offset = mean_y - scale * mean_x
    return scale, offset


def metrics(pred: list[float], labels: list[int]) -> dict[str, float]:
    errors = [p - y for p, y in zip(pred, labels)]
    abs_errors = [abs(e) for e in errors]
    return {
        "n": len(errors),
        "mae": statistics.fmean(abs_errors),
        "bias": statistics.fmean(errors),
        "rmse": statistics.fmean(e * e for e in errors) ** 0.5,
    }


def print_metrics(title: str, stats: dict[str, float]) -> None:
    print(
        f"{title}: n={int(stats['n'])} MAE={stats['mae']:.1f} "
        f"RMSE={stats['rmse']:.1f} bias={stats['bias']:+.1f}"
    )


def apply_map(values: list[int], scale: float, offset: float) -> list[float]:
    return [scale * value + offset for value in values]


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dataset", type=Path, default=DEFAULT_DATASET)
    parser.add_argument("--engine", type=Path, default=DEFAULT_ENGINE)
    args = parser.parse_args()

    rows = load_dataset(args.dataset)
    if not rows:
        raise SystemExit("empty dataset")
    static = nexus_static(args.engine, [row["fen"] for row in rows])
    for row, value in zip(rows, static):
        row["nexus"] = value

    train = [row for row in rows if row["split"] == "train"]
    heldout = [row for row in rows if row["split"] == "heldout"]
    if not train or not heldout:
        raise SystemExit("need both train and heldout rows")

    scale, offset = fit_linear(
        [row["nexus"] for row in train],
        [row["sf"] for row in train],
    )
    offset_only = statistics.fmean(row["sf"] - row["nexus"] for row in train)

    print(f"train_fit scale={scale:.4f} offset={offset:+.2f}")
    print(f"train_offset_only offset={offset_only:+.2f}")

    for name, subset in (("train", train), ("heldout", heldout)):
        labels = [row["sf"] for row in subset]
        raw = [row["nexus"] for row in subset]
        print_metrics(f"{name} raw", metrics(raw, labels))
        print_metrics(
            f"{name} linear",
            metrics(apply_map(raw, scale, offset), labels),
        )
        print_metrics(
            f"{name} offset-only",
            metrics(apply_map(raw, 1.0, offset_only), labels),
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
