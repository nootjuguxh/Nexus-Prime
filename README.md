# NEXUS V5

NEXUS V5 is the next engine generation after NEXUS 0.4.0. It keeps the proven V4
chess logic, interface and test suite while replacing the hot paths with faster
data structures and attack generation. It is an independent, self-contained
project: the 0.3.0 and 0.4.0 trees were used as read-only references and were not
modified.

## Highlights

- Mailbox-accelerated `Position` with O(1) piece lookup and incremental
  bitboard updates.
- PEXT/BMI2 sliding attacks with a portable ray-XOR fallback.
- Legal move generation that computes checkers, pins and check-evasion masks
  once per position, including correct en-passant check-evasion validation.
- Vector-free triangular principal variation storage in the search.
- Fast handcrafted evaluation (precomputed tables, popcount-based material/PST
  pass, single-pass piece features) plus Session 7 tuned weights and structural
  terms validated against Stockfish annotations. Early optimization preserved V4
  parity on 25 sampled FENs; the final evaluation is intentionally tuned.
- UCI engine plus `--perft`, `--perft ... divide`, `--eval-bench` and
  `--eval-batch` developer tools.

## Build and test (Windows / MSYS2 GCC)

```powershell
$env:Path = "C:\msys64\ucrt64\bin;C:\Program Files\CMake\bin;" + $env:Path
cmake --preset windows-gcc-release
cmake --build --preset windows-gcc-release
ctest --test-dir build --output-on-failure
```

`NEXUS_NATIVE` defaults to `ON` and adds `-march=native` (POPCNT, BMI2, AVX2 on
the reference i5-8265U). Configure with `-DNEXUS_NATIVE=OFF` for a portable
build; without BMI2 the engine falls back to the classical ray-XOR attacks.

## Run

```powershell
.\build\nexus.exe --uci
.\build\nexus.exe --perft 5
.\build\nexus.exe --perft 4 "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1"
.\build\nexus.exe --eval-batch < positions.fen
```

## Measured status

On the development machine (Intel Core i5-8265U, 8 GB RAM, Windows, GCC 14.2):

| Engine | startpos NPS | kiwipete NPS | midgame NPS | Max depth (1 s) |
| --- | ---: | ---: | ---: | --- |
| NEXUS-0.2.0-V3 | 726,693 | 679,925 | 812,621 | 9 / 6 / 10 |
| NEXUS-0.3.0-V3 | 732,742 | 647,920 | 646,200 | 12 / 8 / 11 |
| NEXUS-0.4.0 | 561,372 | 415,106 | 518,410 | 12 / 9 / 11 |
| **NEXUS V5** | **1,570,816** | **1,441,792** | **1,371,648** | **14 / 11 / 13** |

Two 1-second runs per position, alternating engines. These are speed
measurements, not Elo measurements. The headline benchmark predates the final
Session 7 evaluation retune; a final-binary rerun is a V6 handoff action. Full
data and caveats are in `benchmarks/v5_baseline_comparison.json`,
`benchmarks/benchmark_run.json` and `docs/BENCHMARK_RESULTS.md`.

V5 is closed as an internal engineering baseline (version 5.0.0). Strength
evidence is provisional: the calibrated 3000-level sample produced a 2662.0 Elo
point estimate with a 95% interval of 2250.4-3073.5 over four games, and the
40-game V5-vs-V4 duel's Wilson lower bound was 49.5%. See
`docs/VERSION_5_2600_ELO.md` for the executive closure dossier and next-version
gates.

## Layout

- `engine/chess/` - board representation, attacks, move generation, evaluation,
  NNUE support, search and UCI front end.
- `engine/main.cpp` - UCI entry point and developer CLI modes.
- `tests/` - seven CTest targets: smoke, representation, movegen, search, eval,
  nnue and uci.
- `benchmarks/` - benchmark harnesses and recorded results.
- `ai/models/` - optional NNUE model used when `UseNNUE` is enabled.
- `docs/` - design, audit, logs, testing, closure dossier and roadmap documents.

See `docs/V5_ARCHITECTURE.md` for the technical design,
`docs/RELEASE_REPORT.md` for the release summary, and
`docs/VERSION_5_2600_ELO.md` for the closure and strength-evidence dossier.
