# Performance Log

All timings are on the i5-8265U reference laptop. Timing varies with turbo state
and thermal load, so only measurements from the same run should be compared
directly. Search commands use `go movetime 1000` unless noted.

## Baseline audit (earlier run, prior to V5 edits)

| Engine | startpos NPS | kiwipete NPS | midgame NPS |
| --- | ---: | ---: | ---: |
| NEXUS-0.4.0 | ~160,156 | ~143,952 | ~192,127 |
| NEXUS-0.3.0 | ~283,255 | ~293,444 | ~335,201 |
| NEXUS-0.2.0 | ~345,396 | ~329,728 | ~285,626 |

These numbers are retained for history; the same V4 binary measured 415K-561K
later under different load conditions, showing that cross-session comparisons
are unreliable.

## Incremental milestones (during V5 development)

| Milestone | Observation |
| --- | --- |
| V4 baseline, fresh run | ~230K NPS on the three-position probe |
| V5 initial (mailbox, legal context, PV arrays) | ~454K-567K NPS |
| Add `-march=native` (POPCNT/BMI2) | ~1.13M-1.49M NPS; eval microbench ~2.9M/s |
| Evaluation rewrite (precomputed tables, popcount passes) | Search ~1.3M-1.57M NPS; eval microbench ~5.7M/s |
| PEXT attack tables | Perft rose from ~49M to ~55M+ NPS; tests faster; eval chunks ~2x faster |
| Fixed EP check-evasion bug | Correctness restored; no material speed change |
| Qsearch no-SEE ordering experiment | Observed lower NPS/efficiency; reverted |

Because CPU state drifted during the session, the final interleaved comparison
below is the authoritative speed dataset.

## Final interleaved comparison (1 s, two runs per cell)

Raw file: `benchmarks/v5_baseline_comparison.json`.

| Engine | startpos NPS | kiwipete NPS | midgame NPS | Average |
| --- | ---: | ---: | ---: | ---: |
| NEXUS-0.2.0-V3 | 726,693 | 679,925 | 812,621 | 739,746 |
| NEXUS-0.3.0-V3 | 732,742 | 647,920 | 646,200 | 675,621 |
| NEXUS-0.4.0 | 561,372 | 415,106 | 518,410 | 498,296 |
| **NEXUS V5** | **1,570,816** | **1,441,792** | **1,371,648** | **1,461,419** |

Average speedup versus V4: **2.93x**. Average speedup versus V3: **2.16x**.
Maximum completed depths at 1 s:

| Engine | startpos / kiwipete / midgame |
| --- | --- |
| NEXUS-0.4.0 | 12 / 9 / 11 |
| NEXUS-0.3.0-V3 | 12 / 8 / 11 |
| NEXUS V5 | 14 / 11 / 13 |

## Perft throughput (V5, `--perft`)

| Position | Depth | Nodes | NPS |
| --- | ---: | ---: | ---: |
| startpos | 5 | 4,865,609 | 71.4M |
| kiwipete | 4 | 4,085,603 | 80.2M |
| position3 | 5 | 674,624 | 57.9M |
| position4 | 4 | 422,333 | 72.5M |
| position5 | 4 | 2,103,487 | 59.8M |
| position6 | 4 | 3,894,594 | 69.3M |

## Microbenchmarks

- `--eval-bench 1000000` (development profiler, midgame FEN): ~176 ns/eval,
  about 5.7M evaluations/s. This loop is sensitive to compiler scheduling and
  CPU state; treat it as an internal A/B indicator rather than a headline.
- Full CTest suite: 5/5 passing in about 0.6-1.0 s in release builds.

## Session 5 - Incremental evaluation and search A/B

These comparisons are against the binary saved immediately before the session's
incremental-evaluation work (`nexus_v5_before_eval.exe`); only the same interleaved
run should be compared.

- Evaluation microbenchmark (`--eval-bench 5000000`, four alternating runs per
  binary, midgame FEN): pre-session **2,972,555 eval/s** vs current
  **4,115,419 eval/s** (**+38.4%**). The reference laptop was noisy, so treat the
  percentage as directional.
- Search fixed-node A/B (`go depth 64 nodes 500000`, six alternating runs per
  position) produced identical depth/score/PV/node results on startpos,
  kiwipete and midgame. NPS was highly variable: median deltas were -0.6% /
  +25.0% / -9.0% respectively. Raw data: `benchmarks/v5_session5_ab.json`.
- Longer paired runs (`nodes 3000000`, two alternating pairs per position) gave
  average NPS deltas of +10.7% (startpos), -6.6% (kiwipete) and +10.5%
  (midgame), with identical search output. The mixed sign reflects load/thermal
  noise rather than a functional change; rerun under quieter conditions before
  treating this as a final speedup number.
- Eval parity: current `--eval-batch` output matched the pre-incremental
  evaluator on the sampled FEN corpus (123 output lines from 124 FEN inputs).

## Session 6 - Strength validation (calibrated opponents)

Opponent: Stockfish 19.0.2 WASM via Node, `UCI_LimitStrength=true` with the
listed `UCI_Elo`, 0.2 s/move fixed, single thread, 16 MB hash. Run
`73d903a065004cf2a8a392a590a3331a` (`NEXUS_RATING_LEVELS=1320,1800,2200,2500`,
`NEXUS_RATING_GAMES=4`, color-balanced):

| Stockfish UCI_Elo | NEXUS W | D | L | Score | Elo estimate |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1320 | 4 | 0 | 0 | 1.00 | unbounded |
| 1800 | 4 | 0 | 0 | 1.00 | unbounded |
| 2200 | 3 | 0 | 1 | 0.75 | 2390.8 |
| 2500 | 1 | 0 | 3 | 0.25 | 2309.2 |

The earlier 0-10 "Stockfish 3000" run (`7e43af7de23f40b68ece5c0a997d80d4`) had
`UCI_LimitStrength` disabled and therefore faced full-strength Stockfish. It is
retained as history but superseded as the current run and is not an Elo
measurement.

Version duel vs NEXUS 0.4.0 (V4), 100 ms/move, sequential 4-opening suite:

| Games | W | D | L | Score | Wilson 95% score interval | Acceptance rule |
| ---: | ---: | ---: | ---: | ---: | --- | --- |
| 10 | 4 | 6 | 0 | 70% | [39.7%, 89.2%] | not met |
| 40 | 15 | 22 | 3 | 65% | [49.5%, 77.9%] | not yet met |

V5 led both duels and did not lose a game in the 10-game set; the 40-game
Wilson lower bound is 49.5%, just below the 50% acceptance threshold, so a
larger sample is required before claiming a statistically demonstrated Elo gain.

## Session 7 - Calibrated ladder including 3000

Run `cf2df50b49174f3e9aeba6e77e527649` (0.2 s/move, 4 games per level,
Stockfish.js 19.0.2 with `UCI_LimitStrength=true`):

| Stockfish UCI_Elo | NEXUS W | D | L | Score | Elo estimate | 95% Elo interval |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1320 | 4 | 0 | 0 | 1.00 | unbounded above | 1327.0-+inf |
| 1800 | 3 | 0 | 1 | 0.75 | 1990.8 | 1653.3-2328.4 |
| 2200 | 4 | 0 | 0 | 1.00 | unbounded above | 2207.0-+inf |
| 2500 | 2 | 0 | 2 | 0.50 | 2500.0 | 2198.7-2801.3 |
| 3000 | 0 | 1 | 3 | 0.125 | 2662.0 | 2250.4-3073.5 |

The 3000 level scored 0-1-3, giving a 2662.0 Elo point estimate with a wide
2250.4-3073.5 interval. With only four games per level these are short samples,
not an official rating; the 1320 and 2200 levels scored 100% and therefore have
unbounded upper estimates. Run `424b630e8901459f96bc95ffc84c702b` is the earlier
four-level series on the pre-session-7 binary.

## Session 8 - Closure verification and PGN audit

- Re-ran static calibration on final binary `31b8ce1a...`: deterministic output
  matched Session 7 (all MAE 340.8, quiet 296.5, balanced 118.1, sign 78.0%).
  The 50 ms search rerun recorded all MAE 228.4 (Session 7: 225.1), quiet 226.8,
  balanced 67.7, clear MAE 283.0, sign 92.4% (Session 7: 92.1%). The small
  difference is attributed to fixed-movetime scheduling variance; report both.
- Audited final ladder PGNs: 20/20 games, 19 checkmates and 1 threefold draw
  (3000 game 1), 0 time forfeits. Manifest `other_terminations` reports
  `unspecified` for all levels and is inaccurate; raw PGNs authoritative.
- Evidence provenance: headline speed benchmark predates Session 7 eval retune;
  40-game V5-vs-V4 duel used pre-Session-7 binary `d1ac8527...`. A final-binary
  interleaved speed rerun and fresh >=100-game or SPRT V4 duel are V6 Phase 0
  gates (closure dossier `docs/VERSION_5_2600_ELO.md`).
- Conversion observation from 3000 game 1: NEXUS reached ~+3.5 reported eval
  around move 20-21, then drew by threefold repetition on move 31 while showing
  +2.85; logged as a V6 conversion/repetition weakness.
