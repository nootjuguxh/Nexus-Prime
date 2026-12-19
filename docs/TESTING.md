# Testing

## Automated suite

```powershell
$env:Path = "C:\msys64\ucrt64\bin;C:\Program Files\CMake\bin;" + $env:Path
cmake --preset windows-gcc-release
cmake --build --preset windows-gcc-release
ctest --test-dir build --output-on-failure
```

Targets:

| CTest name | Executable | Coverage |
| --- | --- | --- |
| smoke | `nexus_smoke` | Basic startup/smoke path |
| representation | `nexus_representation` | Bitboards, FEN, Zobrist, make/unmake, mailbox consistency |
| movegen | `nexus_movegen` | Perft, castling, promotions, pins, en passant, tactical generation, regression cases |
| search | `nexus_search` | Evaluation expectations, search find-mate/tactics, history/PV behavior |
| eval | `nexus_eval` | Evaluation component expectations and Session 7 structural terms |
| nnue | `nexus_nnue` | Model loading and quantized evaluation expectations |
| uci | `nexus_uci` | UCI protocol option/command smoke checks |

Latest result: **7/7 passing** in Release (`ctest --output-on-failure -C Release --test-dir build`) on the reference machine.

## Perft suite

Run `--perft` directly or inspect `benchmarks/perft_results.txt`:

```powershell
.\build\nexus.exe --perft 5
.\build\nexus.exe --perft 4 "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1"
.\build\nexus.exe --perft 5 "8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1" divide
```

All six standard positions match published node counts (see
`docs/BENCHMARK_RESULTS.md`).

## Regression tests added in V5

- Position 3 depth 5 = 674,624 (catches en-passant check-evasion omissions).
- En-passant capture of a checking pawn where the landing square is not on the
  check ray (`b5c6` in FEN `8/8/3p4/1Pp3kr/1K3R2/8/4P1P1/8 w - c6 0 3`).

## Developer CLI checks

- `--eval-batch`: compare evaluation breakdowns against a reference binary.
- `--eval-bench N [fen]`: rough evaluation throughput.
- `--perft D FEN divide`: root move node split for debugging move generation.

## Manual UCI smoke test

```powershell
"uci`nposition startpos`ngo movetime 500`nquit`n" | .\build\nexus.exe --uci
```

Expect `uciok`, one or more `info depth ...` lines, and a legal `bestmove`.

## Strength validation harness

- `scripts/dashboard_duel_v5.py` runs the dashboard with V5 as candidate and the
  preserved V4 binary as baseline.
- Stockfish ratings always use `UCI_LimitStrength=true` with a calibrated
  `UCI_Elo`; the wrapper refuses CLI arguments that omit either option.
  Full-strength Stockfish is not a valid Elo opponent and produced the earlier
  misleading 0-10 result.
- V5 default ladder includes 1320, 1800, 2200, 2500 and 3000 `UCI_Elo`.
  Quick-validation overrides: `NEXUS_RATING_LEVELS=1320,1800,2200,2500` and
  `NEXUS_RATING_GAMES=4`. The V5 wrapper defaults to four games per level for
  short validation runs and validates `1320 <= elo <= 3190`; check the active
  wrapper/defaults before starting a longer series.
- Version duels accept `games` and `movetime_ms` through the dashboard API and
  write artifacts under `experiments/version_duel/`.
- V5 closure evidence and remaining measurement gaps are in
  `docs/VERSION_5_2600_ELO.md`; the final binary still needs a fresh speed rerun
  and a larger V4 duel before external strength claims.
