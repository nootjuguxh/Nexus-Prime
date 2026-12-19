# Known Issues

1. **Timing sensitivity** - NPS on the reference laptop varies noticeably with
   turbo/thermal state. Only compare numbers collected in the same interleaved
   run (`benchmarks/v5_baseline_comparison.json`,
   `benchmarks/v5_session5_ab.json`). The headline speed benchmark also predates
   the final Session 7 evaluation retune; rerun on binary `31b8ce1a...` before
   external publication.
2. **Strength validation is partial and sample-limited** - The final calibrated
   ladder run `cf2df50b49174f3e9aeba6e77e527649` (20 games, 4 per level)
   includes the 3000 `UCI_Elo` anchor: 0 wins, 1 draw, 3 losses, Elo point
   estimate 2662.0 [2250.4, 3073.5]. Levels 1320 and 2200 scored 100% (unbounded
   upper estimates). The 40-game V5-vs-V4 duel scored 15-22-3 (65%), Wilson 95%
   [49.5%, 77.9%], just below the 50% acceptance threshold, and used pre-Session-7
   binary `d1ac8527...`, not the final binary. These are provisional calibrated
   samples, not an official rating. Never benchmark against full-strength
   Stockfish: the 0-10 run had `UCI_LimitStrength` disabled and is not an Elo
   measurement. See `docs/VERSION_5_2600_ELO.md`.
3. **PGN termination manifest misclassification** - The final ladder manifest
   records `other_terminations: {"unspecified": 4}` per level, but direct PGN
   audit finds 19 checkmate finishes and 1 threefold-repetition draw across the
   20 rated games, with zero time forfeits. Raw PGNs are authoritative until the
   parser is fixed and tested.
4. **Residual evaluation calibration bias** - Static total evaluation has
   MAE 340.8 cp and bias -333.3 cp on 390 Stockfish-labelled positions; 50 ms
   search rerun MAE is 228.4 cp (225.1 recorded earlier) with bias -194.4 cp
   and 92.4% sign agreement. Calibration improved over baseline but uses the
   same 390 positions for tuning and reporting; no held-out set yet.
5. **Winning conversion / repetition weakness** - In the 3000-level game 1,
   NEXUS reached a reported +3.5 eval around move 20-21, then drew by threefold
   repetition on move 31 while its annotation still showed +2.85. Add targeted
   conversion and repetition-handling tests in V6.
6. **PEXT portability** - BMI2 tables are used only when the build enables BMI2
   (`NEXUS_NATIVE=ON` on x86 GCC/Clang). Other builds use the slower ray-XOR
   fallback; the MSVC build currently does not define the PEXT path.
7. **Startup table generation** - PEXT tables (~2.3 MB) are built once at
   startup; this adds a small fixed startup cost compared with ray-only builds.
8. **Single-threaded** - search uses one thread; SMP/Lazy SMP is future work.
9. **Evaluation still dominates** - material/PST/non-pawn-material is
   incremental, but dynamic piece features (mobility, pawn structure, king
   safety, threats) still run on every uncached evaluation; NNUE/incremental
   feature work remains future work.
10. **Staged negamax move generation** - quiescence uses the tactical-only
    generator and reuses its SEE scores, but negamax still generates the full
    legal list at every node before searching it.
11. **Eval cache** - direct-mapped 32K entries can collide; disabling it reduced
    NPS by about 18% in one probe.
12. **Singular extensions** - implemented but off by default; an enabled tested
    variant worsened search calibration (MAE 236.3) and was rejected.
13. **NNUE** - inherited V4 model/module; not benchmarked or strength-validated
    with V5 search. Default remains `UseNNUE false`.
14. **No book / tablebases / pondering / multi-PV** - not implemented; basic
    time management only.
15. **UCI `setoption` requires `value` keyword** - standard UCI behavior;
    scripts omitting `value` will not change options.
16. **Release evidence hygiene** - worktree is dirty with many untracked files;
    V5 final speed rerun, final-binary V4 duel, PGN parser fix, expanded ladder,
    held-out calibration and CI remain V6/handoff actions (see closure dossier
    Section 10.2).
