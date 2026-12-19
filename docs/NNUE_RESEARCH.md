# NNUE Research Notes

## Current status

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
