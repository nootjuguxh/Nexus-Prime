# Development Log

## Session 1 - Initialization

- Copied compatible V4 source, tests, selected benchmark scripts, NNUE model and
  build configuration into `NEXUS-V5/`.
- Set version `5.0.0`; created git repository and initial commit
  `6fedd2a Initialize NEXUS V5 from V4 engine source`.
- Wrote V5 `CMakeLists.txt` with strict warnings, C++20 and six targets.

## Session 2 - Core hot-path rewrite

- Rewrote `attacks.hpp`: ray, between and line tables; pawn attack helpers;
  ray-XOR slider attacks.
- Patched `position.hpp`: 64-byte mailbox, O(1) piece lookup, incremental
  `set_piece`/`remove_piece`, mailbox rebuild on FEN/setup, make/unmake using
  mailbox lookups.
- Patched `movegen.hpp`: `LegalContext` with checkers, check mask and pinned
  pieces; legal filtering without make/unmake; castling rules preserved.
- Replaced per-node PV vectors in `search.hpp` with fixed triangular PV arrays.
- Fixed `zobrist::piece_key` bounds guard for non-piece indices exposed by new
  inlining.
- Initial build passed 5/5 CTest.

## Session 3 - Measured speed work

- Added developer tools `--perft`, `--perft ... divide`, `--eval-bench`.
- Added `NEXUS_NATIVE` option (`-march=native`) enabling POPCNT/BMI2/AVX2.
- Rewrote evaluation internals for speed while preserving semantics:
  precomputed colour PSTs, passed-pawn span/bonus tables, king-shield masks,
  bitboard pawn features and single-pass mailbox PST accumulation.
- Corrected two evaluation rewrite bugs caught by comparing V4 and V5
  `--eval-batch` output:
  1. Isolated pawns were initially detected by same-rank horizontal shifts
     instead of adjacent-file masks.
  2. Black PSTs were effectively flipped twice in the precomputed table.
- After fixes, V4 and V5 breakdowns matched on all 25 sampled FENs.
- Added BMI2 PEXT sliding-attack tables (runtime initialized to avoid a large
  constexpr evaluation). First version wrongly masked whole edge files/ranks and
  failed perft; corrected masks now exclude only the far edge per travel
  direction. Random PEXT-vs-classical verification passed for all squares.
- Rejected an experiment that skipped SEE in quiescence ordering; it lowered
  both NPS and search efficiency in the follow-up run, so it was reverted.

## Session 4 - Correctness verification

- Standard perft exposed a missing en-passant check-evasion move in Position 3
  depth 5 (674,543 vs 674,624 nodes). Root cause: the legal filter required the
  en-passant landing square to lie on the check mask, even when en passant
  captures the checking pawn from another square.
- Fixed by routing en-passant candidates through the full occupancy simulation
  in `en_passant_is_legal` before the pin/check-mask tests.
- Position 3 depth 5 now returns 674,624. Added regression tests for Position 3
  depth 5 and the specific en-passant check-evasion FEN.
- Final state: 5/5 CTest passing, full perft suite matching published values,
  benchmark JSON and perft log recorded under `benchmarks/`.

## Session 5 - Evaluation and search hot-path pass

- Extracted shared evaluation tables into `engine/chess/eval_tables.hpp`
  (`kPieceValues`, PSTs, tapered king tables, signed PST/material tables and
  phase values).
- Added incremental `Position` evaluation state (`material_score`, `pst_score`,
  `non_pawn_material`) updated by `set_piece` / `remove_piece` and rebuilt by
  `recompute_bitboards`. `make_move` snapshots the state in `UndoInfo`;
  `unmake_move` restores it and uses raw board/mailbox updates.
- Added precomputed same-file, adjacent-file, file-by-square and king-zone
  tables, and removed duplicate shield popcounts in evaluation.
- Added `generate_tactical_moves` plus context overloads for legal and tactical
  move generation. `LegalContext` and `compute_checkers` are now public
  primitives; `filter_legal_moves` accepts a precomputed context.
- Search now computes checkers once per node, passes them into quiescence,
  caches static evaluation, uses a precomputed LMR table, and reuses SEE values
  computed during quiescence move ordering for SEE pruning.
- Added perft regression checks that incremental evaluation state matches a
  fresh recomputation after perft (including captures, promotions and castling).
- Fixed-node search results stayed identical (depth, score, PV, node count) in
  the session 5 A/B runs.
- Final state: 5/5 CTest passing; no commits made in this session.

## Session 6 - Calibrated opponent validation

- Root-caused the 0-10 result against the "Stockfish 3000" run: the V5 dashboard
  wrapper (`scripts/dashboard_duel_v5.py`) stripped `UCI_LimitStrength` and
  `UCI_Elo` from the Cute Chess command line, so Stockfish 19.0.2 WASM played
  at full strength (well above the calibrated Elo 3000 setting). Full-strength
  Stockfish is not a meaningful Elo benchmark.
- Rewrote the wrapper to keep the calibrated ladder (`UCI_LimitStrength=true`
  plus per-level `UCI_Elo`), added a guard that rejects CLI arguments missing
  either option, and added `NEXUS_RATING_LEVELS` / `NEXUS_RATING_GAMES`
  overrides for quick validation runs.
- Calibrated rating series (`73d903a065004cf2a8a392a590a3331a`, now current;
  0.2 s/move, 4 games per level): 4-0 vs 1320, 4-0 vs 1800, 3-1 vs 2200 and
  1-3 vs 2500. Estimates around 2200-2500 place V5 in the ~2350 band.
- Version duel V5 vs V4 (100 ms/move, 4-opening sequential suite):
  - 10 games: +4 =6 -0 (70%), candidate led.
  - 40 games: +15 =22 -3 (65%), candidate led; Wilson 95% score interval
    [49.5%, 77.9%], so the strict >50% lower-bound acceptance rule is not yet
    met and a larger match is still required.
- CTest remains 5/5 passing; no engine source changes were needed in this
  session.

## Session 7 - Evaluation calibration and V5 dashboard

- Added `scripts/eval_calibration.py` and `scripts/search_calibration.py` for
  Stockfish-scored static and 50 ms persistent-UCI search calibration; fixed
  the material-only baseline offset to +30 cp.
- Retuned handcrafted evaluation: PST weight 300 -> 230, pawn structure
  235 -> 80, plus a blocked-unsupported pawn penalty and pawn-threat terms.
  Rejected singular extensions and lower PST weight after calibration checks.
- Final calibration: static MAE 340.8, quiet 296.5, balanced 118.1, sign
  78.0%; 50 ms search MAE 225.1, quiet 223.1, balanced 61.1, sign 92.1%.
  CTest 7/7 passing.
- Dashboard wrapper now overrides all shared backend paths before importing
  the app, so overview, progress, activity, docs, and engine probes read the
  V5 workspace; `/api/overview` reports version 5.0.0.
- Default calibrated rating ladder now includes 3000 UCI_Elo, and the frontend
  no longer treats 3000 as a full-strength sentinel. Completed run
  `cf2df50b49174f3e9aeba6e77e527649`: 1320 4-0, 1800 3-1 (1990.8 Elo), 2200
  4-0, 2500 2-2 (2500.0), 3000 0-1-3 (2662.0 Elo, 95% interval
  [2250.4, 3073.5]). These are short calibrated samples, not an official rating.

## Session 8 - Closure, audit, and next-version handoff (2026-12-19)

- Wrote the executive closure and strength-evidence dossier
  `docs/VERSION_5_2600_ELO.md` (>20 pages; 21,502 whitespace-delimited words at
  verification, equivalent to roughly 43 pages at 500 words/page or 54 pages at
  400 words/page). Covers executive decision, evidence confidence, engineering
  baseline, architecture/performance, calibration, calibrated ladder, version
  duels, known issues, risk/decision matrix, next-version roadmap and appendices.
- Re-ran static calibration on final binary `31b8ce1a...`: unchanged deterministic
  results (static MAE 340.8, sign 78.0%). Re-ran 50 ms search calibration: MAE
  228.4, quiet 226.8, balanced 67.7, sign 92.4%. Session 7 recorded 225.1 /
  92.1%; the small shift is consistent with fixed-movetime scheduling variance.
  Report records both values and recommends fixed-node/fixed-depth mode in V6.
- Audited final ladder PGNs `stockfish-{1320,1800,2200,2500,3000}.pgn`:
  20/20 games complete; 19 checkmates and 1 threefold repetition (3000 game 1);
  zero time forfeits. Manifest `other_terminations` shows `unspecified` for all
  levels, so the termination classifier requires a fix before external reports.
- Found and documented two evidence gaps: the 40-game V5-vs-V4 duel used
  pre-Session-7 binary `d1ac8527...` (not final `31b8ce1a...`), and the headline
  speed benchmark predates the final evaluation retune. Both are explicit V6
  Phase 0 actions rather than hidden assumptions. Baseline metadata in the duel
  report reads version `0.2.0` despite V4 label/path; harness should verify UCI
  identity.
- Reviewed 3000-level game 1: NEXUS reached about +3.5 reported eval around move
  20-21, then drew by threefold repetition on move 31 while showing +2.85;
  recorded as a winning-conversion / repetition-handling weakness for V6.
- Reconciled current-facing docs (README, TESTING, RELEASE_REPORT,
  BENCHMARK_RESULTS, V5_ARCHITECTURE, KNOWN_ISSUES, ROADMAP, logs, changelog,
  decision log, tests/README) to 7/7 CTest and final ladder results; added report
  to V5 dashboard docs catalogue and progress records.
- Closure recommendation: conditional closure of V5 5.0.0 as internal
  engineering baseline; authoritative next steps and gates in report Sections 9-11.
  CTest still 7/7; no engine source or version change in this session.
