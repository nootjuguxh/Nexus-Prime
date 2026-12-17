"""Play a colour-balanced match between two NEXUS UCI binaries."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import queue
import statistics
import subprocess
import threading
import time
from datetime import datetime
from pathlib import Path
from typing import Any

import chess
import chess.pgn

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_BASELINE = ROOT / "releases" / "nexus-0.1.0-20261213-181139" / "nexus.exe"
OPENINGS_PATH = ROOT / "benchmarks" / "openings.json"


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as engine_file:
        for chunk in iter(lambda: engine_file.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def search(
    engine: Path,
    board: chess.Board,
    movetime_ms: int,
    hash_entries: int,
    timeout_seconds: float = 15.0,
) -> tuple[chess.Move, dict[str, int]]:
    commands = [
        "uci",
        f"setoption name Hash value {hash_entries}",
        "isready",
        f"position fen {board.fen()}",
        f"go movetime {movetime_ms}",
        "quit",
    ]
    started = time.perf_counter()
    try:
        result = subprocess.run(
            [str(engine), "--uci"],
            input="\n".join(commands) + "\n",
            capture_output=True,
            text=True,
            cwd=ROOT,
            timeout=timeout_seconds,
            check=False,
        )
    except subprocess.TimeoutExpired as exc:
        raise RuntimeError(
            f"{engine.name} exceeded {timeout_seconds:g}s on FEN {board.fen()}"
        ) from exc
    elapsed_ms = round((time.perf_counter() - started) * 1000, 2)
    if result.returncode:
        raise RuntimeError(f"{engine} exited with status {result.returncode}: {result.stderr.strip()}")

    best_move: chess.Move | None = None
    stats: dict[str, int] = {"elapsed_ms": int(elapsed_ms)}
    for line in result.stdout.splitlines():
        if line.startswith("info "):
            fields = line.split()
            for key in ("depth", "nodes", "nps"):
                if key in fields:
                    stats[key] = int(fields[fields.index(key) + 1])
        elif line.startswith("bestmove "):
            token = line.split()[1]
            if token != "0000":
                best_move = chess.Move.from_uci(token)
    if best_move is None or best_move not in board.legal_moves:
        raise RuntimeError(f"{engine} returned no legal move for {board.fen()}")
    return best_move, stats


class EngineSession:
    """A persistent UCI process so a game does not pay process startup per move."""

    def __init__(self, engine: Path, hash_entries: int) -> None:
        self.engine = engine
        self.hash_entries = hash_entries
        self.process: subprocess.Popen[str] | None = None
        self.lines: queue.Queue[str | None] = queue.Queue()
        self.reader: threading.Thread | None = None
        self.broken = False

    def start(self) -> None:
        self.process = subprocess.Popen(
            [str(self.engine), "--uci"],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            text=True,
            bufsize=1,
            cwd=ROOT,
        )
        self.lines = queue.Queue()
        self.reader = threading.Thread(target=self._read_lines, daemon=True)
        self.reader.start()
        self._send("uci")
        self._wait_for("uciok", 15.0)
        self._send(f"setoption name Hash value {self.hash_entries}")
        self._ready()
        self.broken = False

    def _send(self, text: str) -> None:
        if self.process is None or self.process.stdin is None:
            raise RuntimeError(f"{self.engine.name} process is gone")
        self.process.stdin.write(text + "\n")
        self.process.stdin.flush()

    def _read_lines(self) -> None:
        assert self.process is not None and self.process.stdout is not None
        try:
            for line in self.process.stdout:
                self.lines.put(line.rstrip("\r\n"))
        finally:
            self.lines.put(None)

    def _line_until(self, deadline: float) -> str:
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            self.kill()
            raise RuntimeError(f"{self.engine.name} timed out")
        try:
            line = self.lines.get(timeout=remaining)
        except queue.Empty as exc:
            self.kill()
            raise RuntimeError(f"{self.engine.name} timed out") from exc
        if line is None:
            self.broken = True
            raise RuntimeError(f"{self.engine.name} exited unexpectedly")
        return line

    def _wait_for(self, token: str, timeout: float) -> None:
        deadline = time.monotonic() + timeout
        while self._line_until(deadline) != token:
            pass

    def _ready(self) -> None:
        self._send("isready")
        self._wait_for("readyok", 15.0)

    def search(
        self, board: chess.Board, movetime_ms: int, timeout_seconds: float
    ) -> tuple[chess.Move, dict[str, int]]:
        self._send(f"position fen {board.fen()}")
        deadline = time.monotonic() + timeout_seconds
        started = time.perf_counter()
        self._send(f"go movetime {movetime_ms}")
        best_move: chess.Move | None = None
        stats: dict[str, int] = {}
        while True:
            line = self._line_until(deadline)
            if line.startswith("info "):
                fields = line.split()
                for key in ("depth", "nodes", "nps"):
                    if key in fields:
                        try:
                            stats[key] = int(fields[fields.index(key) + 1])
                        except (ValueError, IndexError):
                            pass
            elif line.startswith("bestmove "):
                token = line.split()[1]
                if token != "0000":
                    best_move = chess.Move.from_uci(token)
                break
        stats["elapsed_ms"] = int(round((time.perf_counter() - started) * 1000))
        if best_move is None or best_move not in board.legal_moves:
            raise RuntimeError(f"{self.engine.name} returned no legal move for {board.fen()}")
        return best_move, stats

    def kill(self) -> None:
        if self.process is not None:
            try:
                self.process.kill()
            except OSError:
                pass
            try:
                self.process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                pass
            self.process = None
        self.broken = True

    def close(self) -> None:
        if self.process is None:
            return
        try:
            self._send("quit")
            self.process.wait(timeout=5)
        except (OSError, subprocess.TimeoutExpired):
            self.kill()
        finally:
            self.process = None
            self.broken = True


def wilson_interval(score_rate: float, games: int) -> list[float]:
    z = 1.96
    denominator = 1 + z * z / games
    center = (score_rate + z * z / (2 * games)) / denominator
    margin = (
        z
        * (score_rate * (1 - score_rate) / games + z * z / (4 * games**2)) ** 0.5
        / denominator
    )
    return [max(0.0, center - margin), min(1.0, center + margin)]


def save_report(path: Path, report: dict[str, Any]) -> None:
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    os.replace(temporary, path)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--baseline", type=Path, default=DEFAULT_BASELINE)
    parser.add_argument("--candidate", type=Path, required=True)
    parser.add_argument("--output-dir", type=Path, required=True)
    parser.add_argument("--baseline-label", default="Baseline")
    parser.add_argument("--candidate-label", default="Candidate")
    parser.add_argument("--games", type=int, default=100)
    parser.add_argument("--movetime-ms", type=int, default=200)
    parser.add_argument("--hash-entries", type=int, default=65_536)
    parser.add_argument("--max-plies", type=int, default=240)
    parser.add_argument("--move-timeout-seconds", type=float, default=15.0)
    parser.add_argument(
        "--fresh-process-per-move",
        action="store_true",
        help="Spawn a new engine process for every move instead of one process per game.",
    )
    args = parser.parse_args()
    if args.games < 2 or args.games % 2:
        parser.error("games must be an even number of at least 2")
    if not 50 <= args.movetime_ms <= 10_000:
        parser.error("movetime-ms must be between 50 and 10000")
    if not 1_024 <= args.hash_entries <= 1_048_576:
        parser.error("hash-entries must be between 1024 and 1048576")
    if args.max_plies < 20:
        parser.error("max-plies must be at least 20")
    if args.move_timeout_seconds < 1:
        parser.error("move-timeout-seconds must be at least 1")
    baseline = args.baseline.resolve()
    candidate = args.candidate.resolve()
    if not baseline.is_file() or not candidate.is_file():
        raise FileNotFoundError("Both baseline and candidate engine binaries must exist.")
    if sha256(baseline) == sha256(candidate):
        raise ValueError("Baseline and candidate binaries are identical.")
    openings_data = json.loads(OPENINGS_PATH.read_text(encoding="utf-8"))
    openings = openings_data["openings"]
    if not openings:
        raise ValueError("The fixed opening suite is empty.")

    output_dir = args.output_dir.resolve()
    output_dir.mkdir(parents=True, exist_ok=False)
    pgn_path = output_dir / "games.pgn"
    report_path = output_dir / "report.json"
    tallies = {"candidate_wins": 0, "draws": 0, "baseline_wins": 0, "unfinished": 0}
    errors: list[dict[str, Any]] = []
    color_results = {
        "candidate_white": {"wins": 0, "draws": 0, "losses": 0},
        "candidate_black": {"wins": 0, "draws": 0, "losses": 0},
    }
    per_opening: dict[str, dict[str, int]] = {}
    games: list[dict[str, Any]] = []
    search_stats: dict[str, list[dict[str, int]]] = {"baseline": [], "candidate": []}
    started = time.monotonic()
    report: dict[str, Any] = {
        "schema": "nexus-engine-version-match-v1",
        "started_at": datetime.now().astimezone().isoformat(timespec="seconds"),
        "baseline": {
            "label": args.baseline_label,
            "path": str(baseline),
            "sha256": sha256(baseline),
        },
        "candidate": {
            "label": args.candidate_label,
            "path": str(candidate),
            "sha256": sha256(candidate),
        },
        "games_requested": args.games,
        "games_completed": 0,
        "movetime_ms": args.movetime_ms,
        "hash_entries": args.hash_entries,
        "max_plies": args.max_plies,
        "opening_suite": str(OPENINGS_PATH.relative_to(ROOT)),
        "openings": [opening["name"] for opening in openings],
        "results": tallies,
        "color_results": color_results,
        "per_opening": per_opening,
        "search_stats": search_stats,
        "score_rate": None,
        "score_rate_wilson_95_interval": None,
        "strength_improvement_demonstrated": False,
        "acceptance_rule": (
            "All requested games complete and the candidate score's "
            "95% Wilson lower bound above 50%"
        ),
        "games": games,
        "engine_errors": errors,
        "pgn": str(pgn_path),
    }
    save_report(report_path, report)

    with pgn_path.open("w", encoding="utf-8") as pgn_file:
        for index in range(args.games):
            game_number = index + 1
            opening = openings[(index // 2) % len(openings)]
            candidate_color = chess.WHITE if index % 2 == 0 else chess.BLACK
            board = chess.Board()
            game = chess.pgn.Game()
            node = game
            for token in opening["moves"]:
                move = chess.Move.from_uci(token)
                if move not in board.legal_moves:
                    raise ValueError(f"Opening {opening['name']} contains illegal move {token}.")
                node = node.add_variation(move)
                board.push(move)

            game.headers["Event"] = f"{args.candidate_label} vs {args.baseline_label}"
            game.headers["Site"] = "Local"
            game.headers["Round"] = f"{game_number}/{args.games}"
            game.headers["Opening"] = opening["name"]
            game.headers["TimeControl"] = f"{args.movetime_ms}ms/move"
            game.headers["White"] = args.candidate_label if candidate_color else args.baseline_label
            game.headers["Black"] = args.baseline_label if candidate_color else args.candidate_label

            engine_error: str | None = None
            sessions: dict[str, EngineSession] = {}
            if not args.fresh_process_per_move:
                sessions = {
                    "candidate": EngineSession(candidate, args.hash_entries),
                    "baseline": EngineSession(baseline, args.hash_entries),
                }
                for session in sessions.values():
                    session.start()
            try:
                for _ in range(board.ply(), args.max_plies):
                    if board.is_game_over(claim_draw=True):
                        break
                    engine_key = "candidate" if board.turn == candidate_color else "baseline"
                    engine_path = candidate if engine_key == "candidate" else baseline
                    if sessions:
                        move, stats = sessions[engine_key].search(
                            board, args.movetime_ms, args.move_timeout_seconds
                        )
                    else:
                        move, stats = search(
                            engine_path,
                            board,
                            args.movetime_ms,
                            args.hash_entries,
                            args.move_timeout_seconds,
                        )
                    search_stats[engine_key].append(stats)
                    node = node.add_variation(move)
                    board.push(move)
            except RuntimeError as exc:
                engine_error = str(exc)
                errors.append(
                    {
                        "game": game_number,
                        "ply": board.ply(),
                        "fen": board.fen(),
                        "error": engine_error,
                    }
                )
            finally:
                for session in sessions.values():
                    session.close()

            if engine_error is not None:
                result = "*"
                game.headers["Termination"] = f"engine error: {engine_error}"[:240]
                tallies["unfinished"] += 1
            elif board.is_game_over(claim_draw=True):
                result = board.result(claim_draw=True)
                outcome = board.outcome(claim_draw=True)
                game.headers["Termination"] = (
                    str(outcome.termination).lower().replace("_", " ")
                    if outcome is not None
                    else "unknown"
                )
                if result == "1/2-1/2":
                    tallies["draws"] += 1
                    color_result = "draws"
                else:
                    candidate_won = (result == "1-0") == candidate_color
                    if candidate_won:
                        tallies["candidate_wins"] += 1
                        color_result = "wins"
                    else:
                        tallies["baseline_wins"] += 1
                        color_result = "losses"
                color_key = "candidate_white" if candidate_color else "candidate_black"
                color_results[color_key][color_result] += 1
            else:
                result = "*"
                game.headers["Termination"] = "unfinished at ply limit"
                tallies["unfinished"] += 1
            game.headers["Result"] = result

            if opening["name"] not in per_opening:
                per_opening[opening["name"]] = {
                    "candidate_wins": 0,
                    "draws": 0,
                    "baseline_wins": 0,
                    "unfinished": 0,
                }
            opening_tally = per_opening[opening["name"]]
            if result == "1/2-1/2":
                opening_result = "draws"
            elif result == "*":
                opening_result = "unfinished"
            elif (result == "1-0") == candidate_color:
                opening_result = "candidate_wins"
            else:
                opening_result = "baseline_wins"
            opening_tally[opening_result] += 1

            print(game, file=pgn_file)
            pgn_file.flush()
            os.fsync(pgn_file.fileno())
            games.append({
                "number": game_number,
                "opening": opening["name"],
                "candidate_color": "white" if candidate_color else "black",
                "result": result,
                "plies": board.ply(),
                "termination": game.headers["Termination"],
            })
            completed = tallies["candidate_wins"] + tallies["draws"] + tallies["baseline_wins"]
            score_rate = (
                (tallies["candidate_wins"] + 0.5 * tallies["draws"]) / completed
                if completed else None
            )
            report["games_completed"] = completed
            report["results"] = dict(tallies)
            report["color_results"] = color_results
            report["per_opening"] = per_opening
            report["search_stats"] = {
                key: {
                    "searches": len(values),
                    "mean_depth": round(statistics.mean(item["depth"] for item in values), 2)
                    if values else None,
                    "median_depth": statistics.median(item["depth"] for item in values)
                    if values else None,
                    "mean_nodes": round(statistics.mean(item["nodes"] for item in values), 1)
                    if values else None,
                    "mean_nps": round(statistics.mean(item["nps"] for item in values), 1)
                    if values else None,
                    "mean_elapsed_ms": round(
                        statistics.mean(item["elapsed_ms"] for item in values), 2
                    ) if values else None,
                }
                for key, values in search_stats.items()
            }
            report["score_rate"] = score_rate
            report["score_rate_wilson_95_interval"] = (
                wilson_interval(score_rate, completed) if completed else None
            )
            report["strength_improvement_demonstrated"] = (
                completed == args.games
                and score_rate is not None
                and wilson_interval(score_rate, completed)[0] > 0.5
                and tallies["unfinished"] == 0
            )
            report["games"] = games
            report["elapsed_seconds"] = round(time.monotonic() - started, 2)
            save_report(report_path, report)
            print(
                f"Game {game_number}/{args.games}: {result}, "
                f"candidate {'White' if candidate_color else 'Black'}; "
                f"{completed} completed, score {score_rate:.1%}" if score_rate is not None
                else f"Game {game_number}/{args.games}: unfinished"
            )

    report["finished_at"] = datetime.now().astimezone().isoformat(timespec="seconds")
    report["elapsed_seconds"] = round(time.monotonic() - started, 2)
    save_report(report_path, report)
    print(json.dumps({key: value for key, value in report.items() if key != "games"}, indent=2))


if __name__ == "__main__":
    main()
