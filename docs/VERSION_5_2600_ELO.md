# NEXUS V5 Closure and 2600-Elo Evidence Report

**Executive decision dossier for closing Version 5 and authorizing the next-version gate**

| Field | Value |
| --- | --- |
| Document ID | NEXUS-V5-EXEC-001 |
| Semantic file name | `VERSION_5_2600_ELO.md` |
| Product | NEXUS chess engine |
| Version under review | 5.0.0 |
| Review date | 2026-12-19 |
| Status | Final internal decision document |
| Audience | Executive sponsor, product leadership, engineering leadership, research lead |
| Prepared by | NEXUS engineering |
| Decision requested | Approve conditional closure of V5 and authorize V6 discovery with mandatory measurement gates |
| Current V5 binary SHA-256 | `31b8ce1a851337f0cde73d7ec53003cc9a432148cc0e5a730029bd46676fa198` |
| Git baseline | `6fedd2a` (`Initialize NEXUS V5 from V4 engine source`) plus uncommitted V5 development changes |
| Evidence cut-off | 2026-12-19T12:13:38+03:00 |

> **Important interpretation of the title.** The words "2600 Elo" in the requested file name refer to the central question of this dossier: whether V5's evidence supports a 2600-class strength claim. The strongest calibrated data point is a **2662.0 Elo point estimate with a 95% interval of 2250.4 to 3073.5**, derived from only four games against Stockfish set to `UCI_Elo=3000`. That is a **short calibrated sample, not a certified or official rating**. This report explains why the label is useful for internal planning and why it must not be used in external marketing without a larger, audited match.

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Mandate, Scope, and Non-Claims](#2-mandate-scope-and-non-claims)
3. [Evidence System and Confidence Framework](#3-evidence-system-and-confidence-framework)
4. [Engineering Baseline and Correctness](#4-engineering-baseline-and-correctness)
5. [Architecture and Performance](#5-architecture-and-performance)
6. [Evaluation Calibration](#6-evaluation-calibration)
7. [Strength Validation and the Elo Question](#7-strength-validation-and-the-elo-question)
8. [Known Issues, Technical Debt, and Measurement Gaps](#8-known-issues-technical-debt-and-measurement-gaps)
9. [Risk Register and Decision Matrix](#9-risk-register-and-decision-matrix)
10. [Recommendations and Next-Version Roadmap](#10-recommendations-and-next-version-roadmap)
11. [V5 Closure, Governance, and Handoff](#11-v5-closure-governance-and-handoff)
12. [Appendices](#12-appendices)

---

## 1. Executive Summary

### 1.1 Decision in one paragraph

**Approve closure of NEXUS V5 (5.0.0) as a correctness-verified, performance-improved internal engineering baseline, and authorize V6 discovery and implementation planning.** Do not publish an official "2600 Elo" claim or treat the current strength data as statistically complete. V5 has met its engineering success criteria: it builds cleanly, passes all automated tests and standard perft, is approximately 2.93x faster than V4 on the reference interleaved benchmark, has a working optional NNUE path, and includes calibrated evaluation and opponent-validation tooling. Its strength evidence is **directionally positive but sample-limited**: V5 leads V4 in the authoritative 40-game duel at 65% (15 wins, 22 draws, 3 losses), with a Wilson 95% score interval of 49.5% to 77.9%, just below the project's 50% lower-bound acceptance rule. Against a calibrated Stockfish ladder, the 3000-level set produced 0 wins, 1 draw, and 3 losses, yielding a 2662.0 Elo estimate with a very wide interval. Those results justify moving forward, not overclaiming.

### 1.2 Why this decision now

V5 was established as an independent project to avoid destabilizing the frozen V3/V4 trees, preserve proven V4 behavior, and improve the engine through measured hot-path work. The project has completed its main engineering arc:

- The independent `NEXUS-V5` tree exists and builds under GCC 14.2.0 with Ninja in Release mode.
- The engine reports version `5.0.0` and is exposed through UCI and developer CLI modes.
- The standard automated suite passes **7/7 CTest targets**.
- All six standard perft positions match published counts, including the edge-case en-passant correction.
- The interleaved 1-second benchmark records an average of **1,461,419 NPS** for V5 versus **498,296 NPS** for V4, about **2.93x**, and faster than V3 by about **2.16x**.
- Static evaluation calibration improved mean absolute error from a recorded baseline of **356.3 cp** to **340.8 cp** on 390 Stockfish-labelled positions.
- Search calibration at 50 ms per position recorded **225.1 cp** MAE and **92.1%** sign agreement in the session-7 log, and **228.4 cp** MAE with **92.4%** sign agreement in the final verification rerun.
- The calibrated rating ladder now includes the 3000 `UCI_Elo` level, renders all levels in the dashboard, and records a completed 20-game run.
- The dashboard serves V5 version, progress, documents, activity, and rating data from the V5 workspace.

The remaining gaps are predominantly **validated strength evidence and release hygiene**, not basic engine function. They are better addressed as the first work package of the next version than by extending V5 indefinitely.

### 1.3 Evidence at a glance

| Claim | Evidence | Confidence | Material caveat |
| --- | --- | --- | --- |
| V5 builds and starts correctly | Release build with GCC 14.2.0; binary reports `5.0.0` and UCI-ready; SHA-256 recorded | High | Build is local and uncommitted in git |
| Move generation is correct on tested cases | 7/7 CTest; 6/6 standard perft counts; en-passant regression: 674,624 nodes at Position 3 depth 5 | High | Test suite is not exhaustive; no independent randomized movegen cross-check yet |
| Search and evaluation are functional | Search mate/tactics tests, eval expectations, UCI tests, NNUE model-loading test | High | Test coverage is targeted, not a proof of universal correctness |
| V5 is substantially faster than V4 | Interleaved 1-second benchmark, two runs per cell: 1,461,419 vs 498,296 average NPS (2.93x); nodes-per-second raw data saved | Medium-high | Laptop thermal/turbo noise; benchmark predates the final evaluation retune |
| Static evaluation is better calibrated | 390 positions; MAE 340.8 vs 356.3 baseline; balanced MAE 118.1 | Medium | Labels are Stockfish annotations, not ground truth; substantial residual bias remains |
| Search calibration is reasonable | 225.1 recorded / 228.4 rerun MAE vs 235.0 baseline; sign agreement 92.1% / 92.4% | Medium | Time-based search causes run-to-run variation; sign rate did not improve versus prior baseline |
| V5 likely stronger than V4 | 40-game duel: 15 W, 22 D, 3 L, 65% score; Wilson 95% [49.5%, 77.9%] | Medium-low for formal proof; medium for direction | Lower bound 49.5% misses 50% acceptance rule; duel used pre-session-7 binary `d1ac8527b8f2` |
| V5 reaches roughly a 2660-Elo point estimate at the 3000 anchor | Four games at `UCI_Elo=3000`: 0 W, 1 D, 3 L, score 0.125; Elo 2662.0 [2250.4, 3073.5] | Low | Only four games; wide interval; `UCI_Elo` is a Stockfish control, not a certified rating scale |
| Full-strength Stockfish is unwinnable at this stage | 0-10 all checkmates in the full-strength run; retained only as history | High (as a negative control) | Not an Elo measurement; prior 0-10 run was caused by stripped `UCI_LimitStrength` options |
| Optional NNUE path works | `nnue` test target passes; model loads | High for functional test | No strength validation, no benchmark, disabled by default |
| Dashboard reports V5 correctly | `/api/overview` reports `5.0.0`; `/api/docs` listed 16 V5 docs before this report; production frontend built | High | This report adds the 17th document; dashboard restart/reload verification required after catalogue update |

### 1.4 Key findings

1. **Correctness and speed are V5's strongest results.** The engineering work is measurable and reproducible: the board/movegen/search refactor is backed by perft, tests, and interleaved speed data. The main correctness failure found during development—missing en-passant check-evasion moves at Position 3—was fixed and locked down with regressions.
2. **The 2600-Elo headline is a real data point but not a reliable rating.** The point estimate comes from four games at the highest calibrated anchor. A 95% interval spanning roughly 2250 to 3074 is too wide for product, marketing, or external comparison claims. The 1320 and 2200 levels scored 100%, producing unbounded upper estimates; the 1800 and 2200 results are non-monotonic, which is another small-sample warning sign.
3. **V5's edge over V4 is directionally credible but formally unproven.** The 40-game result of +15 =22 -3 is encouraging, especially with only three losses, but the Wilson lower bound is 49.5%. A larger match and an SPRT-style sequential design are needed before declaring a statistically demonstrated Elo gain.
4. **The duel and the final binary are not perfectly aligned.** The authoritative 40-game duel used V5 binary `d1ac8527b8f2...`, not the final binary `31b8ce1a8513...` produced after Session 7's evaluation retuning. The final binary does have fresh calibration and ladder evidence, but it has not itself been dueled against V4. This is a handoff requirement, not a reason to discard the duel; it means the next version must rerun the comparison on the final artifact.
5. **The data pipeline quality needs a small but important repair.** The manifest for the completed 20-game ladder labels every decisive game under `other_terminations: {"unspecified": ...}`, while a direct PGN audit finds 19 checkmate finishes and 1 threefold-repetition draw, with zero time forfeits. The raw PGNs are sound; the manifest's termination classifier is losing information. It must be fixed before formal reporting.
6. **The project is document-rich but contains stale claims.** Several earlier V5 documents still say 5/5 tests, list old Elo results, or describe evaluation as unchanged. This report records the authoritative reconciliation. Future releases should add a documentation consistency check that fails CI when core counts drift.
7. **The next version should focus on proven bottlenecks with measurement discipline.** Priority one is not adding more features. It is making the evidence publishable: larger calibrated ladder, SPRT duel against V4, audited PGNs, deterministic calibration, and a final-artifact benchmark. Only then should NNUE, search tuning, or multi-threading be promoted to headline goals.

### 1.5 Recommended decision and conditions

**Recommended resolution:** *Conditional closure of V5 and initiation of V6.*

The resolution has four conditions attached to the closure label:

| # | Condition | Owner | Exit criterion |
| --- | --- | --- | --- |
| C1 | Treat V5 5.0.0 as an internal engineering release | Engineering lead | Release notes state "internal baseline; no certified Elo claim" |
| C2 | Rerun the V5-vs-V4 match on the final binary | Test/benchmark owner | At least 100 games or SPRT stopping rule; `31b8ce1a...` recorded as candidate |
| C3 | Expand and audit the calibrated Stockfish ladder | Strength-validation owner | 20+ games per anchor, PGN termination parser fixed, bounded intervals published |
| C4 | Resolve documentation and artifact drift | Documentation owner | No stale test counts or old Elo numbers in current-facing docs; version-control or archive manifest completed |

If C2 is not approved as a V6 gate, the correct decision is **hold closure**, not approve an external strength claim. If the organization only needs a stable internal engine for integration testing, C1 alone is enough to close V5 immediately. The remainder of this report supplies the evidence for whatever combination of those paths leadership chooses.

### 1.6 What "closing V5" means operationally

Closing V5 means:

- No further feature work is planned under the `NEXUS-V5` tree.
- The `VERSION` file remains `5.0.0`; there is no implicit bump to 6.0.0 without explicit product approval.
- The frozen V3/V4 trees remain read-only.
- V5 artifacts, run manifests, PGNs, scripts, and documents remain available as the reference baseline for V6.
- Any post-closure fixes are limited to critical defects, evidence corrections, and release hygiene; feature experiments move to the next version.
- V6 planning consumes the open issues, measurement gaps, and roadmap in this report.

---

## 2. Mandate, Scope, and Non-Claims

### 2.1 Original mandate

V5's stated goal was to build a faster, stronger, and better-understood NEXUS engine in an independent `NEXUS-V5` tree. The project began from proven V4 behavior rather than a speculative rewrite, optimized measured bottlenecks, and documented every change. The governing constraints were explicit:

- Do not modify or overwrite `NEXUS-0.3.0-STABLE`, `NEXUS-0.4.0-dev`, `Nexus Engine`, or backup archives.
- Reuse V4 source, tests, scripts, NNUE assets, and tooling where correct; do not copy the whole old tree blindly.
- Keep V5 independently buildable and testable.
- Target the reference laptop: Intel Core i5-8265U, 8 GB RAM, CPU only.
- Make no unverified Elo claims and no unsupported speed claims.
- Ask before destructive actions, large downloads, or expensive experiments.

### 2.2 Success criteria: planned versus actual

| V5 success criterion | Planned evidence | Actual status | Assessment |
| --- | --- | --- | --- |
| Deterministic perft on standard suite including edge-case en passant | `movegen` tests and `perft_results.txt` | Six positions match; Position 3 depth 5 = 674,624 after fix; regression tests added | Met |
| All V4 unit tests carried forward and passing | CTest suite | 7/7 passing in final verification; suite expanded with eval and UCI tests | Met and exceeded |
| Higher search throughput and depth at fixed time than V4 | Interleaved benchmark | 2.93x average NPS; depth 14/11/13 vs 12/9/11 | Met on reference run |
| Documented performance log, decision log, known issues, roadmap | `docs/` set | 17 documents after this report; logs through Session 7 | Met, with reconciliation fixes needed |
| Optional NNUE preserved and tested without becoming a default dependency | `nnue` CTest target | Passes; `UseNNUE` defaults false | Met |
| Honest evidence and documented rejected experiments | Decision log, dev log, calibration scripts | Rejected experiments recorded; some stale earlier claims remain | Partially met; this report reconciles |
| Strength validation sufficient for an Elo claim | Controlled matches | Calibrated 20-game ladder plus 40-game V5-vs-V4 duel | Not met for a formal claim; met for directional internal evidence |

### 2.3 In scope

- V5 engine source, tests, build configuration, and CLI/UCI behavior.
- Speed benchmarks, perft validation, evaluation calibration, and strength-validation artifacts.
- Dashboard integration for V5 version, progress, activity, and documentation.
- Project governance: logs, decisions, known issues, roadmap, closure status.
- Handoff requirements and risk assessment for the next version.

### 2.4 Out of scope and explicit non-claims

The following are outside V5's completed scope or are explicitly not claimed:

- **No certified 2600 Elo rating.** The 2662.0 figure is a transformed score estimate against a short Stockfish `UCI_Elo=3000` sample.
- **No external FIDE/CCRL-style rating.** No official rating body or large round-robin has evaluated V5.
- **No proof of universal correctness.** Tests and perft are strong practical evidence, not formal verification.
- **No claim that NNUE improves strength.** The NNUE path is preserved and tested, but strength and speed A/B tests remain open.
- **No claim of multi-threaded behavior.** Search is single-threaded.
- **No claim of opening-book or endgame-tablebase capability.** Neither is implemented.
- **No claim of statistical improvement over V4 at the project's acceptance rule.** The 40-game Wilson lower bound is 49.5%, below the 50% threshold.
- **No claim that the final binary's speed equals the recorded benchmark to the percentage point.** The headline speed run predates the final Session 7 evaluation retune; the eval changes are modest, but a final-binary benchmark is a handoff task.
- **No guarantee of production hardening.** Error handling, packaging, portability builds, and long-run stability testing need further work.

### 2.5 Why the "2600-Elo" question matters

Executives naturally want a single strength number to decide whether V5 is ready to ship or promote. A single number is misleading here because it collapses three different questions:

1. **Is the engine calibrated in the right ballpark?** The ladder suggests V5 is roughly competitive with strong club-level calibrated opponents, with a point estimate near 2500-2660 depending on which anchor is weighted. That is useful for internal planning.
2. **Is the estimate precise enough to publish?** No. Four-game samples cannot support a narrow rating claim, and the ladder has ceiling effects at 100% scores.
3. **Is the engine proven stronger than its predecessor?** Directionally yes, formally not yet at the stated acceptance rule. The 40-game duel's lower bound is just below threshold, and it used a pre-final binary.

The decision recommendation separates these questions deliberately: proceed with the engineering program, label strength claims as provisional, and make the missing measurements the first deliverables of the next version.

### 2.6 Reading guide

- **Executives with limited time:** Sections 1, 3.3, 7.4, 9, and 10.4 contain the decision, the confidence framework, the Elo interpretation, the risk/decision matrix, and the recommended roadmap.
- **Engineering leaders:** Sections 4, 5, 6, 8, and 11; appendices B-G for artifacts.
- **Research and benchmarking staff:** Sections 6 and 7, plus appendices C-E and J for methodology and raw tables.
- **Documentation and governance reviewers:** Sections 2, 3, 8, 11, and appendices H-J.

---

## 3. Evidence System and Confidence Framework

### 3.1 Why an evidence framework is necessary

The V5 record accumulated across seven working sessions. It includes current code, test binaries, raw JSON, PGN game scores, console logs, dashboard API responses, and summary documents written at different times. Not every artifact has equal authority. Some early docs say "5/5 tests passing" because there were five targets at the time; later code added `eval` and `uci` targets. Some early Elo tables describe a different binary, and the 0-10 Stockfish run was produced by a wrapper bug. Treating every saved sentence as equally current would produce contradictory claims.

This dossier therefore applies a simple evidence hierarchy.

### 3.2 Source authority hierarchy

| Priority | Source type | Examples | Use in this report |
| --- | --- | --- | --- |
| 1 | Current code and build outputs | `engine/chess/*.hpp`, `build/nexus.exe`, CMake presets, CTest output, binary SHA-256 | Primary for capabilities, version, test counts, and implementation claims |
| 2 | Raw machine-generated artifacts | Run manifests, CuteChess PGNs, benchmark JSON, perft output, calibration script stdout | Primary for numerical results; re-inspected for this report |
| 3 | Reproducible scripts | `eval_calibration.py`, `search_calibration.py`, `dashboard_duel_v5.py` | Primary for methodology; executed or inspected as needed |
| 4 | Dashboard API responses | `/api/overview`, `/api/docs`, `/api/ratings/current`, `/api/activity` | Operational confirmation of integration; read-only backend reused from V4 tree |
| 5 | Development logs and summaries | `DEVELOPMENT_LOG.md`, `CHANGELOG.md`, `PERFORMANCE_LOG.md` | Useful chronology; reconciled against raw evidence |
| 6 | Earlier planning documents | `V5_VISION.md`, `V5_ARCHITECTURE.md`, `TESTING.md`, `RELEASE_REPORT.md`, `KNOWN_ISSUES.md` | Design intent and historical context; not blindly relied on for counts |

When a lower-priority source conflicts with a higher-priority source, this report follows the higher-priority source and records the discrepancy. The most important discrepancies are collected in Appendix H.

### 3.3 Confidence grading used in this report

| Grade | Meaning | How executive decisions should treat it |
| --- | --- | --- |
| High | Directly verified from current artifact or test; limited ambiguity | Safe to rely on for closure and internal commitments |
| Medium-high | Reproducible measurement with minor scope or timing caveats | Safe for directional engineering decisions; repeat before external use |
| Medium | Directionally consistent evidence, but limited sample, noisy method, or calibration uncertainty | Useful for planning; do not convert into hard external claims |
| Low | Very small sample, wide uncertainty, or incomplete audit | Treat as a hypothesis to test in V6 |
| Negative control | Result demonstrates a method failure or invalid setup, retained for learning | Exclude from performance claims; cite only as a cautionary example |

### 3.4 Provenance of the principal evidence

| Item | Value | Notes |
| --- | --- | --- |
| Workspace | `C:\Users\Administrator\Desktop\NEXUS\NEXUS-V5` | Independent V5 tree |
| Frozen reference trees | `NEXUS-0.4.0-dev`, `NEXUS-0.3.0-STABLE`, `Nexus Engine` | Unmodified; used read-only |
| Git baseline commit | `6fedd2a Initialize NEXUS V5 from V4 engine source` | Only commit in repo; V5 work is largely uncommitted/untracked |
| Version | `5.0.0` | `VERSION` file; binary reports `NEXUS 5.0.0` |
| Compiler/generator | GCC 14.2.0 (MSYS2 UCRT64), Ninja, Release | `cmake --preset windows-gcc-release` |
| Final binary SHA-256 | `31b8ce1a851337f0cde73d7ec53003cc9a432148cc0e5a730029bd46676fa198` | Used in final 20-game ladder and recalibration |
| Pre-Session-7 binary SHA-256 | `d1ac8527b8f29018140fa28530fe0e6c4be6743801d5bcc7a316d47bf178b7e8` | Used in the 16-game ladders, the 10-game full-strength runs, and the V4/V3 version duels; do not conflate with the final binary |
| Earlier V5 binary SHA prefix | `56c0e0e63701...` | Used in earlier 60-game ladder and early V3 duel |
| Stockfish opponent | Stockfish.js 19.0.2 WASM single-threaded under Node, 16 MB hash | `stockfish-19-single.js` SHA-256 `e0e7d840...`; wasm `991bede2...` |
| CuteChess | 1.5.1 | `tools/cutechess/cutechess-1.5.1-win64/cutechess-cli.exe` |
| Python environment | `NEXUS-0.4.0-dev\.venv\Scripts\python.exe` | Python 3.12 environment with `chess`, `numpy`, `fastapi`, `uvicorn` |
| Dashboard | `http://127.0.0.1:8010` | V5 wrapper at PID 11012 when verified; later restart may change PID |
| Final ladder run ID | `cf2df50b49174f3e9aeba6e77e527649` | 2026-12-19T12:07:04+03:00 to 12:13:38+03:00 |
| Version duel evidence | `experiments/version_duel/runs/` | Several runs; authoritative 40-game run `cd914cc1...` |
| Speed benchmark | `benchmarks/v5_baseline_comparison.json` | Interleaved 1-second runs, 2 per cell |
| Perft log | `benchmarks/perft_results.txt` | Six standard positions |
| Calibration PGN | `experiments/max_stockfish_v5/runs/fullstrength-10g-20261219/full-strength-10g.pgn` | 10-game full-strength negative-control match; also source of 390 labelled positions |
| Calibration scripts | `scripts/eval_calibration.py`, `scripts/search_calibration.py` | Stockfish-annotation comparison; analysis only, never plays games |

### 3.5 Measurement limitations that apply throughout

1. **Hardware variability.** The reference laptop's NPS varies with turbo and thermal state. An earlier V4 audit recorded roughly 160K-192K NPS, while the later fresh run measured 415K-561K for the same binary class. Absolute numbers are not comparable across sessions; only same-run interleaved numbers are authoritative.
2. **Time-based search nondeterminism.** Calibration and ladder games use fixed `movetime`. Even with identical code, results vary with CPU state and timing overhead. Calibration reruns can differ by several centipawns of MAE. For publication-grade calibration, fixed node budgets or fixed depth should be added.
3. **Small game samples.** Four games per Elo anchor and 40 games in the version duel are enough to detect large effects, not fine distinctions. Wilson intervals are the minimum statistical honesty; SPRT or larger fixed matches are better.
4. **Stockfish `UCI_Elo` is not a certification.** `UCI_LimitStrength=true` plus `UCI_Elo` is a control setting that makes Stockfish play more weakly. Its mapping to external Elo scales is approximate and depends on Stockfish version, time control, and hardware. All ladder Elo estimates inherit that uncertainty.
5. **Annotation-based calibration is not ground truth.** The 390-position calibration set compares NEXUS scores to Stockfish's own PGN annotations. Stockfish annotations are strong references, but they are not perfect or free from search effects; full-strength Stockfish settings in that PGN were not separately controlled for annotation depth. The set is also drawn from only ten games, so position style may be biased toward decisive, lopsided games.
6. **The calibration set is reused from the negative-control match.** Using the 0-10 full-strength PGN as the label source is efficient, but it connects the calibration dataset to a pathologically one-sided match. The positions are still legal and Stockfish-evaluated; however, the dataset's distribution is not a random sample of competitive chess. A broader, deduplicated position set is a V6 improvement.
7. **No independent adjudication.** Engines were run through CuteChess without a strong external arbiter. PGN termination labels were not audited until this report, and the manifest classifier was found incomplete. Raw PGNs show sensible endings, but automated classification must be fixed.
8. **No uncertainty estimate for speed numbers.** The saved benchmark includes runs but no confidence intervals. Two runs per cell is minimal. Report speed ratios as measured engineering indicators, not precise performance guarantees.

### 3.6 How to read confidence grades together

The overall V5 decision does not depend on any single low-confidence result. Correctness is high-confidence. Speed is medium-high confidence and large in magnitude. Calibration is medium confidence and directionally consistent. Strength is mix of medium-low (V4 duel) and low (ladder point estimate). A well-run engineering program can be closed on the high-confidence foundations while explicitly withholding the low-confidence external claim. That is the logic of the conditional closure recommendation.

---

## 4. Engineering Baseline and Correctness

### 4.1 Project structure and artifact inventory

V5 is a self-contained C++20 project. The engine is implemented header-only under `engine/chess/`, with a thin front end in `engine/main.cpp` and `engine/chess/uci.hpp`. The build produces one engine executable and seven test executables. Support scripts and artifacts live under `benchmarks/`, `scripts/`, `experiments/`, `progress/`, `dashboard/`, and `docs/`.

| Area | Key paths | Purpose |
| --- | --- | --- |
| Build | `CMakeLists.txt`, `CMakePresets.json`, `VERSION` | CMake target `NexusEngineV5`, version 5.0.0, Release preset, strict warnings |
| Engine headers | `engine/chess/attacks.hpp`, `position.hpp`, `movegen.hpp`, `eval.hpp`, `eval_tables.hpp`, `search.hpp`, `nnue.hpp`, `uci.hpp`, `zobrist.hpp`, `bitboard.hpp`, `move.hpp`, `types.hpp` | Board representation, move generation, evaluation, search, optional NNUE, protocol |
| Entry point | `engine/main.cpp` | UCI loop and `--perft`, `--eval-batch`, `--eval-bench` developer modes |
| Tests | `tests/smoke_test.cpp`, `representation_test.cpp`, `movegen_test.cpp`, `search_test.cpp`, `eval_test.cpp`, `nnue_test.cpp`, `uci_test.cpp` | Seven CTest targets |
| Benchmarks | `benchmarks/v5_baseline_comparison.json`, `v5_session5_ab.json`, `benchmark_run.json`, `perft_results.txt` | Speed, A/B, option harness, perft evidence |
| Calibration | `scripts/eval_calibration.py`, `scripts/search_calibration.py` | Static and 50 ms search comparison to Stockfish annotations |
| Strength validation | `experiments/elo_rating/`, `experiments/version_duel/`, `experiments/max_stockfish_v5/` | Calibrated ladders, duels, negative controls |
| Dashboard | `scripts/dashboard_duel_v5.py`, `dashboard/frontend/`, `progress/*.json` | V5 wrapper around read-only shared backend; progress and docs catalogue |
| Documentation | `README.md`, `docs/*.md` | Architecture, logs, roadmap, this closure dossier |

Source volume at review time: approximately **7,948 lines** across engine and test `.cpp`/`.hpp` files, with about **3,512 lines** in `engine/chess/*.hpp`. The tracked diff against commit `6fedd2a` touches 11 tracked files with **1,393 insertions and 615 deletions** in `CMakeLists.txt`, seven engine headers, `engine/main.cpp`, and two test files. Most V5 documentation, harnesses, experiments, and dashboard files are untracked; release hygiene must address that for reproducibility.

### 4.2 Build verification

Build command, from the V5 tree in PowerShell 5.1:

```powershell
$env:Path = "C:\msys64\ucrt64\bin;$env:Path"
cmake --build --preset windows-gcc-release
```

The final Release build completed with GCC 14.2.0 and Ninja. The resulting `build/nexus.exe` reports `NEXUS 5.0.0`, status `uci-ready`, search `available`, and has SHA-256 `31b8ce1a851337f0cde73d7ec53003cc9a432148cc0e5a730029bd46676fa198`. The build uses C++20, warnings `-Wall -Wextra -Wpedantic -Werror` (or MSVC `/W4 /permissive-`), and `NEXUS_NATIVE=ON` by default, adding `-march=native` on the reference CPU. Configuring with `-DNEXUS_NATIVE=OFF` selects a portable build with the classical ray-XOR attack fallback; that fallback has not been benchmarked as thoroughly as the native BMI2 path.

### 4.3 Automated test results

Final verification: `ctest --output-on-failure -C Release` from `NEXUS-V5\build` reported **7 passed, 0 failed**.

| # | CTest name | Executable | Coverage summary | Result |
| ---: | --- | --- | --- | --- |
| 1 | `smoke` | `nexus_smoke.exe` | Startup/basic smoke path | Pass |
| 2 | `representation` | `nexus_representation.exe` | Bitboards, FEN, Zobrist, make/unmake, mailbox consistency, incremental eval state checks | Pass |
| 3 | `movegen` | `nexus_movegen.exe` | Perft, castling, promotions, pins, en passant, tactical generation, Position 3 regression, EP check-evasion case | Pass |
| 4 | `search` | `nexus_search.exe` | Evaluation expectations, search find-mate/tactics, fixed-node/PV behavior, history/killer updates | Pass |
| 5 | `nnue` | `nexus_nnue.exe` | Model loading and quantized evaluation expectations for the optional V4 NNUE asset | Pass |
| 6 | `eval` | `nexus_eval.exe` | Evaluation component expectations, including Session 7 structural terms | Pass |
| 7 | `uci` | `nexus_uci.exe` | UCI protocol smoke: option listing and command handling | Pass |

The historical documents `TESTING.md`, `RELEASE_REPORT.md`, `BENCHMARK_RESULTS.md`, and early log sessions still record **5/5** because the `eval` and `uci` targets were added later. Seven of seven is the authoritative final count for V5 closure.

The tests are targeted and deterministic but not exhaustive. There is no formal movegen cross-check against an independent legal-move oracle, no fuzzing harness, and no sustained soak test. For V5 closure, the combination of CTest and standard perft is sufficient evidence of engineering correctness; for a production or externally distributed release, expanding randomized/perft cross-checking is recommended.

### 4.4 Perft correctness

Standard perft results from `benchmarks/perft_results.txt`:

| Position | Depth | Published nodes | V5 nodes | Throughput | Result |
| --- | ---: | ---: | ---: | ---: | --- |
| startpos | 5 | 4,865,609 | 4,865,609 | 71.4M NPS | Pass |
| kiwipete | 4 | 4,085,603 | 4,085,603 | 80.2M NPS | Pass |
| position3 (`8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1`) | 5 | 674,624 | 674,624 | 57.9M NPS | Pass |
| position4 (`r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1`) | 4 | 422,333 | 422,333 | 72.5M NPS | Pass |
| position5 (`rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8`) | 4 | 2,103,487 | 2,103,487 | 59.8M NPS | Pass |
| position6 (`r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10`) | 4 | 3,894,594 | 3,894,594 | 69.3M NPS | Pass |

Perft is the strongest cheap correctness signal for a chess engine: it exercises move generation, castling rights, promotions, captures, en passant, check evasion, and make/unmake consistency over millions of nodes. V5's perft throughput of roughly 58-80 million nodes per second is also evidence that the attack and movegen rewrite is effective. It is not itself an Elo result: high perft NPS mainly reflects fast `make_move`, `unmake_move`, and legality checking; search NPS also depends on evaluation, ordering, and pruning.

### 4.5 Defects found and fixed during V5

| Defect | Discovery | Impact | Fix | Regression protection |
| --- | --- | --- | --- | --- |
| Missing en-passant check-evasion moves | Position 3 depth 5 returned 674,543 instead of 674,624 | Illegal/incomplete legal move set when an en-passant capture removes a checking pawn from outside the destination ray | Route every en-passant candidate through `en_passant_is_legal`, simulating removal of both pawns and checking all enemy piece attacks on the king; then apply pin/check-mask tests | Position 3 depth 5 test and explicit FEN `8/8/3p4/1Pp3kr/1K3R2/8/4P1P1/8 w - c6 0 3` |
| PEXT attack masks dropped edge blockers | Perft mismatch after BMI2 tables | Incorrect sliding attacks where a ray travels along a board edge | Exclude only the far-edge square per direction, not whole edge files/ranks; random PEXT-vs-classical checks across all squares | Perft suite; movegen tests |
| Isolated pawn detection wrong after eval rewrite | V4 vs V5 `--eval-batch` comparison | Evaluation semantics changed on some pawn structures | Use adjacent-file masks instead of same-rank shifts | Eval comparison on 25 FENs; eval tests |
| Black PST orientation flipped twice | V4 vs V5 `--eval-batch` comparison | Asymmetric evaluation for Black | Correct precomputed black-oriented tables | Eval parity and eval tests |
| Zobrist piece-index bounds issue exposed by inlining | Build/runtime debugging | Potential out-of-bounds key for sentinel/non-piece values | Add bounds guard in `zobrist::piece_key` | Representation tests |
| Broken evaluation calibration offset | Material-only baseline sanity check | Baseline compared on wrong scale by 30 cp | Include `kEvalBias` in material-only baseline calculation | Calibration script recorded output |
| Full-strength Stockfish used in "Elo 3000" run | Audit of 0-10 result and wrapper review | Invalid Elo benchmark; misleading result | Force `UCI_LimitStrength=true` and `UCI_Elo`; wrapper rejects commands missing either option | Wrapper guard; final run manifest records stockfish options |
| Frontend treated 3000 as full-strength sentinel | Dashboard ratings review | 3000 level not rendered like a normal calibrated anchor | Remove sentinel logic, render all `UCI_Elo` levels, fix encoding separator, rebuild production bundle | Production build; API current run verified |

The en-passant bug is the most important correctness finding. It is a classic chess-engine edge case: when a pawn captures en passant, the captured pawn is removed from a square other than the destination, so the destination square need not lie on the check ray. A legality filter based only on the landing square can miss the only evasion. V5's fix is an example of perft's value; it was found by exact node-count comparison, not by code review alone.

### 4.6 Evaluation parity and semantic change control

During the early optimization work, V5 preserved V4 evaluation semantics. V4 and V5 `--eval-batch` breakdowns matched on all 25 sampled FENs after the isolated-pawn and black-PST fixes. That parity claim is historical: it applies to the pre-Session-7 optimization pass. Session 7 deliberately changed the evaluation weights and added blocked-unsupported-pawn and pawn-threat terms, so the final binary is no longer semantically identical to V4. The parity baseline was valuable while speed work was isolated; the final evaluation is now a tuned derivative validated by the calibration scripts, not by exact equality to V4.

Two rejected experiments demonstrate that the project did not accept every change mechanically:

- **Skipping SEE during quiescence move ordering** was tested and reverted because measured NPS and node efficiency both worsened.
- **Enabling singular extensions by default / tuning singular extensions** was not adopted: `UseSingularExtensions` remains false, and the tested configuration was rejected by calibration (recorded search MAE 236.3, worse than the accepted configuration).
- **Lowering PST weight further** was rejected during Session 7 calibration; the accepted PST weight is 230, a reduction from 300, not an extreme shift.

### 4.7 Reproducibility of the engineering baseline

The recorded commands are intentionally simple and should be preserved in V6 CI:

```powershell
# Build
$env:Path = "C:\msys64\ucrt64\bin;$env:Path"
cmake --build --preset windows-gcc-release

# Automated tests
ctest --output-on-failure -C Release --test-dir build

# Perft example
.\build\nexus.exe --perft 5 "8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1"

# UCI smoke
"uci`nposition startpos`ngo movetime 500`nquit`n" | .\build\nexus.exe --uci
```

Limitations of reproducibility at V5 closure: the worktree is dirty, many files are untracked, and there is no release archive with a full source manifest and checksum list. The binary hash and key results are recorded, but a future engineer cannot reconstruct the exact source tree from git alone without external archiving. Creating a frozen source+artifact bundle is part of the handoff checklist.

---

## 5. Architecture and Performance

### 5.1 Architecture summary

NEXUS V5 is a header-only C++20 engine library with a thin UCI/CLI front end. `Position` combines 12 piece bitboards, three combined occupancy bitboards, a 64-byte mailbox, Zobrist keys, undo state, and incremental evaluation state. `attacks.hpp` supplies precomputed ray/between/line tables, pawn/knight/king attacks, and sliding attacks using either BMI2 PEXT tables or a classical ray-XOR fallback. `movegen.hpp` produces pseudo-legal moves and filters them with a reusable `LegalContext` containing checkers, pin information, and check-evasion masks. `eval.hpp` computes the tuned handcrafted evaluation from precomputed tables and incremental material/PST state. `search.hpp` implements iterative-deepening negamax with alpha-beta, PVS, aspiration windows, transposition table, quiescence, pruning, reductions, extensions (optional), and history/killer/counter-move ordering. `uci.hpp` and `main.cpp` expose UCI options plus developer commands.

Search data flow at a high level:

1. Root generates legal moves and iterates deepening from depth 1.
2. Each negamax node checks repetition/limits, probes the transposition table, and may apply internal iterative deepening, reverse futility, razoring, null-move pruning, and optional singular extensions.
3. Legal moves are generated using precomputed checker/pin context.
4. Moves are ordered by TT move, promotions, captures with MVV-LVA/SEE, killers, counter move, and history.
5. PVS/LMR loops recurse with make/unmake; alpha improvements update the fixed triangular PV table, killers, history, and TT.
6. At depth zero, quiescence uses stand-pat evaluation, tactical-only generation, SEE/delta pruning, and recursive captures.

### 5.2 Hot-path changes: before and after

| Area | V4 baseline behavior | V5 implementation | Engineering effect |
| --- | --- | --- | --- |
| Piece lookup | 12-way bitboard chain for `piece_at` and captures | 64-byte mailbox with O(1) lookup; incremental bitboard+mailbox updates | Faster capture lookup, ordering, SEE, and make/unmake |
| Slider attacks | Linear loops per direction | Precomputed ray tables; BMI2 PEXT attack tables (~2.3 MB) initialized at startup; ray-XOR fallback | Large attack-generation speedup on BMI2 hardware; portable fallback preserved |
| Legal move filtering | Make/unmake pseudo-legal moves, then test check for each | `LegalContext` with checkers, check mask, pinned pieces; special simulated en-passant validation | Avoids make/unmake per pseudo-legal move; correct EP edge cases |
| Evaluation traversal | Recompute attacks/mobility/pawn terms with many loops and popcounts | Precomputed color PSTs, passed-pawn span/bonus tables, king shield masks, signed mailbox-indexed PST, single 64-square PST pass, hardware popcount material/phase | Much faster static eval; semantic parity preserved during optimization phase |
| Incremental eval state | Recomputed from scratch | `material_score`, `pst_score`, `non_pawn_material` maintained in `Position`, snapshotted/restored in `UndoInfo` | Avoids repeated material/PST accumulation; checked against rebuilds in perft regressions |
| Principal variation | `std::vector<Move>` per search node | Fixed triangular `pv_table_[ply][i]` and `pv_len_[ply]` | Removes per-node heap allocation |
| Quiescence | Recomputes tactical moves/SEE in separate places | Tactical-only generator reusing `LegalContext`; SEE scores reused for pruning | Less duplicate work; SEE-based filtering retained |
| LMR | Runtime table computation or conservative values | Precomputed LMR table | Small constant-factor improvement |
| Search context | Repeated checker computation | Checkers computed once per node and passed with `LegalContext` to quiescence/legal generation | Cleaner and faster recursion |

### 5.3 Evaluation design and final weights

The handcrafted evaluation is from the side-to-move's point of view. `evaluate()` returns the total of `EvalBreakdown` terms. The final total formula is:

```text
total = material + tempo + kEvalBias
      + ((pst * kPstWeight
          + mobility * kMobilityWeight
          + pawn_structure * kPawnStructureWeight
          + king_safety * kKingSafetyWeight
          + king_attack * kKingAttackWeight
          + bishop_pair * kBishopPairWeight
          + rook_files * kRookFilesWeight
          + coordination * kCoordinationWeight
          + threats * kThreatsWeight
          + space * kSpaceWeight
          + endgame * kEndgameWeight) >> 8)
```

Final weights in `engine/chess/eval.hpp`:

| Weight | Value | Change from earlier V5 / V4 context |
| --- | ---: | --- |
| `kEvalBias` | 30 | Fixed bias included in guidance; calibration material baseline corrected for it |
| `kPstWeight` | 230 | Reduced from 300 in Session 7 tuning |
| `kMobilityWeight` | 180 | Carried forward |
| `kPawnStructureWeight` | 80 | Reduced from 235 in Session 7 tuning |
| `kKingSafetyWeight` | 290 | Carried forward |
| `kKingAttackWeight` | 320 | Carried forward |
| `kBishopPairWeight` | 317 | Carried forward |
| `kRookFilesWeight` | 400 | Carried forward |
| `kCoordinationWeight` | 150 | Carried forward |
| `kThreatsWeight` | 480 | Carried forward; pawn-threat term additions in Session 7 |
| `kSpaceWeight` | 400 | Carried forward |
| `kEndgameWeight` | 300 | Carried forward |

Session 7 evaluation changes, committed in source (though not committed to git):

- PST weight lowered from 300 to 230.
- Pawn-structure weight lowered from 235 to 80.
- Blocked-unsupported pawn penalty: `-12` raw score per blocked unsupported pawn, computed from a bitboard of blocked friendly pawns and a support mask.
- Pawn-threat terms added inside `evaluate_threats`, adding tactical/structural interactions to the existing threat term.
- Evaluation calibration scripts wired to test changes instead of relying on intuition.
- Material-only baseline offset in `eval_calibration.py` fixed to include `+30` cp.

The evaluation still computes dynamic terms every uncached call: mobility, pawn structure, king safety, bishop pair, rook files, coordination, threats, space, and endgame mop-up are not fully incremental. Material, PST, and non-pawn material/phase are incremental. This split is the main reason evaluation continues to dominate node cost and why NNUE or deeper incrementalization is a V6 candidate.

### 5.4 Search features and UCI options

| Feature | Status | Notes |
| --- | --- | --- |
| Iterative deepening, aspiration windows | Enabled | Aspiration from depth 3 when previous score is not mate |
| Principal variation search (PVS) | Enabled | UCI option `UsePVS` |
| Transposition table | Enabled | `Hash` 1024-1048576 KB, default 65536 KB; mate-score adjusted; direct-mapped/set-associative implementation details in search source |
| Null-move pruning | Enabled | `UseNullMove`; disabled in check/PV conditions as implemented |
| Late move reductions | Enabled | `UseLMR`; precomputed table; quiet moves, depth >= 3, move index >= 3, not giving check |
| Late move pruning | Enabled | `UseLMP`; depth <= 3 |
| Futility pruning | Enabled | `UseFutility`; quiet futility depth <= 2 |
| Reverse futility / razoring | Enabled | Static/Dynamic conditions in negamax; depth <= 3 / <= 2 |
| Quiescence search | Enabled | Stand-pat, tactical-only moves, SEE/delta pruning |
| Check extension | Enabled | +1 ply while in check, guarded by ply limit |
| Singular extensions | Implemented, disabled by default | `UseSingularExtensions=false`; tested configuration not accepted |
| SEE | Enabled | Used in capture ordering and quiescence pruning; UCI option `UseSEE` |
| MVV-LVA | Enabled | UCI option `UseMVVLVA` |
| Eval cache | Enabled | Direct-mapped ~32K entries; disabling reduced NPS ~18% in one probe |
| History / killers / counter-move | Enabled | Used after TT/promotions/captures |
| NNUE | Optional, disabled by default | `UseNNUE=false`; `EvalFile=ai/models/nexus_nnue.bin` |
| Multi-threading / Lazy SMP | Not implemented | Single-threaded search |
| Opening book / Syzygy / pondering / multi-PV | Not implemented | Roadmap items |
| Time management | Basic | Move overhead (default 30 ms), node-count clock checks; no sophisticated soft/hard allocation |

UCI option note: standard `setoption` commands require the `value` keyword, e.g. `setoption name UseNNUE value true`. Scripts omitting `value` will not change options.

### 5.5 Speed evidence

The authoritative speed dataset is `benchmarks/v5_baseline_comparison.json`: UCI `go movetime 1000`, three positions (startpos, kiwipete, midgame), two runs per engine/position cell, engines interleaved in one session on the i5-8265U reference laptop.

| Engine | startpos NPS | kiwipete NPS | midgame NPS | Average NPS | Max depth (s/k/m) |
| --- | ---: | ---: | ---: | ---: | --- |
| NEXUS-0.2.0-V3 | 726,693 | 679,925 | 812,621 | 739,746 | 9 / 6 / 10 |
| NEXUS-0.3.0-V3 | 732,742 | 647,920 | 646,200 | 675,621 | 12 / 8 / 11 |
| NEXUS-0.4.0 | 561,372 | 415,106 | 518,410 | 498,296 | 12 / 9 / 11 |
| **NEXUS V5** | **1,570,816** | **1,441,792** | **1,371,648** | **1,461,419** | **14 / 11 / 13** |

Speedup ratios:

- **V5 vs V4:** 2.93x average NPS (1,461,419 / 498,296). Position-level ratios are about 2.80x startpos, 3.47x kiwipete, and 2.65x midgame.
- **V5 vs V3:** 2.16x average NPS against NEXUS-0.3.0-V3 (1,461,419 / 675,621). Against the faster recorded V3 average, NEXUS-0.2.0-V3 at 739,746, the ratio is about 1.98x. The historical "~2.16x vs V3" headline uses the 0.3.0-V3 average.
- **Depth:** V5 reaches depth 14/11/13 versus V4's 12/9/11 at 1 second, a gain of 2 plies on each position.

Perft throughput from the same V5 build family:

| Position | Depth | Nodes | NPS |
| --- | ---: | ---: | ---: |
| startpos | 5 | 4,865,609 | 71.4M |
| kiwipete | 4 | 4,085,603 | 80.2M |
| position3 | 5 | 674,624 | 57.9M |
| position4 | 4 | 422,333 | 72.5M |
| position5 | 4 | 2,103,487 | 59.8M |
| position6 | 4 | 3,894,594 | 69.3M |

Session 5 A/B microbenchmarks:

- Evaluation microbenchmark (`--eval-bench 5000000`, four alternating runs per binary): pre-incremental **2,972,555 eval/s** vs incremental **4,115,419 eval/s**, about **+38.4%** directional gain.
- Longer paired search runs (`nodes 3000000`, two alternating pairs per position): average NPS deltas were +10.7% startpos, -6.6% kiwipete, +10.5% midgame, with identical search output. The mixed sign is attributed to laptop load/thermal noise.
- Fixed-node A/B runs produced identical depth, score, PV, and node counts across compared versions, which is the important correctness signal for optimization changes.

### 5.6 Interpreting the performance results

The speed gain is the most robust quantitative result in V5. The absolute NPS is noisy, but the gap versus V4 is large enough that the conclusion "V5 is materially faster on the reference machine" is not fragile to ordinary laptop variance. The depth increase of two plies at 1 second is consistent with the NPS gain and is strategically meaningful.

Three cautions must accompany the numbers:

1. **The headline benchmark predates the final binary.** It was collected before Session 7's evaluation changes. Lowering PST weight and adding threat/pawn logic does not change attack generation, but evaluation cost could shift search NPS. No final-binary speed rerun exists in the artifact set. Before external publication, rerun the interleaved benchmark on `31b8ce1a...`.
2. **The benchmark uses only three positions and two runs per cell.** It is adequate for a directional engineering decision, not for a statistical performance guarantee. Different position mixes, especially tactical middlegames, may show different ratios.
3. **NPS is not strength.** The decision log explicitly states that Elo is not claimed from NPS/depth alone. The strength section below handles separate game-based evidence. High NPS enables deeper search, but evaluation quality and search tuning determine whether that depth converts to wins.

---

## 6. Evaluation Calibration

### 6.1 Why calibration was added

The original V5 plan focused on speed and correctness. After the hot-path rewrite, the project had strong NPS evidence but no quantitative answer to a simple question: **does the evaluation agree with a strong chess judge?** NPS and depth describe search throughput; they do not tell whether the engine values positions sensibly. Session 7 therefore added two analysis-only scripts:

- `scripts/eval_calibration.py`: compares NEXUS static evaluation with Stockfish's score annotations on positions from a PGN.
- `scripts/search_calibration.py`: runs one persistent UCI NEXUS process, searches each position at fixed movetime, and compares the reported score with the same Stockfish annotations.

Neither script plays games. They are measurement instruments, not strength tests. Their value is to catch gross evaluation errors, evaluate isolated tuning changes, and document improvement or regression before spending compute on game matches.

### 6.2 Dataset construction

Default PGN: `experiments/max_stockfish_v5/runs/fullstrength-10g-20261219/full-strength-10g.pgn`. This was the 10-game V5-vs-full-strength-Stockfish negative-control match (0-10, all checkmates). The PGN contains Stockfish analysis comments such as `{+0.35/10 0.20s}`.

For each game:

1. Walk the mainline.
2. Record the position only when it is Stockfish's turn to move and the move comment contains a numeric centipawn score.
3. Exclude mate scores (comments beginning with `M`).
4. Convert the comment's pawn score to centipawns, e.g. `+0.35` becomes +35 cp.
5. Label the position as "quiet" if the played move was not a capture and did not give check after being made.
6. Keep the FEN, ply, SAN move, score, and quiet flag for analysis.

Resulting dataset: **390 labelled positions** total:

| Subset | Definition | Count | Purpose |
| --- | --- | ---: | --- |
| All | Every numeric Stockfish label | 390 | Overall MAE/RMSE/bias/correlation |
| Quiet | Played move was not a capture and did not give check | 288 | Reduces tactical noise; closer to positional evaluation quality |
| Balanced | `|Stockfish score| <= 100 cp` | 99 | Most decision-relevant positions for game play |
| Clear | `|Stockfish score| >= 100 cp` | 291 | Sign-agreement metric; avoids trivial near-zero sign ambiguity |

The dataset is fixed across static and search calibration. The static evaluator is called via `nexus.exe --eval-batch`, which prints the evaluation breakdown per FEN. The search evaluator uses one engine process (`--uci`), sends `position fen ...` and `go movetime 50` for each FEN, parses the last `score cp/mate` info line before `bestmove`, and maps mate scores to large signed values.

### 6.3 Static evaluation calibration results

The final static run (verified again during this report; static output is deterministic and matched the Session 7 record):

| Subset | n | MAE (cp) | Median AE | RMSE | Bias | <=100 cp | <=200 cp | Pearson r | Clear MAE | Sign agreement |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| All — final total | 390 | **340.8** | 305.0 | 464.8 | -333.3 | 20.0% | 33.8% | 0.682 | 416.6 | **78.0%** (64 sign errors / 291) |
| All — material-only diagnostic | 390 | 378.9 | 329.0 | 517.7 | -371.0 | 21.3% | 31.5% | 0.577 | 478.9 | 80.1% (58/291) |
| Quiet — final total | 288 | 296.5 | 271.5 | 415.6 | -287.8 | 24.0% | 39.2% | 0.716 | 372.0 | 82.1% (38/212) |
| Quiet — material-only diagnostic | 288 | 325.7 | 291.0 | 458.8 | -315.4 | 26.0% | 37.8% | 0.640 | 422.3 | 83.5% (35/212) |
| Balanced `|SF|<=100` — final total | 99 | **118.1** | 69.0 | 168.5 | -107.3 | 56.6% | 76.8% | -0.148 | n/a | n/a |
| Balanced — material-only diagnostic | 99 | 85.2 | 40.0 | 130.3 | -54.3 | 71.7% | 82.8% | -0.037 | n/a | n/a |

Baseline from the Session 7 log: static total MAE **356.3 cp**, sign agreement **74.6%**. The final evaluation improves overall MAE by about **15.5 cp (4.4% relative)** and sign agreement by **3.4 percentage points**. On quiet positions, MAE falls from the overall level to 296.5 cp, and balanced positions are much closer (118.1 cp MAE). Those are meaningful but not dramatic gains; they indicate the tuning moved in the right direction rather than solving evaluation quality.

Two details deserve executive attention:

- **A large negative bias remains.** Bias is -333.3 cp overall and -107.3 cp even in balanced positions. NEXUS static evaluation is systematically lower than Stockfish annotations on this dataset. The search result bias is smaller (-194.4 cp overall, -50.2 cp balanced), meaning search recovers part of the gap, but a negative offset persists. This does not invalidate the engine, but it is a strong argument for recalibration or a learned evaluator in V6, and it may affect pruning/aspiration thresholds trained around evaluation scale.
- **Material-only can have higher sign agreement but worse MAE.** The material-only diagnostic has 80.1% sign agreement overall versus 78.0% for the tuned total, even though its MAE is worse (378.9 vs 340.8). Sign agreement on |SF|>=100 positions is a coarse metric; a model can get signs right on lopsided material positions while badly mis-scaling the margin. The total evaluation is better on magnitude and quiet/balanced subsets, which is why it is accepted.

Worst static errors illustrate the limitation of static evaluation in tactical, decisive positions:

| Game/ply | Stockfish move | Stockfish score | NEXUS static | Error | FEN |
| --- | --- | ---: | ---: | ---: | --- |
| G1 ply 95 | `Kf5` | +4693 | +1171 | -3522 | `8/5p2/3bk3/3b4/2r5/4pPpP/4R1K1/8 b - - 1 48` |
| G9 ply 91 | `Rxh8` | +3235 | +629 | -2606 | `7R/kpb5/8/4P3/p2P4/P1P3qr/6P1/5RK1 b - - 0 46` |
| G2 ply 72 | `Ng5` | +1669 | +130 | -1539 | `r1q3k1/6p1/2p1R3/3pQ3/3P1p2/5N2/6PK/8 w - - 3 37` |
| G1 ply 37 | `Rxc4` | +655 | -578 | -1233 | `2r2rk1/p3bppp/b3pn2/1N6/2Q4B/4P3/P1P2PPP/RR4K1 b - - 0 19` |
| G7 ply 93 | `exd3` | +890 | -314 | -1204 | `5r2/7k/3q3P/p4p2/4p3/3RP2P/PP2Q1P1/7K b - - 0 47` |

These are positions where Stockfish sees forced tactical or endgame gains that static evaluation cannot capture. Search is supposed to close that gap; the search calibration below shows that it does, though not perfectly.

### 6.4 Search calibration results

Baseline recorded before Session 7 changes: 50 ms search MAE **235.0 cp**, sign agreement **92.8%** (summary record; full subset breakdown was not preserved in the final artifact set). The Session 7 record reported after tuning: MAE **225.1**, quiet **223.1**, balanced **61.1**, clear MAE **280.9**, sign **92.1%**. The final verification rerun for this report, executed against binary `31b8ce1a...` on 2026-12-19, produced:

| Subset | n | MAE (cp) | Median AE | RMSE | Bias | <=100 cp | <=200 cp | Clear MAE | Sign agreement |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| All (50 ms) | 390 | **228.4** | 194.5 | 322.0 | -194.4 | 30.5% | 50.8% | 283.0 | **92.4%** |
| Quiet (50 ms) | 288 | 226.8 | 188.0 | 330.7 | -207.5 | 32.6% | 51.7% | 285.7 | 92.9% |
| Balanced `|SF|<=100` (50 ms) | 99 | **67.7** | 59.0 | 81.0 | -50.2 | 79.8% | 100.0% | n/a | n/a |

Interpretation of search calibration:

- Search improves markedly over static evaluation: overall MAE drops from 340.8 static to 228.4 at 50 ms in the rerun, and sign agreement rises from 78.0% to 92.4%.
- The final rerun is **3.3 cp worse in MAE** and **0.3 percentage points higher in sign agreement** than the Session 7 recorded search result (225.1 / 92.1%). The search is time-limited, so scheduler jitter and CPU state can change node counts. This is small relative to the 10+ cp improvement over baseline but large enough that report consumers should not quote "225.1" as an exact constant. The honest summary is **approximately 225-228 cp MAE, about 92% sign agreement**.
- Balanced-position MAE of 61.1 recorded / 67.7 rerun is the most relevant number for practical play; it is substantially better than the static balanced MAE of 118.1. At 50 ms, NEXUS's search is producing evaluations largely aligned in sign with Stockfish on clear positions.
- Residual bias remains negative: search under-scores positions relative to Stockfish annotations by about 194 cp overall and 50 cp in balanced positions on this dataset. Part of this is expected because Stockfish annotations come from a much stronger search; it still suggests calibration scale work could improve search decisions.

### 6.5 Evaluation changes tested and rejected

The accepted Session 7 package combined four changes: PST weight 300 -> 230, pawn-structure weight 235 -> 80, a -12 raw penalty for blocked unsupported pawns, and pawn-threat additions. The scripts made it possible to reject alternatives:

| Variant | Result | Decision |
| --- | --- | --- |
| Accepted final package | Static MAE 340.8; search MAE 225.1 recorded / 228.4 rerun; sign 92.1% / 92.4% | Accepted |
| Enable singular extensions | Search MAE 236.3 in test | Rejected; `UseSingularExtensions` remains false |
| Further lower PST weight / alternative weight sweep | Worse calibration than accepted weights | Rejected |
| Material-only baseline (diagnostic) | Static MAE 378.9; search not adopted | Retained only as a sanity reference |
| Skip SEE in quiescence ordering (Session 5) | Lower NPS and lower node efficiency | Reverted |
| Pre-incremental eval vs incremental state (Session 5) | Eval throughput +38.4% with identical fixed-node search output | Accepted |

This list matters for governance: it demonstrates a working experiment loop. The project is not just accumulating changes; it measures and rejects regressions. It also shows the limitations: tuning was performed on the same 390-position set used for reporting, with no held-out validation split. A V6 methodology improvement should split labels into tuning and validation sets to avoid optimistic bias.

### 6.6 Calibration caveats and recommended improvements

1. **No held-out set.** All 390 positions were available during tuning. A held-out split or a second independent PGN should validate the gain.
2. **Narrow source distribution.** The labels come from a 10-game match against full-strength Stockfish where V5 lost every game. Many positions are lopsided (NEXUS losing badly), which explains the large negative bias and high-score annotations. Balanced subset helps, but it is only 99 positions.
3. **Annotation depth is not uniform.** Stockfish comments in a CuteChess PGN may reflect different search depths and time budgets. For publication-grade calibration, generate labels with a fixed-depth or fixed-time Stockfish analysis pass over a curated position set.
4. **Time-based search variance.** Use fixed nodes or fixed depth for deterministic comparisons, or increase repetitions and report mean/variance.
5. **Sign metric denominator.** Define sign agreement explicitly on `|SF| >= 100 cp`, and report confidence intervals for proportions. Small changes in threshold can shift the number.
6. **Evaluation scale.** The negative bias suggests the evaluator's centipawn scale is compressed/shifted relative to Stockfish. Aspiration windows, futility margins, RFP thresholds, and LMR tuning interact with eval scale; tuning these jointly in V6 could yield more than weight tweaks.
7. **Automate the loop.** A `make calibrate` target should run static and fixed-node search calibration, fail on regression beyond a threshold, and save versioned JSON outputs with git SHA and binary hash.

---

## 7. Strength Validation and the Elo Question

### 7.1 What strength evidence exists

V5 has three kinds of game-based evidence:

1. **Calibrated Stockfish ladder** using Stockfish's `UCI_LimitStrength=true` and `UCI_Elo` settings.
2. **Version duels** against preserved V4 and V3 binaries through the dashboard/harness.
3. **Full-strength Stockfish negative control**, which is invalid as an Elo measure but important for explaining earlier misleading results.

The three must not be mixed into one rating claim. The ladder asks "how does V5 score against Stockfish limited to a chosen UCI_Elo?" The duels ask "how does V5 score against the previous NEXUS build?" The full-strength result asks "what happens against a vastly stronger opponent?" only as a sanity/negative-control.

### 7.2 Full-strength Stockfish negative control and the wrapper bug

An early run labeled "Stockfish 3000" produced 0 wins, 0 draws, 10 losses (`51ac3a5b...` and `7e43af7d...`, 10 games each, binary `d1ac8527b8f2`). Root-cause analysis found that the dashboard wrapper stripped `UCI_LimitStrength` and `UCI_Elo` from the CuteChess command line. Stockfish therefore played at full strength, not at UCI_Elo 3000. Full-strength Stockfish.js 19.0.2 WASM at 0.2 s/move is far beyond V5; the result is not an Elo measurement and was superseded.

The dedicated preserved negative control `experiments/max_stockfish_v5/runs/fullstrength-10g-20261219/` confirms the expected behavior: 10 games, 0 wins, 0 draws, 10 losses, every game ended by checkmate (5 White mates, 5 Black mates), zero draws. Log summary: "0 - 10 - 0", `DrawRatio: 0.0%`, Elo difference `-inf`.

The wrapper fix in `scripts/dashboard_duel_v5.py` now:

- Forces `option.UCI_LimitStrength=true` and a calibrated `option.UCI_Elo` in every rating command.
- Rejects any CLI argument set missing `UCI_LimitStrength=true` or `UCI_Elo`.
- Defaults `rating.RATING_LEVELS` to `(1320, 1800, 2200, 2500, 3000)` unless overridden by `NEXUS_RATING_LEVELS`.
- Validates that requested levels satisfy `1320 <= elo <= 3190`.
- Supports `NEXUS_RATING_GAMES` for short validation runs.

This is one of V5's most important process fixes. An impressive-looking Elo result can be completely wrong if opponent-strength controls are silently dropped. The guard must remain in all future harnesses.

### 7.3 Final calibrated ladder run

Run `cf2df50b49174f3e9aeba6e77e527649` was completed 2026-12-19T12:07:04+03:00 to 12:13:38+03:00 using final binary SHA-256 `31b8ce1a851337f0cde73d7ec53003cc9a432148cc0e5a730029bd46676fa198`.

Settings:

| Parameter | Value |
| --- | --- |
| Opponent | Stockfish.js 19.0.2 WASM single-threaded under Node |
| Stockfish options | `UCI_LimitStrength=true`, `UCI_Elo` per level, `Threads=1`, `Hash=16` |
| Levels | 1320, 1800, 2200, 2500, 3000 |
| Games per level | 4 |
| Total rated games | 20 |
| Time control | 0.2 s per move fixed; CuteChess time margin 1000 ms |
| Colors | 2 games NEXUS White, 2 games NEXUS Black per level |
| Openings | `benchmarks/openings.json`, sequential PGN book |
| Hash/engine | NEXUS hash 65,536 entries; single thread |
| Smoke test | 2 games, 2 draws, passed; plies 4; adjudication termination recorded for smoke only |

Results (from manifest `cf2df50b.../manifest.json`):

| Stockfish UCI_Elo | NEXUS W | D | L | Score | Elo point estimate | 95% Elo interval | Wilson 95% score interval | Total plies |
| ---: | ---: | ---: | ---: | ---: | ---: | --- | --- | ---: |
| 1320 | 4 | 0 | 0 | 1.000 | unbounded above | [1327.0, +inf) | [0.5101, 1.0000] | 234 |
| 1800 | 3 | 0 | 1 | 0.750 | 1990.8 | [1653.3, 2328.4] | [0.3006, 0.9544] | 395 |
| 2200 | 4 | 0 | 0 | 1.000 | unbounded above | [2207.0, +inf) | [0.5101, 1.0000] | 408 |
| 2500 | 2 | 0 | 2 | 0.500 | 2500.0 | [2198.7, 2801.3] | [0.1500, 0.8500] | 444 |
| 3000 | 0 | 1 | 3 | 0.125 | **2662.0** | **[2250.4, 3073.5]** | [0.0132, 0.6042] | 499 |
| **Total** | **13** | **1** | **6** | **0.675** | n/a | n/a | n/a | **1,980** |

Method: for a score rate \(s\), Elo estimate = \(400 \log_{10}(s/(1-s))\) relative to the opponent's anchor, added to `UCI_Elo`. Confidence intervals use the Wilson 95% score interval, transformed through the same expected-score curve. At 0% or 100% the estimate is unbounded above or below; the manifest reports `null` and an infinite endpoint. The "Total" score across different-strength opponents is not a rating and should not be used as one; it is shown only for completeness.

### 7.4 Interpreting the 2600-Elo result

The central point estimate is **2662.0 Elo** at the 3000 anchor. Four games produced 0 wins, 1 draw, 3 losses, a 12.5% score. The 95% interval is **2250.4 to 3073.5**, a span of more than 800 Elo points. This is the correct way to report the "2600" question:

- **As a planning midpoint:** V5 appears plausibly in the mid-2500s to low-2600s band against calibrated Stockfish levels, with the direct point estimate at 2662 on this sample and a 2500 anchor result exactly at 50%. For internal roadmapping, "roughly 2500-2660 calibrated Stockfish-band performance" is defensible as a provisional description.
- **As a public rating claim:** not defensible. Four games is far too few, `UCI_Elo` is not a certified external rating scale, and the interval is huge. Saying "NEXUS V5 is rated 2662" would overstate precision.
- **As a statistically robust claim:** not yet. Three losses and zero wins at the top anchor is consistent with a wide range of true strengths; so are the 100% scores at 1320 and 2200.
- **Non-monotonicity:** the 1800 level scored 75% while the stronger 2200 level scored 100%. In four-game samples this is normal noise, but it is another reason not to fit a single line through all levels or average them naïvely. The ladder anchors are independent short matches, not one homogeneous Elo pool.
- **Ceiling/floor effects:** 100% at 1320 and 2200 gives unbounded upper estimates; 12.5% at 3000 is close to the floor for four games but still yields a finite point estimate. These censored anchors are estimates with huge uncertainty, not stable ratings.

The clean internal summary is:

> **Provisional calibrated band: roughly 2500-2660 Elo against Stockfish UCI_Elo anchors, with a 3000-anchor point estimate of 2662.0 and a 95% interval of 2250.4-3073.5 over four games. Not an official or certified rating.**

### 7.5 PGN audit of the final 20-game run

The manifest's aggregate termination field records `other_terminations: {"unspecified": 4}` for every level, which would imply all 20 games ended without classification. A direct audit of the five PGN files contradicts that and shows the raw games are clean:

| Level PGN | Games | NEXUS W-D-L | Termination audit |
| --- | ---: | --- | --- |
| `stockfish-1320.pgn` | 4 | 4-0-0 | 4 checkmates |
| `stockfish-1800.pgn` | 4 | 3-0-1 | 4 checkmates |
| `stockfish-2200.pgn` | 4 | 4-0-0 | 4 checkmates |
| `stockfish-2500.pgn` | 4 | 2-0-2 | 4 checkmates |
| `stockfish-3000.pgn` | 4 | 0-1-3 | 1 threefold repetition + 3 checkmates |
| **Total** | **20** | **13-1-6** | **19 checkmates, 1 threefold repetition, 0 time forfeits** |

The raw per-level PGN fields include:
- starting color balance: two NEXUS White and two NEXUS Black per level;
- game durations from 8 to 35 seconds per game, consistent with 0.2 s/move;
- final comments such as `White mates`, `Black mates`, and `Draw by 3-fold repetition`.

Two implications follow. First, the performance result is based on real finished games with normal chess endings, not adjudications or time forfeits. Second, the manifest parser is defective: it failed to map PGN termination comments into the recorded categories. Formal reports in V6 must not rely on `other_terminations` until that parser is fixed and covered by tests.

A notable game-level observation from the 3000 level: in game 1, NEXUS (White) reached a reported evaluation of roughly +3.5 pawns around move 20-21, then the game entered a sequence of checks and ended by threefold repetition on move 31 with Stockfish showing 0.00. NEXUS's own annotation showed about +2.85 while repeating. The raw PGN is valid; the episode flags a conversion/repetition-handling weakness in a winning position, which is a concrete V6 search/tuning target. It also shows why Elo estimates from four games are unstable: one draw instead of a win from a +3.5 position changes the top-anchor score substantially.

### 7.6 Historical calibrated runs

For provenance, the earlier V5 runs explain why the current run supersedes them:

| Run ID (prefix) | Date | Binary SHA prefix | Levels and games | Results summary | Disposition |
| --- | --- | --- | --- | --- | --- |
| `869732db` | 2026-12-17 | `56c0e0e63701` | 1320, 1500, 1800, 2000, 2200, 2500; 10 games each (60) | 1320 10-0; 1500 10-0; 1800 9-0-1; 2000 8-0-2; 2200 8-1-1; 2500 4-6 (2429.6) | Early 60-game data; older binary; superseded |
| `73d903a0` | 2026-12-19 | `d1ac8527b8f2` | 1320, 1800, 2200, 2500; 4 games each (16) | 1320 4-0; 1800 4-0; 2200 3-1 (2390.8); 2500 1-3 (2309.2) | Session 6; superseded |
| `424b630e` | 2026-12-19 | `d1ac8527b8f2` | 1320, 1800, 2200, 2500; 4 games each (16) | 1320 4-0; 1800 4-0; 2200 4-0; 2500 3-1 (2690.8 [2353.3, 3028.4]) | Pre-Session-7 binary; superseded |
| `51ac3a5b` | 2026-12-19 | `d1ac8527b8f2` | 3000; 10 games | 0-0-10 | Invalid: full-strength Stockfish due wrapper bug |
| `7e43af7d` | 2026-12-19 | `d1ac8527b8f2` | 3000; 10 games | 0-0-10 | Invalid: full-strength Stockfish due wrapper bug |
| `cf2df50b` | 2026-12-19 | `31b8ce1a8513` | 1320, 1800, 2200, 2500, 3000; 4 games each (20) | 13-1-6 total; 3000 anchor 0-1-3 -> 2662.0 [2250.4, 3073.5] | **Current, final binary; authoritative for V5 closure** |

The historical runs are not evidence against the final result; they show how the ladder and wrapper matured. The 60-game early run reached 2429.6 at 2500 (4-6), consistent with a strength in the 2400s on that older binary. The later 16-game runs fluctuated between 2309 and 2691 at 2500, illustrating the variance of four-game samples. The invalid 3000 runs are retained only as negative-control history.

### 7.7 Version duel evidence: V5 vs V4 and V5 vs V3

The version duel harness runs candidate and baseline binaries through CuteChess at fixed movetime, balanced colors, using a sequential opening suite. Artifacts live under `experiments/version_duel/runs/`. The project acceptance rule is explicit in the reports: **all requested games complete and the candidate score's 95% Wilson lower bound above 50%**.

Authoritative 40-game duel (`cd914cc1bfd44208997d51c12d4b219c`):

| Property | Value |
| --- | --- |
| Candidate | `NEXUS V5`, path `build/nexus.exe`, SHA-256 `d1ac8527b8f29018140fa28530fe0e6c4be6743801d5bcc7a316d47bf178b7e8`, version 5.0.0 |
| Baseline | labeled `NEXUS 0.4.0 (V4)`, path `build/opponents/baseline-0.4.0-v4/nexus.exe`, SHA-256 `7c59be967840b59a74d61a8e4ca45c5f64b63ac8817f00be8384e0660aa6691e`; report metadata `version` field says `0.2.0` |
| Time control | 100 ms/move fixed |
| Hash entries | 65,536 |
| Games | 40 requested, 40 completed, 0 unfinished |
| Score | **+15 W, =22 D, -3 L; 65.0%** |
| Wilson 95% score interval | **[49.51%, 77.87%]** |
| Acceptance rule met? | **No — lower bound 49.51% is below 50%** |
| Termination audit (from report history) | 15 candidate wins by checkmate, 3 candidate losses by checkmate, 21 threefold-repetition draws, 1 insufficient-material draw; no unfinished/time-forfeit entries |
| Game duration | Started 10:49:33, updated 10:58:13 on 2026-12-19 |

Wilcoxon/win-rate interpretation: V5 scored two-thirds of the available points and lost only 3 of 40 games. That is a strong practical signal of improvement, especially because V4 is a mature baseline and the result is color-balanced across openings. Statistically, however, 40 games leave enough uncertainty that the 95% lower bound is 49.5%, just under the declared 50% threshold. Under the project's own rule, the correct conclusion is **"directionally positive, formal improvement not yet demonstrated."**

All completed duel runs observed at review time:

| Run ID (prefix) | Candidate | Baseline | Movetime | Games | W-D-L (candidate) | Score | Wilson 95% score interval | Acceptance rule met? |
| --- | --- | --- | ---: | ---: | --- | ---: | --- | --- |
| `781f3594` | V5 `d1ac...` | V4 | 100 ms | 10 | 4-6-0 | 70.0% | [39.7%, 89.2%] | No |
| `cd914cc1` | V5 `d1ac...` | V4 | 100 ms | 40 | 15-22-3 | 65.0% | [49.5%, 77.9%] | No |
| `e70fdcb8` | V5 `d1ac...` | V4 | 200 ms | 10 | 8-2-0 | 90.0% | [59.6%, 98.2%] | Yes |
| `89911461` | V5 `d1ac...` | V3 | 200 ms | 10 | 6-4-0 | 80.0% | [49.0%, 94.3%] | No |
| `0deda423` | earlier V5 `56c0...` | V3 | 200 ms | 10 | 4-5-1 | 65.0% | [35.4%, 86.3%] | No |
| `9602730c` | candidate metadata not re-audited here | n/a | 2 games | 2 | 1-1-0 | 75.0% | [19.8%, 97.3%] | No |
| `4d9bba01` | in progress at review time | n/a | n/a | 1 of 2 completed | 0-1-0 at snapshot | 0.50 partial | not applicable | Not complete |

Caveats on the duel table:

1. **The authoritative 40-game result used pre-Session-7 binary `d1ac8527b8f2`.** The final binary `31b8ce1a8513` has only calibrated ladder and evaluation calibration evidence, not a fresh V4 duel. Because Session 7 changed evaluation weights and added terms, the V4 duel result should be rerun on the final binary before external publication.
2. **Baseline identity metadata needs cleanup.** The stored baseline executable path and hash identify the V4 baseline, but the report's `baseline.version` field reads `0.2.0`. This does not change the games (the games were played against that binary hash), but it weakens auditability. V6 harness should record binary-reported UCI name/version alongside the filesystem label and fail on mismatch or require an explicit alias mapping.
3. **The 10-game V4 duels disagree strongly by time control (4-6-0 at 100 ms; 8-2-0 at 200 ms).** That is expected with small samples and time-dependent search behavior; it is another argument for larger sample sizes and pre-registered time controls.
4. **Acceptance rule is strict.** A single `e70fdcb8` run met the rule at 90% over 10 games, but 10 games has a wide interval even after a strong result. The 40-game run is the more credible sample and it does not meet the rule. The honest statement is "V5 likely stronger, formally unproven at rule."

### 7.8 What would justify a stronger claim

The next-version measurement gate should define success before running games:

| Claim to unlock | Minimum evidence gate | Interpretation rule |
| --- | --- | --- |
| "V5 final binary is stronger than V4" | Fresh SPRT or fixed match on `31b8ce1a...` vs V4, at least 100 games unless SPRT stops earlier; balanced colors/openings; PGN audit | Wilson lower bound >50% or SPRT H1 with pre-registered bounds; report score, interval, terminations |
| "V5 is about 2500-2600 calibrated Stockfish-band" | At least 20 games per anchor across 5 anchors, or 20-40 games per anchor with bounded intervals; fixed node or repeated runs; termination parser fixed | Report each anchor separately; no single number without interval; avoid averaging censored endpoints |
| "Official 2600 Elo" | External rating list or large multi-engine round robin with independent arbiter and certified time control | Out of scope for V6 unless product formally funds external testing |
| "V6 improves on V5" | Pre-registered SPRT between V5 final binary and V6 candidate with fixed opening book and time control | Standard SPRT bounds; publish all games and source hashes |

If the fresh 100-game final-binary duel fails to clear 50% lower bound, the decision should still not be "V5 failed"—the engineering work is still valid—but the strength-improvement claim must be deferred and the search/eval changes re-examined under controlled tests. This report recommends setting that gate explicitly rather than discovering it after another ambiguous 40-game run.

---

## 8. Known Issues, Technical Debt, and Measurement Gaps

### 8.1 Engine and search limitations

These are current technical limitations. Some are deliberate constraints for V5; others are candidates for V6 improvement.

| ID | Issue | Current behavior and impact | Recommended disposition |
| --- | --- | --- | --- |
| K1 | Timing/NPS sensitivity | Absolute NPS varies with laptop turbo/thermal state; cross-session NPS comparisons are unreliable | Always use interleaved same-session benchmarks; pin CPU governor or record frequency state for formal runs |
| K2 | Partial strength validation | Only short samples: 20 ladder games and 40-game duel; ladder terminations misclassified | Expand ladder and rerun final-binary duel with SPRT/large fixed match; fix PGN parser |
| K3 | PEXT/BMI2 portability | Fast path requires BMI2 (`NEXUS_NATIVE=ON`); portable ray-XOR fallback is slower; MSVC path lacks PEXT | Benchmark portable fallback; document expected speed loss; add CI build for `NEXUS_NATIVE=OFF` and MSVC if supported |
| K4 | Startup table cost | PEXT tables (~2.3 MB) initialized once before main; small fixed startup cost | Acceptable for normal use; measure startup latency; consider lazy init only if needed |
| K5 | Single-threaded search | No SMP/Lazy SMP; one thread only | Treat multi-threading as separate V6+ project with TT locking, thread pool, deterministic testing |
| K6 | Evaluation dominates cost | Material/PST/phase incremental, but mobility, pawns, king safety/threats etc. recomputed on uncached evals | Prioritize profile-guided incremental dynamic terms or NNUE; do not assume NPS gain without A/B |
| K7 | Staged move generation incomplete | Quiescence uses tactical-only generator; negamax still generates full legal list before searching | Implement staged legal generation carefully; validate with fixed-node output parity and perft/tests |
| K8 | Eval cache collisions | Direct-mapped-like small cache (~32K entries) can collide; disabling reduced NPS ~18% in one probe | Make size configurable; measure hit rate; avoid caching partial state without verification |
| K9 | Singular extensions off | Implemented but disabled by default; tested variant worsened calibration (MAE 236.3) | Revisit only with match evidence and held-out tuning |
| K10 | NNUE inherited, unvalidated | V4 model loads and passes quantized test; disabled by default; not benchmarked or match-tested with V5 search | Run NPS + match A/B; dataset provenance and new model only if justified |
| K11 | No book, tablebases, pondering, multi-PV | Not implemented; endgames rely on search/eval; openings start from startpos or external book | Use external book in matches; Syzygy only if product use case needs endgame accuracy; multi-PV for analysis UX |
| K12 | Basic time management | Move overhead default 30 ms; node-count clock checks; no sophisticated soft/hard allocation or instability handling | Profile under sudden-death and increment controls; implement proper time manager after match baseline |
| K13 | Winning conversion/repetition weakness | 3000-level game 1: +3.5 reported eval at move ~20, drew by threefold repetition on move 31 with score still +2.85 | Add conversion tests; evaluate repetition detection, contempt/draw scoring, and endgame conversion in V6 |
| K14 | UCI option syntax requirement | `setoption` requires `value` keyword; scripts missing it silently do not change options | Harden scripts; add UCI conformance tests for option commands and missing `value` handling |
| K15 | No official rating | Only provisional calibrated ladder evidence; no external evaluation | Keep internal-only labeling until measurement gate is complete |

### 8.2 Evidence and process gaps

| ID | Gap | Why it matters | Closure-handoff action |
| --- | --- | --- | --- |
| G1 | Dirty worktree, many untracked files | Exact source tree cannot be reconstructed from git alone; risk of lost or mismatched artifacts | Commit or archive a signed V5 snapshot; record SHA-256 manifest for source and binaries |
| G2 | Final binary speed not benchmarked | Headline 2.93x was measured before Session 7 eval changes | Rerun interleaved benchmark on `31b8ce1a...`; update performance log |
| G3 | Final binary not dueled vs V4 | 40-game duel used `d1ac8527...`, not final eval-tuned binary | Run >=100-game or SPRT duel on final binary |
| G4 | Ladder manifest termination classification wrong | Reports "unspecified" for all games even though PGNs show 19 checkmates and 1 repetition | Fix CuteChess/PGN parser mapping; add regression test; regenerate manifest summaries |
| G5 | Calibration has no held-out set | Tuning and reporting use same 390 positions; optimistic bias unknown | Split dev/validation or build independent second dataset; publish both |
| G6 | Search calibration uses fixed movetime | Records 225.1 earlier and 228.4 rerun; variance weakens exact claims | Add fixed-node/fixed-depth calibration mode; report variance across repetitions |
| G7 | Documentation drift | Multiple docs still state 5/5 tests, old Elo results, or "no Elo matches" | Closure documentation pass reconciles current-facing docs; add CI link/count check |
| G8 | Baseline metadata mismatch | V4 baseline binary's report metadata says version `0.2.0` despite V4 label/path | Add binary UCI identity probe and explicit alias registry in duel harness |
| G9 | No continuous integration | Builds, tests, calibration, and dashboard checks are manual | Add CI pipeline for build+CTest+perft smoke, Python compile, docs consistency, artifact schema validation |
| G10 | Large binary assets and duplicated tools | Stockfish/WASM/CuteChess assets are kept in V5 tree or referenced externally; large artifacts may be untracked | Separate source repo rules from artifact storage; record hashes and retention policy |
| G11 | Dashboard wrapper imports V4 backend read-only | V5 dashboard depends on files in `NEXUS-0.4.0-dev`; if that tree moves, dashboard breaks | Vendor a minimal V5 backend or pin immutable dependency path with checksum; document in handoff |
| G12 | Progress/task records written after work | Activity and progress timestamps were curated after sessions, not live telemetry | Keep as governance records, not as independent proof; derive metrics from artifacts in V6 |
| G13 | Version duel acceptance rule not met at 40 games | Strength-improvement claim not formally proven | Pre-register SPRT/fixed match and make result a V6 gate |
| G14 | Report and doc catalogue coupling | New docs require manual entry in `main.DOCS`; API docs list otherwise omits them | Generate docs catalogue from filesystem/front matter in V6 |

### 8.3 Documentation drift reconciliation

Before this closure report, the following documents contained statements that were true at an earlier point or superseded by later evidence:

| Document | Stale or partial statement | Authoritative V5 closure position | Closure action |
| --- | --- | --- | --- |
| `docs/TESTING.md` | "5/5 passing"; target table lists only five tests; strength harness says default ladder 1320-2500, 30 games/level | Final suite is 7/7 including `eval` and `uci`; default V5 ladder is 1320-3000; wrapper settings override game/level counts | Update counts, target table, and ladder/paths |
| `docs/RELEASE_REPORT.md` | 5/5 tests; "no Elo matches yet" in limitations; recommends first SPRT duel as next step | 7/7 tests; calibrated ladder and duels completed; closure report issued; remaining gap is larger audited match on final binary | Update verification, performance provenance, limitations, and next steps |
| `docs/BENCHMARK_RESULTS.md` | 5/5 tests; benchmark provenance not stated as pre-Session-7 | 7/7 tests; speed data collected before final eval retune; rerun required for final-binary publication | Update test count and add provenance caveat |
| `docs/V5_ARCHITECTURE.md` | Says test executables are five; says evaluation weights preserved from V4 so V5 semantics match; singular extensions listed as future work in some places | Seven test executables; final evaluation is Session 7 tuned derivative, early semantic parity historical; singular extensions implemented but disabled | Update counts and evaluation/status descriptions |
| `docs/KNOWN_ISSUES.md` | Strength validation described as ~2350 band and 40-game duel only; doesn't mention final run, termination parser, or conversion observation | Include final 3000-anchor result 2662.0 [2250.4, 3073.5], termination audit, conversion weakness, calibration bias | Rewrite strength item and add new known issues |
| `docs/ROADMAP.md` | Strength validation "in progress"; incremental eval and tactical movegen described as done, ordering in progress; no closure status | V5 closed; next-version roadmap in this report; larger match and final-binary evidence are V6 gates | Add closure banner and align next steps with Section 10 |
| `docs/DEVELOPMENT_LOG.md` | Session 7 records 50 ms search MAE 225.1, sign 92.1%; no closure session | Add closure/session 8 entry recording report, reconciliation, rerun MAE 228.4/92.4, final run audit, and closure status | Append Session 8 closure entry |
| `docs/CHANGELOG.md` | Session 7 validation values 225.1/92.1; no closure entry; Session 6 says default ladder 1320-2500 (historical) | Add V5 closure entry and note latest verification rerun values; historical entries remain labeled historical | Append closure section |
| `docs/PERFORMANCE_LOG.md` | Session 7 search MAE 225.1; no note of final rerun or termination audit | Append closure-verification note with 228.4/92.4 rerun, PGN audit, and final status | Append closure verification subsection |
| `README.md` | Layout says tests are "smoke, representation, move generation, search and NNUE tests"; measured status lacks V5 closure/report link | Mention seven tests and link closure report; clarify benchmark provenance | Update highlights/layout/docs link |
| `docs/V5_VISION.md` | Success criteria listed without closure outcome | Historical vision document; closure outcome is in this report | No rewrite needed; link report as outcome record |
| `docs/DECISION_LOG.md` | Entries stop at decision 13; closure and Session 7 decisions not logged | Add closure decision and final-binary evidence-gap decisions | Append decisions 14-16 |

Section 11 and Appendix H record the executed closure pass. The drift is normal for a fast-moving seven-session project, but it illustrates why documentation must be validated mechanically in the next version. A short markdown lint/consistency script that checks version strings, test counts, run IDs, and doc links would prevent most of it.

### 8.4 Calibration-specific debt

The evaluation calibration scripts are useful but analysis-grade, not release-grade. Specific improvements for V6:

- **Schema-versioned JSON output:** embed dataset hash, PGN hash, binary SHA, git commit, command line, parameters, counts, and metrics. V5 output is console text only, which is why this report has to quote terminal output rather than a signed artifact.
- **Deterministic search calibration:** add `--nodes` and `--depth` modes; fixed-depth or fixed-node search gives repeatable scores.
- **Held-out dataset:** split into tuning and validation sets, and include positions from balanced games between similar-strength engines.
- **Statistical uncertainty:** report bootstrap confidence intervals for MAE/bias and sign agreement; compare paired differences on the same positions.
- **Annotation provenance:** record Stockfish version, UCI options, depth/time, and whether labels came from live annotation or separate analysis.
- **Scale calibration:** fit a linear or monotonic mapping between NEXUS and Stockfish scores and inspect residuals; the persistent -333 cp static bias suggests a scale/offset issue worth understanding.
- **Automated regression thresholds:** e.g., fail if static MAE worsens by >5 cp or search MAE by >5 cp on fixed-node run.

### 8.5 Dashboard and release hygiene gaps

The dashboard integration now works, but several engineering details should be cleaned up in the handoff:

- `scripts/dashboard_duel_v5.py` imports backend code from the frozen `NEXUS-0.4.0-dev` tree. This was deliberate to avoid touching V4, but it is a fragile cross-tree dependency. Vendor the minimal backend into V5/V6 or pin it as an immutable submodule/artifact.
- Frontend source was patched to remove the 3000-as-full-strength sentinel and rebuild production assets. The generated `dist/` bundle should be archived or built reproducibly in CI.
- Docs catalogue is a hard-coded Python list in the wrapper. Adding this report requires a manual entry; V6 should derive docs from front matter or a generated manifest.
- Progress JSON files (`tasks.json`, `status.json`, `activity.json`) are curated records, not live telemetry. Keep them synchronized during closure, and treat raw logs/artifacts as authoritative for evidence.
- Repo has one initial commit and many untracked deliverables. A tagged snapshot or release archive is essential before handoff. The report cannot replace version control.

---

## 9. Risk Register and Decision Matrix

### 9.1 Risk register

Scores: Likelihood (L) and Impact (I) are qualitative: Low, Medium, High. The "Residual after mitigation" column assumes the recommended conditional closure and V6 gates are executed.

| ID | Risk | L | I | Mitigation | Residual after mitigation |
| --- | --- | --- | --- | --- | --- |
| R1 | "2662 Elo" is quoted externally as a certified rating | Medium | High | Internal-only labeling; report states provisional band; C1/C3; no marketing use until gate | Low |
| R2 | Strength improvement over V4 is claimed from 40 games but not reproduced on final binary | High | Medium | C2: fresh >=100-game or SPRT duel on `31b8ce1a...`; publish complete PGNs | Low-medium |
| R3 | PGN termination parser produces wrong manifests, undermining audits | High (already occurred) | Medium | Fix parser, add tests, regenerate summaries from raw PGNs; treat raw PGNs as source of truth | Low |
| R4 | Small-sample ladder estimates mislead roadmap prioritization | High | Medium | Expand to 20+ games/anchor, report intervals, avoid censored anchors in averages | Medium (inherent uncertainty remains) |
| R5 | Tuned evaluation overfits 390-position training set | Medium | Medium | Held-out validation set, independent PGNs, fixed-node calibration, compare to V4/V5 match outcomes | Low-medium |
| R6 | Residual eval bias distorts search thresholds and pruning decisions | High (observed -333 static / -194 search bias) | Medium | Scale/offset calibration; tune thresholds jointly; NNUE A/B; held-out tests | Medium |
| R7 | Performance headline uses pre-Session-7 binary while final binary differs | Medium | Low | Rerun interleaved benchmark on final binary; report both with provenance | Low |
| R8 | Dirty repository / untracked artifacts prevent exact reconstruction | High | High | Freeze source+artifact archive with SHA-256 manifest; commit/tag before V6 changes | Low if executed |
| R9 | Dashboard cross-tree dependency breaks if V4 tree moves | Low-medium | Medium | Vendor or pin backend dependency; document in handoff | Low |
| R10 | Weak portability path (no BMI2) underperforms on non-reference hardware | Medium | Medium | Benchmark `NEXUS_NATIVE=OFF`; document requirements; add CI build/test | Medium |
| R11 | Scope creep in V6 (NNUE + SMP + Syzygy + book simultaneously) delays evidence and introduces regressions | Medium | High | Phase gates; one major variable per experiment; measurement-first roadmap | Low-medium |
| R12 | Regression introduced by V6 changes because tests are not exhaustive | Medium | High | Randomized movegen cross-check, fixed-node search parity tests, perft suite, SPRT gate | Medium |
| R13 | Winning-position conversion/repetition weakness costs Elo points | Medium | Medium | Dedicated conversion tests and tuning; review repetition/draw scoring; inspect 3000 game 1 | Medium |
| R14 | Data leakage or sensitive files accidentally committed with artifacts | Low | Medium | Release hygiene checklist; ignore large/generated files; scan archive before publishing | Low |

### 9.2 Decision options

| Option | Description | Pros | Cons | Verdict |
| --- | --- | --- | --- | --- |
| **A. Conditional closure + V6 measurement gate** | Close V5 5.0.0 as internal baseline; no external Elo claim; make C1-C4 first V6 tasks | Preserves momentum; acknowledges real engineering success; keeps evidence honest; measurement scale is affordable (20-game ladder took ~6.5 minutes) | Requires discipline to rerun matches and fix parser before marketing; leaves some ambiguity for a short period | **Recommended** |
| B. Hold V5 open until all strength evidence is complete | Do not declare closure; run larger matches/parser fixes inside V5 | Maximizes completeness before closure; single-team focus | Delays handoff and V6 planning; risks V5 tree accumulating more changes; closure criteria become moving target | Viable fallback if executives need a publishable rating immediately |
| C. Close V5 with public "2600 Elo" branding | Treat 2662 point estimate as release claim | Simple headline | Statistically indefensible: 4 games, interval 2250-3074, UCI_Elo not certified, final binary not dueled; violates V5 vision "no unverified Elo claims" | **Not recommended** |
| D. Continue V5 feature development | Add NNUE/SMP/search tuning under V5 rather than starting V6 | Avoids version transition overhead | Blurs baseline; dirty worktree and documentation drift worsen; no clean reference for next experiments | Not recommended |

### 9.3 Weighted decision matrix

Scores 1 (poor) to 5 (excellent). Weights reflect executive priorities for an internal engineering program preparing a release decision.

| Criterion | Weight | A Conditional closure | B Hold V5 | C Public 2600 claim | D Continue V5 features |
| --- | ---: | ---: | ---: | ---: | ---: |
| Engineering evidence / correctness retained | 20% | 5 | 5 | 4 | 4 |
| Strength evidence integrity | 25% | 4 | 5 | 1 | 3 |
| Risk of misleading stakeholders | 20% | 4 | 4 | 1 | 3 |
| Speed to next-version learning | 20% | 5 | 2 | 5 | 2 |
| Governance / documentation clarity | 15% | 4 | 4 | 2 | 2 |
| **Weighted score (out of 5)** | **100%** | **4.40** | **4.35** | **2.30** | **2.85** |

Option A and Option B are close on score; the difference is strategic timing. Option A is recommended because the next step for every material open question is the same: fresh measurement on the final binary and fixed parser. Those can be V6 Phase 0 work with explicit gates, rather than blocking closure of a baseline whose engineering criteria are already met. If leadership requires an external rating announcement as part of closure, Option B becomes the appropriate choice until the gates pass.

### 9.4 Decision triggers and reversal conditions

The recommendation should be reconsidered if any of these occur:

- The fresh final-binary duel shows V5 scoring below 50% or substantially worse than the 40-game result, suggesting Session 7 tuning harmed strength.
- Expanded ladder shows top-anchor score collapsing below the earlier 12.5% across 20+ games, indicating the 2662 estimate was optimistic/unsupported.
- Termination audit reveals hidden time forfeits or rule issues rather than only a manifest classification bug.
- Critical correctness regression is discovered in perft/tests after closure labeling.
- Organization decides to fund external certification or a public release package; then evidence and packaging requirements increase beyond this report's gates.

None of these reversal conditions is currently observed in the available evidence. They are guardrails to prevent closure from becoming an excuse to stop measuring.

---

## 10. Recommendations and Next-Version Roadmap

### 10.1 Guiding principles for the next version

1. **Freeze the baseline first.** No V6 source change begins before the V5 final binary and source tree are archived with a checksum manifest. A moving baseline makes every comparison unverifiable.
2. **Measure the artifact you ship.** Evidence must identify the binary SHA. Do not mix benchmark or duel results from earlier binaries with claims about the final build.
3. **Games decide strength; calibration guides tuning; NPS explains speed.** Do not substitute one for another.
4. **Pre-register match rules.** Decide game count, time control, opening book, colors, opponent settings, Elo estimation, and acceptance criteria before running. Record all games, not only favorable subsets.
5. **One major change per experiment where possible.** If NNUE, eval terms, and search pruning all change at once, a strength result cannot attribute cause. Use A/B builds and SPRT.
6. **Treat raw artifacts as authoritative.** Summaries and dashboards are views. PGNs, JSON manifests, and logs with hashes are evidence.
7. **Keep the frozen trees frozen.** V3/V4 remain read-only references; V6 should be an independent tree or a clean branch with explicit migration.

### 10.2 Immediate handoff actions (first 14 days)

| # | Action | Owner (suggested) | Deliverable | Acceptance criterion |
| ---: | --- | --- | --- | --- |
| H1 | Freeze V5 source and artifacts | Engineering lead | Git commit/tag or archive plus SHA-256 manifest of source, binary, docs, key run artifacts | Fresh engineer can rebuild or retrieve exact binary from manifest |
| H2 | Fix PGN termination classifier | Benchmark owner | Parser patch + unit tests against synthetic and real PGNs | Re-generated final run manifest reports 19 checkmates/1 repetition/0 forfeits correctly |
| H3 | Rerun interleaved speed benchmark on final binary | Performance owner | `benchmarks/v5_baseline_final.json` + log | Same method (1 s, 2 runs/cell, interleaved), binary SHA `31b8ce1a...` recorded |
| H4 | Run final-binary V4 duel to gate | Strength owner | Match report + PGNs under `experiments/version_duel/runs/` | >=100 games or SPRT; candidate SHA `31b8ce1a...`; baseline identity verified; termination audited |
| H5 | Expand calibrated ladder | Strength owner | 20+ games per anchor (or staged 10-game waves) with audited manifests | 5 anchors, balanced colors, bounded/clearly labeled censored intervals, PGN parser fixed |
| H6 | Add held-out calibration validation | Research lead | Split manifest + second PGN or curated set + JSON output | Reported metrics on held-out set; variance across >=3 repetitions for fixed-node search |
| H7 | Reconcile current-facing docs and add consistency check | Documentation owner | Updated README/TESTING/RELEASE_REPORT/KNOWN_ISSUES/ROADMAP/logs + script | No stale test counts/old Elo claims in current-facing docs; script exits non-zero on drift |
| H8 | Archive dashboard dependency plan | Platform/dashboard owner | Vendored or pinned backend + docs catalogue generation note | Dashboard works without editing files in `NEXUS-0.4.0-dev`; new report appears in `/api/docs` |

The compute cost of H3-H5 is modest. The completed 20-game ladder at 0.2 s/move took 6 minutes 34 seconds wall clock (12:07:04 to 12:13:38). A 100-game ladder or duel at 0.2-0.1 s/move should be feasible in well under an hour on the same machine, excluding analysis. The bottleneck is disciplined process, not compute budget.

### 10.3 Proposed next-version phases

The next version number and codename are not decided in this report. The roadmap below is version-agnostic and should be mapped to V6 or the chosen name after product approval. V5 `VERSION` stays `5.0.0`.

#### Phase 0 — Evidence hygiene and baseline freeze (Weeks 1-2)

**Goal:** Make the V5 evidence auditable and establish clean V6 starting line.

Deliverables:
- V5 source/artifact archive with SHA-256 manifest and tagged snapshot.
- Fixed termination parser and regenerated ladder manifest.
- Final-binary speed benchmark and V4 duel run.
- Held-out calibration split and fixed-node calibration mode.
- Documentation consistency check in CI (or local pre-commit if CI unavailable).

**Exit gate:** All H1-H6 artifacts exist; final-binary SHA is recorded in every report; no unclassified PGN terminations in new runs.

#### Phase 1 — Strength validation and measurement platform (Weeks 2-6)

**Goal:** Answer the "2600" and "stronger than V4" questions with publishable precision.

Deliverables:
- Calibrated ladder expanded to at least 20 games per anchor across 1320-3000 (possibly 1500/2000 intermediate anchors), with per-anchor Wilson/Elo intervals and clear labels for censored endpoints.
- Fresh V5-final vs V4 duel (>=100 games or SPRT) with verified binary identities.
- Reusable match harness that records candidate/baseline UCI identity, hash, time control, opening book hash, complete PGNs, termination counts, and JSON schema version.
- A strength report that states precisely what is and is not demonstrated.

**Exit gate:** V5-final vs V4 Wilson lower bound >50% or SPRT H1; ladder intervals are bounded or explicitly censored with 20+ games/anchor; claims reviewed against V5 Vision's "no unverified Elo claims" rule.

#### Phase 2 — Evaluation quality and NNUE decision (Weeks 4-10)

**Goal:** Reduce the large residual calibration bias and decide whether NNUE becomes a first-class path.

Experiments, in order:
1. **Scale/offset calibration:** fit a piecewise or linear mapping from NEXUS static/search score to Stockfish labels; inspect bias by game phase, material balance, and position type. If a simple calibration reduces bias, test its effect on match strength, not just MAE.
2. **Threshold alignment:** re-tune futility, RFP, razoring, aspiration width, and eval cache interactions after any eval scale change. Use fixed-node A/B and SPRT.
3. **Feature attribution:** ablate blocked-pawn and pawn-threat terms on held-out data; avoid keeping changes solely because they improved training MAE.
4. **NNUE A/B:** benchmark NPS and depth with `UseNNUE=false` vs `true` on the same positions; run interleaved matches at fixed time and fixed nodes; even if NPS drops, match outcome decides. Validate model provenance and checksum.
5. **Dynamic-term incrementalization:** profile current eval; investigate incremental mobility/pawn/king-safety state. Do not attempt a broad rewrite without profiling evidence.

**Exit gate:** Documented decision: either handcrafted eval remains default with measured refinements, or NNUE is adopted as an opt-in/experimental mode with clear evidence; no default change without match support.

#### Phase 3 — Search, time management, and conversion (Weeks 6-14)

**Goal:** Convert speed and evaluation into playing strength and fix visible game-level weaknesses.

Candidates:
- Repetition and winning-conversion review, motivated by the 3000-level game 1 draw from a +3.5 evaluation. Add targeted endgame/winning-position tests and inspect repetition handling.
- Time management: replace basic clock checks with proper allocation for fixed-movetime, sudden death, and increment; test with CuteChess time controls used in real events.
- Search parameter tuning: LMR table, aspiration windows, null-move/RFP/futility margins, history aging, TT replacement policy; each with fixed-node correctness checks and match validation.
- Staged negamax move generation if profiling shows move generation overhead after eval improvements.
- Optional singular extensions retest only after eval scale is settled.

**Exit gate:** Each accepted change has before/after fixed-node parity (where applicable), calibration/held-out check, and match evidence; rejected experiments are logged.

#### Phase 4 — Engineering hardening and optional long-term features (Weeks 10-16+)

- Randomized movegen cross-check against an independent oracle and expanded perft fuzzing.
- Soak/stability tests, UCI conformance suite, error handling, portable build benchmark (`NEXUS_NATIVE=OFF`), MSVC path assessment.
- Reproducible release packaging with checksums and docs manifest.
- Only if strength and quality gates are met: multi-threading (Lazy SMP with TT locking), Syzygy tablebases, opening book, pondering, multi-PV as separately approved features.

**Exit gate:** Release candidate builds reproducibly, passes expanded tests, has documented strength evidence against V5 baseline, and has a clear scope statement.

### 10.4 90-day milestone view

| Window | Milestone | Evidence/decision produced |
| --- | --- | --- |
| Days 0-14 | Baseline frozen, evidence repairs underway | Archive hash; fixed parser; final-binary speed rerun; documentation reconciliation |
| Days 15-30 | Publishable V5-final measurements | V4 duel result; expanded ladder phase 1; calibration held-out report; go/no-go on strength claim |
| Days 31-60 | Evaluation/NNUE decision | Scale/offset analysis; NNUE A/B match and NPS; chosen default evaluator; first V6 search/eval experiments |
| Days 61-90 | V6 candidate gate 1 | V6 vs V5 SPRT result; conversion/time-management improvements; updated risk register and release plan |

### 10.5 What to stop, start, and continue

**Stop:**
- Using full-strength Stockfish as an Elo anchor or citing the 0-10 runs as meaningful Elo data.
- Citing 225.1 cp or 2662.0 Elo without provenance, interval, and sample-size caveat.
- Manually curating docs without a consistency check.
- Relying on untracked files as the only copy of critical evidence.
- Combining benchmark results from different binaries in one headline without labeling.

**Start:**
- Archiving every artifact with binary SHA, run ID, command line, and schema version.
- Running final-binary evidence gates before any external claim.
- Using held-out calibration sets and fixed-node/fixed-depth comparisons.
- Testing termination parsing and match metadata with automated tests.
- Reviewing game-level losses/draws for systematic weaknesses (conversion, repetition, time management).

**Continue:**
- Interleaved benchmarking for speed claims.
- Correctness-first regression discipline (perft, CTest, fixed-node parity).
- Recording rejected experiments and decisions.
- Honest limitation reporting in release and executive documents.
- Read-only treatment of frozen V3/V4 trees.

---

## 11. V5 Closure, Governance, and Handoff

### 11.1 Closure declaration

**V5 is recommended for closure as an internal engineering baseline, version 5.0.0, on 2026-12-19.** The closure is conditional on the evidence caveats and V6 gate actions described in this report. V5's engineering success criteria are met; its external-strength claims are provisional and must not be published as certified.

Closure status summary:

| Dimension | Status | Evidence |
| --- | --- | --- |
| Build | Complete | Release build GCC 14.2.0, binary SHA-256 recorded |
| Tests | Complete | 7/7 CTest passing |
| Perft | Complete | 6/6 standard positions match published counts |
| Speed | Complete for V5 development baseline | 2.93x V4 average NPS, interleaved; final-binary rerun open |
| Evaluation tuning | Complete for V5 | Static 340.8 MAE; search 225-228 MAE; held-out set open |
| Strength validation | Partial; continues as V6 gate | Final ladder 20 games; 40-game duel pre-Session-7 binary; larger audited matches open |
| Dashboard | Complete for V5 content | Version/progress/docs/activity/ratings integration verified; report catalogue needs restart check |
| Documentation | Complete with closure reconciliation | This dossier plus updated current-facing docs and progress records |
| Version control | Not complete | Dirty tree with untracked deliverables; archive/tag action H1 |

### 11.2 Versioning and naming policy

- `VERSION` remains `5.0.0`. No bump to 6.0.0 is authorized by this report.
- "V5" / "5.0.0" refers to the baseline documented here.
- The next version number, codename, and release scope require separate product approval after reviewing this dossier.
- External communications may say "NEXUS V5 is a faster, correctness-verified internal baseline with provisional calibrated strength estimates." They should not say "NEXUS V5 is 2662 Elo" or "officially 2600+."
- If a public release is later desired, the evidence gates in Section 7.8 and Phase 1 must pass first, and release packaging must satisfy H1-H8.

### 11.3 Artifact custody and record retention

Minimum V5 archive should include:

1. Source snapshot: all tracked and untracked source, CMake files, tests, scripts, docs, progress files, frontend source, and package manifests; plus git commit hash of baseline, with an explicit note of uncommitted diff.
2. Binary artifact: `build/nexus.exe` with SHA-256 `31b8ce1a851337f0cde73d7ec53003cc9a432148cc0e5a730029bd46676fa198`.
3. Test outputs: CTest log from Release build (7/7), perft log.
4. Benchmark data: `benchmarks/v5_baseline_comparison.json`, `v5_session5_ab.json`, `benchmark_run.json`, `perft_results.txt`.
5. Calibration scripts and recorded console outputs (or future JSON outputs); PGN used for labels and its hash.
6. Strength artifacts: `experiments/elo_rating/runs/cf2df50b.../manifest.json` and all PGNs; historical runs retained; `experiments/version_duel/runs/cd914cc1.../report.json` and `games.pgn`; invalid full-strength run log retained as negative control.
7. Dashboard assets: `dashboard/frontend/dist/` built bundle, wrapper script, progress JSONs.
8. This closure report and updated docs.

Retention recommendation: keep V5 archive immutable for the life of V6 development and at least through any external release decision. Large binary/JS assets should live in a managed artifact store or clearly marked archive location, not only in an untracked local worktree.

### 11.4 Progress and dashboard closure records

At V5 closure the governance records under `progress/` should reflect:

- `progress/tasks.json`: add completed closure/report task `P3-05` ("Document V5 closure and 2600-Elo evidence dossier") with source this report and verification word/page estimate, dashboard API, and CTest. Keep phase 3 complete; status remains complete.
- `progress/status.json`: update test message to note latest verification rerun (static MAE 340.8; search rerun 228.4/92.4% with earlier 225.1/92.1% recorded), final ladder result, closure report path, and warnings (no certified Elo; short sample; termination parser audit).
- `progress/activity.json`: append Session 8 / closure activity entry with report path, audit findings, and closure decision.
- `scripts/dashboard_duel_v5.py`: add `{"slug": "version-5-2600-elo", "title": "V5 closure & 2600-Elo evidence", "group": "Project", "file": "VERSION_5_2600_ELO.md"}` (or equivalent) to `main.DOCS`, bringing docs count to 17.
- Restart/reload dashboard and verify `/api/docs` lists 17 docs, `/api/docs/version-5-2600-elo` serves the report, `/api/overview` still reports `5.0.0`, and `/api/ratings/current` returns run `cf2df50b...`.
- Activity count remains consistent (8 existing entries before closure; 9 after closure entry). If UI or API cache requires process restart, record new PID in handoff notes.

These actions do not change engine source or binary. Only documentation and dashboard metadata are touched.

### 11.5 Handoff checklist

| Item | Status at report authoring | Owner/next action |
| --- | --- | --- |
| V5 closure report written (>20 pages equivalent) | Complete | Engineering/documentation lead; verify count via script |
| Report added to dashboard docs catalogue | Closure pass | Dashboard owner; restart and verify API |
| Progress tasks/status/activity updated | Closure pass | Engineering lead; verify JSON parses |
| Current-facing docs reconciled for 7/7 tests and final Elo results | Closure pass | Documentation owner; review Appendix H |
| Git snapshot/tag or archive with hash manifest | Open | Engineering lead; H1 |
| Final-binary speed benchmark rerun | Open | Performance owner; H3 |
| Fresh final-binary V4 duel >=100 games/SPRT | Open | Strength owner; H4 |
| Expanded calibrated ladder >=20 games/anchor | Open | Strength owner; H5 |
| Termination parser fix and tests | Open | Benchmark owner; H2 |
| Held-out calibration validation + fixed-node mode | Open | Research lead; H6 |
| CI for build/test/docs/artifacts | Open | Platform owner; H7/Phase 4 |
| Decision sign-off recorded | This dossier | Executive sponsor |

### 11.6 Decision record and sign-off

**Recommended motion:**

> Approve closure of NEXUS V5 version 5.0.0 as an internal, correctness-verified engineering baseline; approve the issuance of this closure and 2600-Elo evidence report; prohibit external Elo marketing claims until the evidence gates are met; and authorize V6 discovery and Phase 0-1 execution under conditions C1-C4.

| Role | Decision | Name/signature | Date |
| --- | --- | --- | --- |
| Executive sponsor | Approve / Approve with conditions / Hold / Reject |  |  |
| Engineering lead | Approve / Approve with conditions / Hold / Reject |  |  |
| Product lead | Approve / Approve with conditions / Hold / Reject |  |  |
| Research/strength lead | Approve / Approve with conditions / Hold / Reject |  |  |

**Approval conditions (repeat for emphasis):**

1. V5 is labeled internal baseline; no certified Elo claim.
2. Final-binary V4 duel and expanded ladder are executed as the first V6 evidence gate.
3. PGN termination classification is fixed and audited before any external report.
4. V5 source and artifacts are archived with hashes.

**If approval is not granted:** The fallback is Option B (hold V5 open until C2/C3 evidence is complete) or Option D (continue V5 feature work), both of which require explicit acceptance of the risks in Section 9. Option C should not be approved because it conflicts with the project's documented "no unverified Elo claims" principle.

---

## 12. Appendices

### Appendix A — Glossary

| Term | Definition in this report |
| --- | --- |
| BMI2 / PEXT | x86 instruction set feature and bit-extraction instruction used to index fast sliding-attack tables |
| CTest | CMake test runner; V5 registers seven test executables |
| CuteChess CLI | Command-line match runner used for ladders and duels |
| Eval cache | Direct-mapped cache of static evaluation results in search |
| LegalContext | Precomputed checkers, pins, check-evasion mask, and related state used to filter legal moves |
| LMR / LMP | Late move reductions / late move pruning: search reductions applied after ordering thresholds |
| MAE | Mean absolute error; average absolute difference in centipawns between engine scores and Stockfish labels |
| NNUE | Efficiently updatable neural network evaluation; optional path inherited from V4 |
| NPS | Nodes per second, a search throughput measure |
| Perft | Recursive legal move generation node count used to verify movegen correctness |
| PST | Piece-square table used in handcrafted evaluation |
| PV / PVS | Principal variation / Principal variation search (alpha-beta optimization) |
| SEE | Static exchange evaluation; estimates capture sequence material outcome |
| SPRT | Sequential Probability Ratio Test; sequential match stopping rule with error bounds |
| UCI | Universal Chess Interface; protocol for engine communication |
| `UCI_LimitStrength` / `UCI_Elo` | Stockfish options that weaken its play to a calibrated Elo setting; not an external certification |
| Wilson interval | Binomial proportion confidence interval used for score-rate uncertainty before Elo transformation |

### Appendix B — Final calibrated ladder run detail

Run `cf2df50b49174f3e9aeba6e77e527649`; schema `nexus-cutechess-elo-series-v1`; status `completed`; phase `completed`; created 2026-12-19T12:07:04+03:00; updated 2026-12-19T12:13:38+03:00.

Engine and opponent metadata:
- NEXUS: `NEXUS 5.0.0`, path `build\nexus.exe`, SHA-256 `31b8ce1a851337f0cde73d7ec53003cc9a432148cc0e5a730029bd46676fa198`, threads 1.
- Stockfish: `Stockfish.js 19.0.2 full single-threaded`, UCI name `Stockfish 19 WASM`, JS SHA-256 `e0e7d840d43fdd3070ff90390573dc75f89ff36798ac94b9daf1e5a83343fd08`, WASM SHA-256 `991bede2f253ebb08ff01ccf48270f4b9c8e66b12d5bd5f8d6f52eb3e3b3a740`, Node path `C:\Program Files\nodejs\node.exe`, threads 1, hash 16 MB.
- CuteChess 1.5.1, path `tools\cutechess\cutechess-1.5.1-win64\cutechess-cli.exe`.
- Settings: opponent Elo levels `[1320, 1800, 2200, 2500, 3000]`; games per level 4; total rated games 20; time control `0.2 seconds per move, fixed`; time margin 1000 ms; concurrent games 1; color balance 2 White / 2 Black per level; opening suite `benchmarks/openings.json` sequential PGN book; NEXUS hash entries 65,536.
- Stockfish options recorded: `UCI_LimitStrength=true`, `UCI_Elo` per opponent level, `Threads=1`, `Hash=16`.
- Smoke test: passed; 2 games requested/completed; 0 wins, 2 draws, 0 losses; total plies 4; one White/one Black; time forfeits 0; `other_terminations: {"adjudication": 2}` (smoke preflight only, not rated ladder).

Per-level manifest details:

| Field | 1320 | 1800 | 2200 | 2500 | 3000 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Games completed | 4 | 4 | 4 | 4 | 4 |
| NEXUS wins | 4 | 3 | 4 | 2 | 0 |
| Draws | 0 | 0 | 0 | 0 | 1 |
| NEXUS losses | 0 | 1 | 0 | 2 | 3 |
| NEXUS White games / Black games | 2 / 2 | 2 / 2 | 2 / 2 | 2 / 2 | 2 / 2 |
| Time forfeits | 0 | 0 | 0 | 0 | 0 |
| Score rate | 1.0 | 0.75 | 1.0 | 0.5 | 0.125 |
| Score points | 4.0 | 3.0 | 4.0 | 2.0 | 0.5 |
| Estimated Elo | unbounded | 1990.8 | unbounded | 2500.0 | 2662.0 |
| Elo 95% interval | [1327.0, +inf) | [1653.3, 2328.4] | [2207.0, +inf) | [2198.7, 2801.3] | [2250.4, 3073.5] |
| Wilson score 95% | [0.510109, 1.0] | [0.300642, 0.954413] | [0.510109, 1.0] | [0.150039, 0.849961] | [0.013191, 0.604227] |
| Total plies | 234 | 395 | 408 | 444 | 499 |
| PGN | `stockfish-1320.pgn` | `stockfish-1800.pgn` | `stockfish-2200.pgn` | `stockfish-2500.pgn` | `stockfish-3000.pgn` |
| Manifest termination field | unspecified 4 | unspecified 4 | unspecified 4 | unspecified 4 | unspecified 4 |
| Audited PGN terminations | 4 checkmates | 4 checkmates | 4 checkmates | 4 checkmates | 1 repetition, 3 checkmates |

Confidence method as recorded: Wilson 95% score interval transformed with the standard Elo expected-score formula; an endpoint of 0% or 100% is unbounded.

Per-level PGN game details (from direct inspection):

| Level | Game | Colors (White–Black) | Result | Opening | Plies | Duration | Ending |
| ---: | ---: | --- | --- | --- | ---: | --- | --- |
| 1320 | 1 | NEXUS–Stockfish | 1-0 | Reti | 55 | 00:00:10 | White mates |
| 1320 | 2 | Stockfish–NEXUS | 0-1 (NEXUS wins as Black) | Ponziani | 44 | 00:00:08 | Black mates |
| 1320 | 3 | NEXUS–Stockfish | 1-0 | Queen's Gambit declined | 53 | 00:00:09 | White mates |
| 1320 | 4 | Stockfish–NEXUS | 0-1 (NEXUS wins as Black) | English Opening | 82 | 00:00:15 | Black mates |
| 1800 | 1 | NEXUS–Stockfish | 1-0 | Dunst (Sleipner, Heinrichsen) Opening | 73 | 00:00:14 | White mates |
| 1800 | 2 | Stockfish–NEXUS | 0-1 (NEXUS wins as Black) | Giuoco Piano | 146 | 00:00:28 | Black mates |
| 1800 | 3 | NEXUS–Stockfish | 0-1 | Queen's Gambit declined | 122 | 00:00:23 | Black mates |
| 1800 | 4 | Stockfish–NEXUS | 0-1 (NEXUS wins as Black) | English Opening | 54 | 00:00:09 | Black mates |
| 2200 | 1 | NEXUS–Stockfish | 1-0 | Dunst (Sleipner, Heinrichsen) Opening | 91 | 00:00:18 | White mates |
| 2200 | 2 | Stockfish–NEXUS | 0-1 (NEXUS wins as Black) | Ruy Lopez | 176 | 00:00:34 | Black mates |
| 2200 | 3 | NEXUS–Stockfish | 1-0 | Queen's Gambit declined | 55 | 00:00:10 | White mates |
| 2200 | 4 | Stockfish–NEXUS | 0-1 (NEXUS wins as Black) | English Opening | 86 | 00:00:16 | Black mates |
| 2500 | 1 | NEXUS–Stockfish | 1-0 | Reti Opening | 93 | 00:00:18 | White mates |
| 2500 | 2 | Stockfish–NEXUS | 1-0 (Stockfish wins) | Dresden Opening | 135 | 00:00:25 | White mates |
| 2500 | 3 | NEXUS–Stockfish | 1-0 | Queen's Gambit declined | 61 | 00:00:11 | White mates |
| 2500 | 4 | Stockfish–NEXUS | 1-0 (Stockfish wins) | English | 155 | 00:00:30 | White mates |
| 3000 | 1 | NEXUS–Stockfish | 1/2-1/2 | Dunst (Sleipner, Heinrichsen) Opening | 61 | 00:00:12 | Draw by 3-fold repetition |
| 3000 | 2 | Stockfish–NEXUS | 1-0 (Stockfish wins) | Scotch | 127 | 00:00:24 | White mates |
| 3000 | 3 | NEXUS–Stockfish | 0-1 | Queen's Gambit declined | 178 | 00:00:35 | Black mates |
| 3000 | 4 | Stockfish–NEXUS | 1-0 (Stockfish wins) | English Opening | 133 | 00:00:25 | White mates |

Note: the result field is always White–Black; when NEXUS is Black, a 0-1 result is a NEXUS win. This table and the PGN audit are the authoritative game-level record; the manifest `other_terminations` values are a known classification bug.

### Appendix C — Historical strength runs and duel detail

Calibrated ladder history (all status completed):

| Run ID | Date/time (created) | Binary SHA prefix | Levels / games per level | W-D-L by level | Notes |
| --- | --- | --- | --- | --- | --- |
| `869732db` | 2026-12-17T13:40:03+03:00 | `56c0e0e63701` | 1320,1500,1800,2000,2200,2500 / 10 | 10-0-0; 10-0-0; 9-0-1; 8-0-2; 8-1-1; 4-0-6 | 60 games; 2500 estimate 2429.6; early binary |
| `73d903a0` | 2026-12-19T10:40:46+03:00 | `d1ac8527b8f2` | 1320,1800,2200,2500 / 4 | 4-0-0; 4-0-0; 3-0-1; 1-0-3 | 2200 estimate 2390.8; 2500 estimate 2309.2; Session 6 |
| `424b630e` | 2026-12-19T11:03:40+03:00 | `d1ac8527b8f2` | 1320,1800,2200,2500 / 4 | 4-0-0; 4-0-0; 4-0-0; 3-0-1 | 2500 estimate 2690.8 [2353.3, 3028.4]; pre-Session-7 |
| `51ac3a5b` | 2026-12-19T01:07:54+03:00 | `d1ac8527b8f2` | 3000 / 10 | 0-0-10 | Invalid: full-strength Stockfish because options stripped |
| `7e43af7d` | 2026-12-19T01:12:29+03:00 | `d1ac8527b8f2` | 3000 / 10 | 0-0-10 | Invalid: same wrapper issue |
| `cf2df50b` | 2026-12-19T12:07:04+03:00 | `31b8ce1a8513` | 1320,1800,2200,2500,3000 / 4 | 4-0-0; 3-0-1; 4-0-0; 2-0-2; 0-1-3 | Current final-binary run; 3000 estimate 2662.0 [2250.4, 3073.5] |

Full-strength negative control:
- Path: `experiments/max_stockfish_v5/runs/fullstrength-10g-20261219/`.
- Files: `full-strength-10g.log` (4,690 bytes), `full-strength-10g.pgn` (25,392 bytes), `opening-suite.pgn` (647 bytes).
- Result: 0 wins, 0 draws, 10 losses; all games ended by checkmate (5 White mates, 5 Black mates); duration/log confirms `DrawRatio: 0.0%`; Elo `-inf +/- nan`.
- Interpretation: expected negative control; proves full-strength Stockfish at 0.2 s/move is far beyond V5 and confirms why calibrated `UCI_LimitStrength` ladder is necessary.

Version duel run details:
- `781f3594...`: V5 `d1ac8527b8f2` vs V4, 10 games, 100 ms/move, W-D-L 4-6-0, score 70%, Wilson [0.3968, 0.8922], acceptance false.
- `cd914cc1...`: V5 `d1ac8527b8f2` vs V4, 40 games, 100 ms/move, W-D-L 15-22-3, score 65%, Wilson [0.4951, 0.7787], acceptance false. This is the authoritative V5-vs-V4 duel at review time. Termination history: 15 candidate wins by checkmate, 3 baseline wins by checkmate, 21 draws by threefold repetition, 1 draw by insufficient material.
- `e70fdcb8...`: V5 `d1ac8527b8f2` vs V4, 10 games, 200 ms/move, W-D-L 8-2-0, score 90%, Wilson [0.5958, 0.9821], acceptance true (small sample).
- `89911461...`: V5 `d1ac8527b8f2` vs V3, 10 games, 200 ms/move, W-D-L 6-4-0, score 80%, Wilson [0.4902, 0.9433], acceptance false.
- `0deda423...`: earlier V5 `56c0e0e63701` vs V3, 10 games, 200 ms/move, W-D-L 4-5-1, score 65%, Wilson [0.3537, 0.8631], acceptance false.
- `9602730c...`: 2 games, 1-1-0, score 75%, Wilson [0.1979, 0.9733], acceptance false.
- `4d9bba01...`: still `running` at audit snapshot (1 of 2 games completed, 0-1-0 at snapshot), not used in evidence. A running/incomplete run must not be summarized as a result.

Baseline identity note for duel reports: candidate label `NEXUS V5`, version `5.0.0`, SHA-256 `d1ac8527b8f29018140fa28530fe0e6c4be6743801d5bcc7a316d47bf178b7e8`; baseline label `NEXUS 0.4.0 (V4)`, path `build/opponents/baseline-0.4.0-v4/nexus.exe`, SHA-256 `7c59be967840b59a74d61a8e4ca45c5f64b63ac8817f00be8384e0660aa6691e`, metadata version `0.2.0`. The hash/path is what identifies the binary; the metadata version mismatch should be fixed in the harness.

### Appendix D — Calibration methodology and formulas

#### D.1 Label extraction rules

From `eval_calibration.py`:
- Parse PGN comments with regex `^([+-]?M?\d+(?:\.\d+)?)/(\d+)\s+([0-9.]+)s` when reading a node comment.
- Label positions only when it is Stockfish's side to move and the comment has a numeric (not mate) score.
- Convert pawn units to centipawns: `score_cp = round(float(score_text) * 100)`.
- Quiet flag: played move is not a capture (`not board.is_capture(move)`) and after pushing the move, the opponent is not in check (`not gives_check`). Thus "quiet" means the move itself was non-capturing and did not give check.
- Store game number, ply before the move, FEN before the move, Stockfish cp score, SAN move, quiet flag.
- Subsets: all; quiet; balanced `abs(sf) <= 100`; clear `abs(sf) >= 100`.

#### D.2 Static and search measurement

Static:
- Feed all FENs to `build/nexus.exe --eval-batch` via stdin; each output row is 14 integers mapped to columns `mat, pst, mob, pawn, ksafe, katt, bish, rook, coord, threat, space, end, tempo, TOTAL`.
- Use `TOTAL` as prediction for total evaluation.
- Material-only diagnostic uses `mat + tempo + 30` (the +30 is the fixed bias correction; earlier script bug omitted it, fixed in Session 7).
- `evaluate()` returns `TOTAL`; the static evaluation is deterministic.

Search:
- Start one persistent `build/nexus.exe --uci` process.
- For each FEN, send `position fen <fen>` and `go movetime 50` (unless overridden).
- Parse the last `info ... score cp <n>` or `score mate <n>` line before `bestmove`. Mate mapping: mate n>0 -> `30000 - n`; mate n<0 -> `-30000 - n` (as implemented).
- Predictions are search returns at fixed time; repeated runs vary with hardware timing.

Metric definitions:
- Error `e_i = pred_i - sf_i`.
- MAE = (1/n) * sum |e_i|.
- Median AE = median(|e_i|).
- RMSE = sqrt((1/n) * sum e_i^2).
- Bias = (1/n) * sum e_i.
- Within 100 / 200 = fraction of |e_i| <= 100 / 200 cp.
- Pearson r between predictions and SF labels.
- Clear MAE = mean |e_i| over positions with |sf_i| >= 100.
- Sign agreement = fraction of clear positions where sign(pred_i) == sign(sf_i); sign errors count = number disagreeing out of clear_n.

#### D.3 Observed calibration outputs

Static final run (deterministic):
- all total: n=390 MAE=340.8 median=305.0 RMSE=464.8 bias=-333.3 <=100=20.0% <=200=33.8% r=0.682 |SF|>=100: MAE=416.6 sign=78.0% sign_err=64/291
- all material-only: n=390 MAE=378.9 median=329.0 RMSE=517.7 bias=-371.0 <=100=21.3% <=200=31.5% r=0.577 |SF|>=100: MAE=478.9 sign=80.1% sign_err=58/291
- quiet total: n=288 MAE=296.5 median=271.5 RMSE=415.6 bias=-287.8 <=100=24.0% <=200=39.2% r=0.716 |SF|>=100: MAE=372.0 sign=82.1% sign_err=38/212
- quiet material-only: n=288 MAE=325.7 median=291.0 RMSE=458.8 bias=-315.4 <=100=26.0% <=200=37.8% r=0.640 |SF|>=100: MAE=422.3 sign=83.5% sign_err=35/212
- balanced total: n=99 MAE=118.1 median=69.0 RMSE=168.5 bias=-107.3 <=100=56.6% <=200=76.8% r=-0.148
- balanced material-only: n=99 MAE=85.2 median=40.0 RMSE=130.3 bias=-54.3 <=100=71.7% <=200=82.8% r=-0.037

Search final verification rerun (2026-12-19, binary `31b8ce1a...`, 50 ms):
- all: n=390 MAE=228.4 median=194.5 RMSE=322.0 bias=-194.4 <=100=30.5% <=200=50.8% clear_MAE=283.0 sign=92.4%
- quiet: n=288 MAE=226.8 median=188.0 RMSE=330.7 bias=-207.5 <=100=32.6% <=200=51.7% clear_MAE=285.7 sign=92.9%
- balanced: n=99 MAE=67.7 median=59.0 RMSE=81.0 bias=-50.2 <=100=79.8% <=200=100.0%

Session 7 recorded search values (preserved for comparison): all MAE 225.1, quiet MAE 223.1, balanced MAE 61.1, clear_MAE 280.9, sign 92.1%; baseline recorded 235.0 MAE, 92.8% sign. The small rerun shift is attributed to time-limited search timing; see G6.

Worst static errors recorded (all): G1 ply 95 Kf5 SF +4693 NEXUS +1171 err -3522; G9 ply 91 Rxh8 SF +3235 NEXUS +629 err -2606; G2 ply 72 Ng5 SF +1669 NEXUS +130 err -1539; G1 ply 37 Rxc4 SF +655 NEXUS -578 err -1233; G7 ply 93 exd3 SF +890 NEXUS -314 err -1204.

#### D.4 Calibration command runbook

```powershell
$py = 'C:\Users\Administrator\Desktop\NEXUS\NEXUS-0.4.0-dev\.venv\Scripts\python.exe'

# Static calibration (390 positions; deterministic)
& $py scripts\eval_calibration.py --worst 5

# 50 ms search calibration (one persistent UCI process)
& $py scripts\search_calibration.py --movetime 50

# Optional subsets / options
& $py scripts\search_calibration.py --movetime 50 --limit 100
& $py scripts\search_calibration.py --movetime 50 --option "UseSingularExtensions=true"
```

Reproducibility caveat: output is currently console-only; no versioned JSON artifact exists. The values above are copied from the verified run outputs of 2026-12-19. Adding JSON emission is H6.

### Appendix E — Evidence artifact map

| Artifact | Path | Identifier / hash | Used for |
| --- | --- | --- | --- |
| Final engine binary | `build\nexus.exe` | SHA-256 `31b8ce1a851337f0cde73d7ec53003cc9a432148cc0e5a730029bd46676fa198` | Final ladder, calibration reruns |
| Pre-Session-7 V5 binary | `build` history / `nexus_v5_before_eval` family | SHA-256 `d1ac8527b8f29018140fa28530fe0e6c4be6743801d5bcc7a316d47bf178b7e8` | Duels, earlier ladders, full-strength negative runs |
| Early V5 binary | historical build | SHA prefix `56c0e0e63701` | 60-game ladder, early V3 duel |
| Version file | `VERSION` | `5.0.0` | Version identity |
| Git baseline | `.git` | commit `6fedd2a` | Source origin |
| Build/test artifacts | `build\nexus_*.exe` (7 test binaries) | Built from worktree | CTest 7/7 |
| Speed comparison | `benchmarks\v5_baseline_comparison.json` | raw JSON | NPS/depth table |
| Session 5 A/B | `benchmarks\v5_session5_ab.json` | raw JSON | Eval/search A/B |
| Search option harness | `benchmarks\benchmark_run.json` | raw JSON | Option behavior harness |
| Perft results | `benchmarks\perft_results.txt` | text log | Six standard perft counts/NPS |
| Final ladder manifest | `experiments\elo_rating\runs\cf2df50b49174f3e9aeba6e77e527649\manifest.json` | run ID `cf2df50b...` | Level scores, Elo, intervals, metadata |
| Final ladder PGNs | same run dir `stockfish-{1320,1800,2200,2500,3000}.pgn` | raw PGNs | Termination audit, game details |
| Historical ladder manifests | `experiments\elo_rating\runs\{869732db,73d903a0,424b630e,51ac3a5b,7e43af7d,...}` | run IDs | Historical context; invalid runs labeled |
| 40-game duel report | `experiments\version_duel\runs\cd914cc1bfd44208997d51c12d4b219c\report.json` | run ID `cd914cc1...` | V5 vs V4 result, history, acceptance flag |
| 40-game duel PGNs | same run dir `games.pgn` | raw PGNs | Termination audit |
| Full-strength negative control | `experiments\max_stockfish_v5\runs\fullstrength-10g-20261219\full-strength-10g.log` and `.pgn` | 0-10 all checkmates | Negative control and calibration label source |
| Calibration scripts | `scripts\eval_calibration.py`, `scripts\search_calibration.py` | Python sources | Methodology and reruns |
| Dashboard wrapper | `scripts\dashboard_duel_v5.py` | Python source | V5 API/docs/rating wiring |
| Progress records | `progress\tasks.json`, `status.json`, `activity.json` | JSON | Governance timestamps and status |
| Stockfish.js assets | `stockfish\stockfish-19-single.js`, `.wasm` | sha256 JS `e0e7d840...`, WASM `991bede2...` | Opponent identity |
| Closure report | `docs\VERSION_5_2600_ELO.md` | this file | Decision dossier |

### Appendix F — Source and documentation inventory

Core engine files at review time (size in bytes):

| File | Bytes | Role |
| --- | ---: | --- |
| `engine/chess/attacks.hpp` | 11,495 | Attack tables, PEXT/ray sliding attacks |
| `engine/chess/bitboard.hpp` | 976 | Bitboard helper types/operations |
| `engine/chess/eval.hpp` | 20,089 | Handcrafted evaluation, tuned weights, structural terms |
| `engine/chess/eval_tables.hpp` | 6,515 | Shared PST/material/phase tables |
| `engine/chess/move.hpp` | 3,619 | Move encoding/helpers |
| `engine/chess/movegen.hpp` | 24,079 | Pseudo-legal/legal/tactical generation |
| `engine/chess/nnue.hpp` | 4,297 | Optional NNUE evaluator |
| `engine/chess/position.hpp` | 28,110 | Board, mailbox, undo, incremental eval state |
| `engine/chess/search.hpp` | 33,917 | Search, PV, TT, qsearch, pruning, ordering |
| `engine/chess/types.hpp` | 2,447 | Basic types/enums |
| `engine/chess/uci.hpp` | 9,099 | UCI protocol/options |
| `engine/chess/zobrist.hpp` | 1,825 | Zobrist hashing |
| `engine/main.cpp` | 4,194 | Entry point and developer CLI |

Test files:
- `tests/smoke_test.cpp` (367 bytes)
- `tests/representation_test.cpp` (24,036 bytes)
- `tests/movegen_test.cpp` (5,926 bytes)
- `tests/search_test.cpp` (6,816 bytes)
- `tests/eval_test.cpp` (4,204 bytes)
- `tests/nnue_test.cpp` (2,093 bytes)
- `tests/uci_test.cpp` (1,028 bytes)
- `tests/README.md` (153 bytes)

Documentation inventory before this report (16 docs): `BENCHMARK_RESULTS.md`, `CHANGELOG.md`, `DATA_PIPELINE.md`, `DECISION_LOG.md`, `DEVELOPMENT_LOG.md`, `EVALUATION.md`, `KNOWN_ISSUES.md`, `NNUE_RESEARCH.md`, `PERFORMANCE_LOG.md`, `RELEASE_REPORT.md`, `ROADMAP.md`, `SEARCH_ALGORITHMS.md`, `TESTING.md`, `V5_ARCHITECTURE.md`, `V5_BASELINE_AUDIT.md`, `V5_VISION.md`. After this report: 17 docs, all mapped to dashboard API if catalogue update succeeds.

### Appendix G — Reproduction runbook

```powershell
# 1. Build
Set-Location C:\Users\Administrator\Desktop\NEXUS\NEXUS-V5
$env:Path = "C:\msys64\ucrt64\bin;$env:Path"
cmake --build --preset windows-gcc-release

# 2. Tests (Release)
ctest --output-on-failure -C Release --test-dir build

# 3. Perft spot checks
.\build\nexus.exe --perft 5
.\build\nexus.exe --perft 5 "8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1"

# 4. Calibration
$py = 'C:\Users\Administrator\Desktop\NEXUS\NEXUS-0.4.0-dev\.venv\Scripts\python.exe'
& $py scripts\eval_calibration.py --worst 5
& $py scripts\search_calibration.py --movetime 50

# 5. Dashboard (existing server on port 8010)
& $py scripts\dashboard_duel_v5.py

# 6. Verify V5 API (server running)
Invoke-RestMethod http://127.0.0.1:8010/api/overview | ConvertTo-Json -Depth 4
Invoke-RestMethod http://127.0.0.1:8010/api/ratings/current | ConvertTo-Json -Depth 4
Invoke-RestMethod http://127.0.0.1:8010/api/docs/version-5-2600-elo
```

PowerShell 5.1 caution: here-string bash heredocs (`<<`) are not supported. Use Python `-c` or write temporary `.py` files for multi-line Python analysis. Quoting regex and JSON from PowerShell is error-prone; prefer small scripts under `scripts/` for repeatable queries.

### Appendix H — Documentation reconciliation log

The closure pass updated current-facing docs to the following authoritative state. Historical entries remain for chronology but are labeled/disambiguated where needed.

| Document | Before closure | After closure |
| --- | --- | --- |
| `README.md` | Layout listed five test areas; no closure link | Lists seven CTest targets; links closure report and notes provisional strength evidence |
| `docs/TESTING.md` | 5/5 tests; five-target table; default ladder 1320-2500/30 games | 7/7 tests; seven-target table; default V5 ladder 1320-3000 with env overrides; notes full-strength negative control |
| `docs/RELEASE_REPORT.md` | 5/5 tests; "no Elo matches yet"; recommends first duel | 7/7 tests; calibrated ladder/duel evidence; closure report link; final-binary evidence gaps listed |
| `docs/BENCHMARK_RESULTS.md` | 5/5 tests; no provenance warning about pre-Session-7 | 7/7 tests; footnote that headline speed run predates final eval retune and final-binary rerun is open |
| `docs/V5_ARCHITECTURE.md` | Five test executables; evaluation weights preserved from V4; singular extensions future | Seven test executables; Session 7 tuned weights; incremental eval state; singular extensions implemented/disabled; updated build artifacts |
| `docs/KNOWN_ISSUES.md` | ~2350 band only; 40-game duel; old limitations | Final 3000-anchor results incl. 3000/2662 [2250-3074]; termination parser bug; conversion/repetition; calibration bias; final-binary gaps |
| `docs/ROADMAP.md` | V5 items in progress; no closure state | Closure banner; authoritative V6 phases and gates per Section 10 |
| `docs/DEVELOPMENT_LOG.md` | Ended at Session 7 with 225.1/92.1 | Added Session 8 closure entry with rerun 228.4/92.4, PGN audit, report, closure decision |
| `docs/CHANGELOG.md` | Ended at Session 7; no closure entry | Added "V5 closure" section with final evidence, report, docs reconciliation |
| `docs/PERFORMANCE_LOG.md` | Ended at Session 7 | Added closure verification note: static rerun, search rerun range, PGN audit, final-binary rerun caveat |
| `docs/DECISION_LOG.md` | Ended at decision 13 | Added closure decision, final-binary evidence gate, provisional strength labeling decisions |
| `progress/tasks.json` | 10 tasks, phase 3 complete, no closure task | Added completed closure/report task `P3-05`; phase/status remains complete |
| `progress/status.json` | Session 7 metrics 225.1/92.1; pre-closure warnings | Updated with closure report, latest rerun 228.4/92.4, PGN audit, provisional rating warning |
| `progress/activity.json` | 8 entries through final ladder run | Added Session 8 closure entry with report and audit outcome |
| `scripts/dashboard_duel_v5.py` | 16 docs in catalogue | 17 docs incl. `version-5-2600-elo`; API verification recorded |

### Appendix I — Open questions for leadership

| # | Question | Default recommendation if no further direction |
| ---: | --- | --- |
| Q1 | What is the next version number and codename? | Keep `VERSION` at 5.0.0 until V6 planning formally chooses 6.0.0 |
| Q2 | Is a public Elo claim or external rating submission required this quarter? | No; treat strength claims as provisional and fund Phase 1 games first |
| Q3 | Which time controls matter most for product/use? | Benchmark 0.1 s, 0.2 s, 1 s/move plus sudden-death/increment if user-facing |
| Q4 | Is NNUE strategic or optional? | Optional experiment in Phase 2; keep handcrafted default unless A/B match wins |
| Q5 | Which hardware must be supported? | Reference x86 BMI2 laptop plus portable fallback; add CI for `NEXUS_NATIVE=OFF` |
| Q6 | Who owns CI and artifact archiving? | Engineering lead assigns platform owner in Week 1 |
| Q7 | Is external rating certification in scope? | Out of scope unless separately funded; would require independent arbiter/round robin |
| Q8 | What is the acceptable evidence threshold for "stronger than V4"? | 100+ game final-binary match with Wilson lower bound >50% or pre-registered SPRT H1 |

### Appendix J — Final decision checklist

Use this checklist in the approval meeting:

- [ ] Acknowledge V5 5.0.0 is an internal engineering baseline, not a certified rating.
- [ ] Approve closure conditional on C1-C4 (internal labeling, final-binary V4 duel, expanded audited ladder, documentation/artifact reconciliation).
- [ ] Authorize `VERSION` to remain `5.0.0`; no automatic bump.
- [ ] Assign owners and dates for H1-H8 immediate handoff actions.
- [ ] Approve Phase 0 and Phase 1 as the first work of the next version.
- [ ] Confirm no external "2600 Elo" / "official rating" communication until the evidence gate in Section 7.8 passes.
- [ ] Record the decision and conditions in the decision log and progress records.

---

*End of report. This document is the authoritative V5 closure and strength-evidence dossier as of 2026-12-19. Raw PGNs, manifests, scripts, benchmark JSON, source, and test outputs remain the primary evidence behind its summaries.*




