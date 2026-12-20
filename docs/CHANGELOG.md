# Changelog

## V6 development - 6.0.0-dev (2026-12-20)

### Added

- V6 `NXNNUE02` `(768→256)×2→1` loader and incremental accumulator in
  `engine/chess/nnue_v6.hpp`, with C++ `nnue` tests for refresh parity,
  apply/undo across capture, en passant, promotion, and castling, and a depth-3
  search.
- Mixed-source NNUE labeling: `scripts/label_nnue_positions.py --source mixed`
  with `--pgn-root` and `--pgn-stride`, yielding
  `datasets/processed/v6_nnue_labels_mixed.jsonl` (60k rows, 65.9% non-zero
  material balance).
- Parameterized `scripts/run_nnue_ab.ps1` (`-EvalFile`, `-Rounds`, `-Pgn`,
  `-NNUEWeight`; default 25 rounds / 50 games).
- Opt-in hybrid HCE+NNUE evaluation via UCI `NNUEWeight` (0..100, default 100):
  `(HCE*(100-w) + NNUE*w)/100` when `UseNNUE=true`; weight 0 is HCE and weight
  100 is pure NNUE. The `nnue` test covers invalid weights and hybrid searches.
- Dashboard docs entries `v6-experiments` and `v6-setup`; Training Centre now
  reports the V6 NNUE candidate A/B outcomes instead of the stale 4184-label
  first-net summary.

### Changed

- `ai/train_nnue.py` accepts repeated `--dataset` paths, `--lr`, and
  `--min-lr-ratio` (cosine annealing; `1.0` keeps constant LR).
- Pure V6 NNUE candidates are rejected for default play: the 500k UHO net lost
  0-49-1 and the 24-epoch mixed retrain lost 0-6-4 to HCE in measured A/B
  matches. `UseNNUE` stays `false`.
- Hybrid screening with the mixed net is promising but provisional:
  `NNUEWeight=25` scored 2-1-7 (55.0%) over 10 games; `NNUEWeight=50` scored
  4-2-4 (60.0%) over 10 games and 8-3-9 (62.5%) over 20 games (Elo +88.74
  +/- 95.36, LOS 97.51%), with 3 time forfeits in the 20-game sample (17 normal
  games: 6-2-9, 61.76%).

### Verification

- CTest 7/7 passing; standard perft 6/6 exact; depth-8 startpos probe confirms
  hybrid weight 0 reproduces HCE score/nodes/PV exactly.
- Full commands, SHA-256 hashes, PGN audits, and diagnostics are recorded in
  `docs/V6_EXPERIMENTS.md` Phases 2.3-2.4.

## V5 closure - 5.0.0 internal engineering baseline (2026-12-19)

### Added

- `docs/VERSION_5_2600_ELO.md` - executive closure and strength-evidence dossier
  (>20 pages; 21,502 words at verification), with evidence confidence framework,
  final calibrated ladder, PGN termination audit, duel history, risk/decision
  matrix, V6 roadmap and appendices.
- Dashboard docs entry `version-5-2600-elo` (docs catalogue now 17 documents).
- Closure task P3-05 in `progress/tasks.json`; closure status/activity entries.

### Changed

- Reconciled current-facing docs to the final baseline: 7/7 CTest, final ladder
  run `cf2df50b49174f3e9aeba6e77e527649`, 225-228 cp search calibration range,
  and explicit provisional-strength caveats. Historical Session 1-7 entries are
  retained as chronology.
- `VERSION` remains `5.0.0`; V5 is closed as an internal baseline and no
  certified Elo claim is made. V5 source/artifact archiving, final-binary speed
  rerun, final-binary V4 duel, expanded ladder and termination parser fix are V6
  Phase 0 handoff actions.

### Verification

- CTest 7/7 passing; static calibration MAE 340.8; final verification 50 ms
  search calibration MAE 228.4 (92.4% sign; Session 7 recorded 225.1 / 92.1%).
- Final ladder PGN audit: 20 games = 19 checkmates + 1 threefold repetition,
  0 time forfeits; manifest termination classification bug documented.
- Closure dossier word count 21,502 words (~43-54 page equivalent depending on
  page density convention); report length and API docs exposure verified.

## Unreleased - Session 7 evaluation calibration and V5 dashboard

### Changed

- Retuned evaluation weights (`kPstWeight=230`, `kPawnStructureWeight=80`) and
  added blocked-unsupported pawn and pawn-threat terms in `engine/chess/eval.hpp`.
- V5 dashboard wrapper now points overview, progress, activity, docs, datasets,
  and engine probes at the V5 workspace and serves the V5 document catalogue.
- Default calibrated Stockfish ladder now includes 3000 UCI_Elo; the ratings
  frontend treats every level as a normal UCI_Elo anchor.

### Validation

- Added `scripts/eval_calibration.py` and `scripts/search_calibration.py`;
  50 ms search MAE 225.1 (sign 92.1%), CTest 7/7.
- Completed run `cf2df50b49174f3e9aeba6e77e527649` (4 games per level):
  1320 4-0, 1800 3-1 (1990.8 Elo), 2200 4-0, 2500 2-2 (2500.0), and 3000
  0-1-3 (2662.0 Elo, 95% interval [2250.4, 3073.5]).

## Unreleased - Session 6 calibrated opponent validation

### Fixed

- `scripts/dashboard_duel_v5.py` no longer disables `UCI_LimitStrength` and
  forces full-strength Stockfish. It runs the calibrated `UCI_Elo` ladder,
  rejects CLI arguments missing `UCI_LimitStrength=true` / `UCI_Elo`, and
  supports `NEXUS_RATING_LEVELS` / `NEXUS_RATING_GAMES` overrides.

### Validation

- Calibrated limited-strength Stockfish series (0.2 s/move, 4 games per level):
  4-0 at 1320, 4-0 at 1800, 3-1 at 2200, 1-3 at 2500 (~2350 Elo band).
- Version duel vs V4: 40 games at 100 ms/move scored +15 =22 -3 (65%, Wilson
  95% [49.5%, 77.9%]); candidate led but the strict lower-bound acceptance rule
  needs a larger sample.

## Unreleased - Session 5 optimization pass

### Added

- `engine/chess/eval_tables.hpp` with shared evaluation tables and signed
  PST/material/phase lookup helpers.
- Incremental evaluation state in `Position` (`material_score`, `pst_score`,
  `non_pawn_material`) with rebuild support and perft regression checks.
- Public `LegalContext` / `generate_legal_moves(..., ctx)` /
  `generate_legal_tactical_moves(..., ctx)` APIs and `generate_tactical_moves`.
- Precomputed LMR table and session A/B artifact
  `benchmarks/v5_session5_ab.json`.

### Changed

- Negamax reuses precomputed checkers and `LegalContext` in quiescence and legal
  move filtering, caches static evaluation per node, and snapshots/restores
  incremental evaluation state in `UndoInfo` during make/unmake.
- Quiescence reuses SEE scores from move ordering instead of recomputing SEE
  during pruning.
- Evaluation uses precomputed file/adjacent/king-zone tables and computes king
  shield counts once per side.

### Performance

- Eval microbenchmark improved about 38% in the session's alternating A/B run
  (2.97M -> 4.12M eval/s); fixed-node search outputs stayed identical.
- Reported search speedup is noisy on the reference laptop; longer paired runs
  showed +10.7% / -6.6% / +10.5% NPS on startpos / kiwipete / midgame.

## 5.0.0 - V5 development baseline

### Added

- Independent NEXUS-V5 project structure and build configuration
  (`NexusEngineV5`, version 5.0.0, C++20, strict warnings, `NEXUS_NATIVE`).
- 64-byte mailbox in `Position` with `piece_at`, incremental `set_piece` /
  `remove_piece` updates and mailbox rebuild on setup/FEN.
- Precomputed ray/between/line tables and pawn attack helpers in `attacks.hpp`.
- BMI2 PEXT sliding-attack tables with classical ray-XOR fallback.
- Legal move-generation context (checkers, double-check flag, evasion mask,
  pinned pieces) and simulated en-passant legality validation.
- Fixed triangular PV arrays in search (no per-node `std::vector` PV).
- Developer CLI modes: `--perft`, `--perft ... divide`, `--eval-bench`,
  `--eval-batch`.
- Regression tests for Position 3 perft depth 5 and en-passant check evasion.
- Benchmark artifacts: `benchmarks/v5_baseline_comparison.json`,
  `benchmarks/perft_results.txt`, `benchmarks/benchmark_run.json`.
- Documentation set under `docs/` and root `README.md`.

### Changed

- Rewrote static evaluation hot paths using precomputed tables, bitboard pawn
  features and popcount-based material/phase accumulation while preserving V4
  score semantics.
- Optimized move ordering scratch storage and seek/repetition hot paths as part
  of the search cleanup.
- Enabled `-march=native` by default (toggle with `-DNEXUS_NATIVE=OFF`).

### Fixed

- Zobrist piece-index bounds guard for non-piece sentinel values exposed by
  inlining.
- PEXT attack-mask edge handling (far-edge exclusion per direction).
- Isolated-pawn detection after the evaluation rewrite.
- Black PST orientation after the evaluation rewrite.
- Missing en-passant check-evasion moves in legal move filtering.

### Performance

- Interleaved 1 s searches: average NPS 1,461,419 versus 498,296 for V4
  (2.93x) and 675,621 for V3 (2.16x); max depth 14/11/13 versus 12/9/11 (V4)
  on startpos/kiwipete/midgame.
- Standard perft suite passes at 58-80M NPS.

### Not included / deferred

- Strength (Elo) validation, multi-threading, book/tablebases and additional
  NNUE training remain on the roadmap.
