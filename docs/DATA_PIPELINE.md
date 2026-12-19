# Data Pipeline

## Existing assets reused in place

- Optional NNUE model: `ai/models/nexus_nnue.bin` (copied from V4 assets for
  self-contained V5 loading).
- Quantized test positions: `ai/models/quantized_test_positions.tsv`.
- Reference datasets, Stockfish and teacher tools remain in the
  `NEXUS-0.4.0-dev` tree; they are intentionally not duplicated into V5.

## V5 pipeline status

No new training data was generated or downloaded in this session. The current
pipeline covers:

1. **Position generation/evaluation** - existing V4 datasets and scripts can
   still be run from the V4 tree.
2. **Model artifact** - `ai/models/nexus_nnue.bin` is loaded by `UseNNUE true`
   and checked by the `nnue` test target.
3. **Deterministic validation** - perft suite, unit tests and fixed-node
   benchmark harness (`benchmarks/run_benchmark.py`).

## Planned additions

- Export a FEN/feature/label schema version for future training runs.
- Add reproducible dataset manifests (hash, source, count, split).
- Add SPRT match scripts using the existing CuteChess tooling to validate
  strength changes, not just depth/NPS.
- Keep all generated artifacts out of git unless small and intentionally
  versioned; document provenance and checksums for large files.
