# Release Report - NEXUS V5 (5.0.0)

> **Closure status (2026-12-19):** V5 is closed as an internal engineering
> baseline. The authoritative closure decision, strength interpretation, known
> evidence gaps and next-version gates are in `docs/VERSION_5_2600_ELO.md`.
> No certified Elo claim is made.

## Summary

NEXUS V5 is a correctness-verified, speed-optimized continuation of NEXUS 0.4.0
in an independent directory. The main changes are mailbox-backed position
lookup, PEXT/ray sliding attacks, legal move generation with a single legality
context and simulated en-passant checks, fixed triangular PV storage, and a
faster handcrafted evaluation that was subsequently tuned against Stockfish
annotations in Session 7.

## Verification

- `ctest --output-on-failure -C Release --test-dir build`: **7/7 passing**
  (smoke, representation, movegen, search, nnue, eval, uci).
- Standard perft suite: all six positions match published node counts,
  including Position 3 depth 5 (674,624) after the en-passant fix.
- Evaluation parity: pre-Session-7 V5 and V4 `--eval-batch` breakdowns matched
  on 25 sampled FENs. The final Session 7 evaluation intentionally diverges with
  tuned weights, a blocked-unsupported pawn penalty and pawn-threat terms.
- PEXT attack tables validated against classical ray attacks across all squares
  and random occupancies during development.
- Search benchmark harness and engine UCI smoke commands produce legal best
  moves.
- Session 7 calibration: static MAE 340.8 cp; search MAE 225.1 recorded /
  228.4 rerun at 50 ms with 92.1% / 92.4% sign agreement.

## Performance (interleaved, `go movetime 1000`, 2 runs/cell)

| Engine | Avg NPS | startpos / kiwipete / midgame depth |
| --- | ---: | --- |
| NEXUS-0.4.0 | 498,296 | 12 / 9 / 11 |
| NEXUS-0.3.0-V3 | 675,621 | 12 / 8 / 11 |
| NEXUS V5 | **1,461,419** | **14 / 11 / 13** |

Speedup: ~2.93x average vs V4, ~2.16x vs V3 (0.3.0-V3 baseline). Perft throughput:
58-80M NPS on the standard suite. These are speed/depth measurements, not Elo
claims. The headline run predates the final Session 7 evaluation retune; a
final-binary interleaved rerun is a handoff action.

## Build artifacts

- `build/nexus.exe` - UCI engine and developer CLI (final SHA-256
  `31b8ce1a851337f0cde73d7ec53003cc9a432148cc0e5a730029bd46676fa198`).
- `build/nexus_smoke.exe`, `nexus_representation.exe`, `nexus_movegen.exe`,
  `nexus_search.exe`, `nexus_nnue.exe`, `nexus_eval.exe`, `nexus_uci.exe` - test
  binaries.
- `benchmarks/v5_baseline_comparison.json`, `benchmarks/perft_results.txt`,
  `benchmarks/benchmark_run.json` - recorded results.
- `experiments/elo_rating/runs/cf2df50b49174f3e9aeba6e77e527649/` - final
  20-game calibrated ladder; `experiments/version_duel/runs/cd914cc1bfd44208997d51c12d4b219c/`
  - 40-game V5-vs-V4 duel (pre-Session-7 binary).

## Reproduce

```powershell
$env:Path = "C:\msys64\ucrt64\bin;C:\Program Files\CMake\bin;" + $env:Path
cmake --preset windows-gcc-release
cmake --build --preset windows-gcc-release
ctest --test-dir build --output-on-failure
.\build\nexus.exe --perft 5
& "C:\Users\Administrator\Desktop\NEXUS\NEXUS-0.4.0-dev\.venv\Scripts\python.exe" benchmarks\run_benchmark.py --nodes 50000
```

## Known limitations

See `docs/KNOWN_ISSUES.md` and `docs/VERSION_5_2600_ELO.md`: timing variance,
sample-limited strength validation (20-game ladder including 3000; 40-game duel
pre-Session-7 binary with 49.5% Wilson lower bound), PGN termination manifest
misclassification, residual evaluation calibration bias, winning-conversion
weakness, single-threaded search, PEXT requiring BMI2 for full speed, NNUE path
not default-validated, and further evaluation/movegen optimizations on the
roadmap.

## Recommended next steps (V6 gates)

1. Freeze V5 source/artifacts and rerun interleaved speed benchmark on final
   binary `31b8ce1a...`.
2. Run a fresh V5-final-vs-V4 duel (100+ games or SPRT) and expand the calibrated
   ladder to at least 20 games per anchor; fix the PGN termination parser.
3. Add held-out calibration validation and fixed-node/fixed-depth calibration
   mode; investigate the negative evaluation bias.
4. Test `UseNNUE` with NPS and interleaved matches before considering a default
   change; then address conversion/time management and search tuning.
5. Archive and tag the V5 baseline; no public Elo claim until the evidence gates
   in `docs/VERSION_5_2600_ELO.md` pass.
