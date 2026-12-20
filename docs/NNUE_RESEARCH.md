# NNUE Research Notes

## V6 status (2026-12-20)

- V6 adds the `NXNNUE02` `(768→256)×2→1` loader and incremental accumulator;
  `UseNNUE` remains `false` by default.
- Three V6 candidates were trained: 4184 labels (held-out MAE 60.98 cp), 500k
  UHO labels (MAE 53.24 cp), and a mixed 60k-label retrain (combined held-out
  MAE 143.67 cp; mixed-only held-out 178.11 cp).
- Both pure-NNUE candidates were rejected for default play: the 500k UHO net
  went 0-49-1 (1.0%) over 50 games and the mixed retrain went 0-6-4 (20.0%)
  over 10 games against HCE. The UHO net had no material signal (KQ vs K
  returned -6/-13 cp); the mixed net gained material signal but remained about
  43% slower in NPS and weaker in pure-NNUE play.
- V6 now supports **opt-in hybrid HCE+NNUE** through UCI `NNUEWeight` (0-100,
  default 100). With the mixed net, `NNUEWeight=25` scored 2-1-7 (55.0%) over
  10 games and `NNUEWeight=50` scored 4-2-4 (60.0%) over 10 games and 8-3-9
  (62.5%) over 20 games against HCE. The 20-game sample included 3 time
  forfeits (17 normal games: 6-2-9, 61.76%), so this is provisional.
- `UseNNUE` remains `false` by default; hybrid is enabled with
  `EvalFile` + `NNUEWeight` + `UseNNUE true`. See `docs/V6_EXPERIMENTS.md`
  Phases 2.3-2.4 for commands, hashes, and PGN audits.
- Next NNUE/hybrid attempt: clean 50-game confirmation, tune weight around
  40-60, then train a stronger net on broad material-rich data with deeper
  labels and consider residual hybrid training.

## V5 status

- V5 carries the V4 `nnue.hpp` evaluator and test suite unchanged in behavior.
- The model `ai/models/nexus_nnue.bin` is used when `UseNNUE` is enabled through
  UCI (`setoption name UseNNUE value true`); it is disabled by default.
- The `nexus_nnue` test target (CTest name `nnue`) verifies model loading and
  that NNUE evaluation matches the stored quantized test expectations.

## Why not default yet

- The handcrafted evaluation is the established, deterministic baseline for V5
  and is now substantially faster.
- The copied model has not been re-trained or strength-validated against V5's
  search changes in this session.
- NNUE inference cost may reduce NPS; the right trade-off should be decided by
  SPRT matches, not assumptions.

## Next experiments

1. Measure NPS and depth with `UseNNUE true` versus false on the benchmark
   positions.
2. Run interleaved matches between NNUE-on and handcrafted builds at fixed time
   and fixed nodes (CuteChess, opening book from `benchmarks/openings.json`).
3. Check whether incremental accumulator updates are worthwhile for a future V5
   NNUE build; current `nnue.hpp` behavior should be profiled first.
4. Only after validation consider changing the default or training a new model;
   dataset provenance and training scripts must be recorded in `DATA_PIPELINE.md`.
