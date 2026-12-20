"""Watch the V6 NNUE labeling job and print a terminal monitor token."""

from __future__ import annotations

import argparse
import time
from pathlib import Path


def file_state(path: Path) -> tuple[int, float]:
    if not path.exists():
        return 0, 0.0
    stat = path.stat()
    count = 0
    with path.open(encoding="utf-8") as handle:
        for line in handle:
            if line.strip():
                count += 1
    return count, stat.st_mtime


def labeler_running() -> bool:
    import subprocess

    result = subprocess.run(
        [
            "powershell",
            "-NoProfile",
            "-Command",
            "@(Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*label_nnue_positions.py*' }).Count",
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    try:
        return int(result.stdout.strip() or "0") > 0
    except ValueError:
        # A transient process-query failure is not proof that labeling stopped.
        return True


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--log", type=Path, required=True)
    parser.add_argument("--target", type=int, default=500_000)
    parser.add_argument("--stall-s", type=int, default=600)
    args = parser.parse_args()

    last_count, last_mtime = file_state(args.out)
    last_change = time.time()
    missing_checks = 0
    while True:
        time.sleep(30)
        count, mtime = file_state(args.out)
        if count != last_count or mtime != last_mtime:
            last_count = count
            last_mtime = mtime
            last_change = time.time()
            missing_checks = 0
        if count >= args.target:
            print(f"DONE: labeled {count}", flush=True)
            return 0
        log_text = args.log.read_text(encoding="utf-8", errors="replace") if args.log.exists() else ""
        if "Traceback" in log_text or "all labeling workers exited" in log_text:
            print("FAILED: labeling job crashed", flush=True)
            return 1
        if labeler_running():
            missing_checks = 0
        else:
            missing_checks += 1
            if missing_checks >= 3 and count < args.target:
                print(f"FAILED: labeling stopped at {count}", flush=True)
                return 1
        if time.time() - last_change >= args.stall_s:
            print(f"FAILED: labeling stalled at {count}", flush=True)
            return 1


if __name__ == "__main__":
    raise SystemExit(main())
