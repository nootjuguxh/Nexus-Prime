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

## V6 additions (2026-12-20)

- `scripts/label_nnue_positions.py` supports `--source mixed` with
  `--pgn-root` and `--pgn-stride` to collect deduplicated FENs from PGN game
  trees, in addition to `--source uho`. `--max-abs-sf` controls the label clip.
- `datasets/processed/v6_nnue_labels_mixed.jsonl` (gitignored; SHA-256
  `e10878ac8cd1e034910b5065f3b9819d8bb9d95d96b7c018c263fd816e3fe596`):
  60000 rows at Stockfish 1000 nodes, `|sf| <= 1500`, train 47852 / held-out
  12148. 65.9% of rows have non-zero material difference versus 21.3% in the
  500k UHO sample. Drops 3084 positions; log in
  `experiments/nnue_labels/label_mixed.log`.
- `datasets/processed/v6_nnue_labels_uho20k.jsonl` (SHA-256
  `d9af9404a93f6395bfddfd3b4489c03cc572076bce2ffbb8254060edbdf66c65`) is the
  20k UHO supplement used in the 24-epoch mixed training mix.
- `ai/train_nnue.py` accepts repeated `--dataset` paths, `--lr`, and
  `--min-lr-ratio` (cosine annealing; `1.0` keeps constant LR).
- `scripts/run_nnue_ab.ps1` accepts `-EvalFile`, `-Rounds`, `-Pgn`, and
  `-NNUEWeight`; the default is 25 rounds (50 games) with
  `EvalFile=ai/models/nexus_nnue_v6.bin` and pure NNUE (`NNUEWeight=100`).
- Candidate nets are rejected for default play; see `docs/V6_EXPERIMENTS.md`
  Phase 2.3 for full match evidence.
