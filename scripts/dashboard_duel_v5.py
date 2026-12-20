"""Run the NEXUS dashboard with V6 as candidate and the V5 release as baseline.

This imports the existing dashboard backend read-only and overrides only the
duel and rating runners' engine paths and data root. Stockfish rating matches
stay on the calibrated UCI_Elo ladder with UCI_LimitStrength enabled:
full-strength Stockfish is not a meaningful Elo benchmark for this engine.

Environment overrides:
  NEXUS_RATING_LEVELS  comma-separated Stockfish UCI_Elo levels
  NEXUS_RATING_GAMES   games per level (must be even)
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

V5_ROOT = Path(__file__).resolve().parents[1]
WORKSPACE = V5_ROOT.parent
DEV_BACKEND = WORKSPACE / "NEXUS-0.4.0-dev" / "dashboard" / "backend"

sys.path.insert(0, str(DEV_BACKEND))

import app.duel_service as duel  # noqa: E402

duel.ROOT = V5_ROOT
duel.CANDIDATE_PATH = V5_ROOT / "build" / "nexus.exe"
duel.BASELINE_PATH = V5_ROOT / "build" / "opponents" / "nexus-v5.0.0.exe"
duel.CANDIDATE_LABEL = "NEXUS 6.0.0-dev"
duel.BASELINE_LABEL = "NEXUS 5.0.0"

import app.rating_service as rating  # noqa: E402

rating.ROOT = V5_ROOT
rating.VERSION_FILE = V5_ROOT / "VERSION"
rating._candidate_executable = lambda: V5_ROOT / "build" / "nexus.exe"

_levels = os.environ.get("NEXUS_RATING_LEVELS", "").strip()
if _levels:
    parsed_levels = tuple(int(part) for part in _levels.split(",") if part.strip())
    if not parsed_levels:
        raise ValueError("NEXUS_RATING_LEVELS must contain at least one Elo level.")
    rating.RATING_LEVELS = parsed_levels
else:
    rating.RATING_LEVELS = (1320, 1800, 2200, 2500, 3000)

for _elo in rating.RATING_LEVELS:
    if not 1320 <= _elo <= 3190:
        raise ValueError("NEXUS_RATING_LEVELS must be between 1320 and 3190 for Stockfish.js.")

_games = os.environ.get("NEXUS_RATING_GAMES", "").strip()
if _games:
    games = int(_games)
    if games < 2 or games % 2:
        raise ValueError("NEXUS_RATING_GAMES must be an even number of at least 2.")
    rating.GAMES_PER_LEVEL = games


def _calibrated_cli_arguments(**kwargs):
    arguments = _orig_cli_arguments(**kwargs)
    if "option.UCI_LimitStrength=true" not in arguments:
        raise RuntimeError(
            "Stockfish rating matches must keep UCI_LimitStrength enabled; "
            "full-strength Stockfish is not a calibrated Elo opponent."
        )
    if not any(argument.startswith("option.UCI_Elo=") for argument in arguments):
        raise RuntimeError("Stockfish rating matches must pass a calibrated UCI_Elo.")
    return arguments


_orig_cli_arguments = rating._cli_arguments
rating._cli_arguments = _calibrated_cli_arguments

import app.paths as paths  # noqa: E402

PROGRESS_DIR = V5_ROOT / "progress"
paths.ROOT = V5_ROOT
paths.DOCS_DIR = V5_ROOT / "docs"
paths.PROGRESS_DIR = PROGRESS_DIR
paths.DATASETS_DIR = V5_ROOT / "datasets"
paths.FRONTEND_DIST = V5_ROOT / "dashboard" / "frontend" / "dist"
paths.VERSION_FILE = V5_ROOT / "VERSION"
paths.ENGINE_EXECUTABLE = V5_ROOT / "build" / "nexus.exe"
paths.TASKS_FILE = PROGRESS_DIR / "tasks.json"
paths.STATUS_FILE = PROGRESS_DIR / "status.json"
paths.ACTIVITY_FILE = PROGRESS_DIR / "activity.json"

from app.main import app  # noqa: E402
import app.main as main  # noqa: E402
import app.progress as progress  # noqa: E402

progress.ROOT = paths.ROOT
progress.VERSION_FILE = paths.VERSION_FILE
progress.TASKS_FILE = paths.TASKS_FILE
progress.STATUS_FILE = paths.STATUS_FILE
progress.ACTIVITY_FILE = paths.ACTIVITY_FILE
main.ROOT = paths.ROOT
main.DOCS_DIR = paths.DOCS_DIR
main.DATASETS_DIR = paths.DATASETS_DIR
main.FRONTEND_DIST = paths.FRONTEND_DIST
main.DOCS = [
    {"slug": "v6-experiments", "title": "V6 experiments", "group": "V6", "file": "V6_EXPERIMENTS.md"},
    {"slug": "v6-setup", "title": "V6 setup", "group": "V6", "file": "V6_SETUP.md"},
    {"slug": "v5-vision", "title": "V5 vision", "group": "V5", "file": "V5_VISION.md"},
    {"slug": "v5-architecture", "title": "V5 architecture", "group": "V5", "file": "V5_ARCHITECTURE.md"},
    {"slug": "v5-baseline-audit", "title": "V5 baseline audit", "group": "V5", "file": "V5_BASELINE_AUDIT.md"},
    {"slug": "version-5-2600-elo", "title": "V5 closure & 2600-Elo evidence", "group": "Project", "file": "VERSION_5_2600_ELO.md"},
    {"slug": "development-log", "title": "Development log", "group": "Project", "file": "DEVELOPMENT_LOG.md"},
    {"slug": "roadmap", "title": "Roadmap", "group": "Project", "file": "ROADMAP.md"},
    {"slug": "changelog", "title": "Changelog", "group": "Project", "file": "CHANGELOG.md"},
    {"slug": "decision-log", "title": "Decision log", "group": "Project", "file": "DECISION_LOG.md"},
    {"slug": "release-report", "title": "Release report", "group": "Project", "file": "RELEASE_REPORT.md"},
    {"slug": "benchmark-results", "title": "Benchmark results", "group": "Engine", "file": "BENCHMARK_RESULTS.md"},
    {"slug": "performance-log", "title": "Performance log", "group": "Engine", "file": "PERFORMANCE_LOG.md"},
    {"slug": "evaluation", "title": "Evaluation", "group": "Engine", "file": "EVALUATION.md"},
    {"slug": "search", "title": "Search algorithms", "group": "Engine", "file": "SEARCH_ALGORITHMS.md"},
    {"slug": "testing", "title": "Testing", "group": "Engine", "file": "TESTING.md"},
    {"slug": "known-issues", "title": "Known issues", "group": "Engine", "file": "KNOWN_ISSUES.md"},
    {"slug": "data-pipeline", "title": "Data pipeline", "group": "Research", "file": "DATA_PIPELINE.md"},
    {"slug": "nnue-research", "title": "NNUE research", "group": "Research", "file": "NNUE_RESEARCH.md"},
]


if __name__ == "__main__":
    import uvicorn

    port = int(os.environ.get("NEXUS_DASHBOARD_PORT", "8010"))
    uvicorn.run(app, host="127.0.0.1", port=port, log_level="info")
