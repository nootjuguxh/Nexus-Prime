# Decision Log

| # | Decision | Rationale | Outcome |
| --- | --- | --- | --- |
| 1 | Work in a new `NEXUS-V5` directory | Avoid touching stable/V4 trees | Independent project |
| 2 | Copy V4 engine/tests selectively; reference large external tools in place | Reuse proven behavior without duplicating large assets | Smaller, reviewable diff |
| 3 | Add 64-byte mailbox to `Position` | O(1) piece lookup in eval, make/unmake, ordering and SEE | Adopted |
| 4 | Compute legal moves with a per-position `LegalContext` | Avoid make/unmake for every pseudo-legal move | Adopted; EP handled by simulation |
| 5 | Fixed triangular PV arrays instead of `std::vector` per node | Remove allocations from search hot path | Adopted |
| 6 | Enable `-march=native` by default with `NEXUS_NATIVE` toggle | POPCNT/BMI2/AVX2 give large gains on the reference CPU | Adopted; portable fallback retained |
| 7 | Runtime-initialize PEXT attack tables instead of constexpr | Constexpr generation exceeded GCC op limit and slowed builds | Adopted; one-time startup cost, ~2.3 MB |
| 8 | Preserve V4 evaluation semantics during optimization | Keeps tests and strength baseline stable while isolating speed gains | Verified equal on 25 FENs |
| 9 | Validate en-passant by occupancy simulation before check-mask tests | EP can capture a checker or expose a pin from a non-destination square | Adopted; regression tests added |
| 10 | Skip SEE during quiescence ordering experiment | Hypothesis: reduce ordering cost at qnodes | Reverted - measured slower and lower node efficiency |
| 11 | Keep NNUE optional and disabled by default | Handcrafted eval is the dependable V5 baseline; NNUE asset needs further validation | `UseNNUE` stays opt-in |
| 12 | Do not claim Elo improvement from NPS/depth alone | No interleaved match was run in this session | Documented as speed-only results |
| 13 | Benchmark only against `UCI_LimitStrength` Stockfish levels | Full-strength WASM Stockfish at 0.2 s/move is an unwinnable ~3300+ opponent and produced a misleading 0-10 | Adopted; wrapper now rejects CLI arguments missing `UCI_LimitStrength=true` / `UCI_Elo` |
| 14 | Close V5 5.0.0 as an internal engineering baseline and authorize V6 Phase 0-1 | Engineering success criteria met; remaining strength gaps are measurement/hygiene tasks better executed as explicit V6 gates | Adopted in closure dossier `docs/VERSION_5_2600_ELO.md`; `VERSION` stays 5.0.0 pending product approval |
| 15 | Treat 2662.0 Elo (3000 anchor) as a provisional point estimate, not a certified 2600 rating | 4 games, 95% interval [2250.4, 3073.5], `UCI_Elo` control not a certified scale, 100% scores unbounded at 1320/2200 | Internal "roughly 2500-2660 calibrated band" phrasing only; no external Elo claim until Evidence Gate passes |
| 16 | Require fresh final-binary speed benchmark and >=100-game/SPRT V4 duel before external strength publication | Headline speed run predates Session 7 eval retune; 40-game V4 duel used pre-session-7 binary `d1ac8527...` and Wilson lower bound 49.5% < 50% rule | Open V6 Phase 0 gates H3/H4; baseline 40-game result retained as directional evidence only |
| 17 | Keep raw PGNs authoritative over manifest termination summaries until parser is fixed | Final ladder manifest marks all 20 games `unspecified`; PGN audit finds 19 checkmates + 1 repetition, 0 forfeits | Adopted; parser fix and regression tests are handoff action H2 |
