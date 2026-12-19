# Roadmap

> **V5 closure status (2026-12-19):** V5 5.0.0 is closed as an internal
> engineering baseline. The authoritative next-version roadmap, evidence gates
> and risk analysis are in `docs/VERSION_5_2600_ELO.md` (Section 10). Items below
> are retained as V5 history and V6 starting points.

## V5 completed engineering work (historical)

1. **Incremental evaluation state (done, Session 5)** - material/PST/non-pawn
   material contributions are maintained in `Position`; dynamic pawn-structure
   and feature increments remain future work.
2. **Tactical move generation in quiescence (done, Session 5)** - quiescence uses
   a tactical-only generator; staged negamax move generation remains open.
3. **Reuse `LegalContext` (done, Session 5)** - negamax computes checkers and
   legal context once and shares them with quiescence and legal generation.
4. **Ordering micro-optimizations (partial)** - stack-only score buffers and SEE
   reuse in quiescence done; cheaper SEE cutoffs and history/killer tuning remain
   open for V6.
5. **Evaluation calibration harness (done, Session 7)** - static and 50 ms
   search calibration scripts added; weights and structural terms tuned.
6. **Calibrated strength ladder and version duel (initial, Session 6-7)** -
   final 20-game ladder includes 3000 anchor (2662.0 [2250.4, 3073.5]); 40-game
   V5-vs-V4 duel 15-22-3, Wilson [49.5%, 77.9%], pre-Session-7 binary. Larger
   audited matches on the final binary remain V6 gates.

## Next-version priorities (from closure dossier Section 10)

1. **Phase 0 - Evidence hygiene:** freeze V5 archive/tag, fix PGN termination
   parser, rerun speed benchmark and V4 duel on final binary `31b8ce1a...`, add
   held-out and fixed-node calibration.
2. **Phase 1 - Strength validation platform:** expand calibrated ladder to 20+
   games per anchor, fresh >=100-game or SPRT final-binary duel, reusable
   schema-versioned match harness.
3. **Phase 2 - Evaluation quality:** investigate negative calibration bias,
   test NNUE on/off with NPS and interleaved matches, profile dynamic eval terms.
4. **Phase 3 - Search, time management and conversion:** winning conversion and
   repetition review, proper time manager, LMR/futility/aspiration tuning with
   match evidence.
5. **Phase 4 - Hardening and long-term features:** randomized movegen oracle
   tests, UCI conformance, portable build benchmark, reproducible packaging;
   then multi-threading (Lazy SMP), Syzygy, opening book, pondering, multi-PV as
   separately approved features.

## Longer-term (still deferred)

- Multi-threading (Lazy SMP) with proper TT locking and thread-safe search.
- Opening book and Syzygy tablebase probing.
- Expanded regression suite: randomized movegen cross-checks against an
  independent reference, UCI protocol conformance, long-run stability.
- Packaging: portable `NEXUS_NATIVE=OFF` release binary, checksummed artifacts
  and reproducible benchmark/calibration scripts.
