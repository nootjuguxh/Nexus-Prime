# Benchmark Results

## Search throughput

Method: UCI `go movetime 1000`, two runs per engine/position cell, engines
interleaved in one session on the i5-8265U laptop. Data:
`benchmarks/v5_baseline_comparison.json`.

| Engine | startpos | kiwipete | midgame | Avg NPS | Max depth (s/k/m) |
| --- | ---: | ---: | ---: | ---: | --- |
| NEXUS-0.2.0-V3 | 726,693 | 679,925 | 812,621 | 739,746 | 9 / 6 / 10 |
| NEXUS-0.3.0-V3 | 732,742 | 647,920 | 646,200 | 675,621 | 12 / 8 / 11 |
| NEXUS-0.4.0 | 561,372 | 415,106 | 518,410 | 498,296 | 12 / 9 / 11 |
| NEXUS V5 | 1,570,816 | 1,441,792 | 1,371,648 | 1,461,419 | 14 / 11 / 13 |

Positions:

- startpos: `rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1`
- kiwipete: `r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1`
- midgame: `r1bq1rk1/pp2bppp/2n1pn2/3p4/3P4/2N1PN2/PP3PPP/R1BQKB1R w KQ - 0 1`

Caveats: no Elo claim; laptop turbo/thermal state affects absolute NPS; depth is
the last completed iteration within the wall-clock budget and depends on the
path taken. The headline run predates the final Session 7 evaluation retune; a
final-binary rerun on SHA-256 `31b8ce1a...` is required before external
publication.

## Perft correctness and speed

Data: `benchmarks/perft_results.txt`. Expected values are the standard published
perft positions.

| Position | Depth | Expected | Engine | Result | NPS |
| --- | ---: | ---: | ---: | --- | ---: |
| startpos | 5 | 4,865,609 | 4,865,609 | pass | 71.4M |
| kiwipete | 4 | 4,085,603 | 4,085,603 | pass | 80.2M |
| position3 | 5 | 674,624 | 674,624 | pass | 57.9M |
| position4 | 4 | 422,333 | 422,333 | pass | 72.5M |
| position5 | 4 | 2,103,487 | 2,103,487 | pass | 59.8M |
| position6 | 4 | 3,894,594 | 3,894,594 | pass | 69.3M |

## Search option benchmark harness

`benchmarks/run_benchmark.py --nodes 50000` writes
`benchmarks/benchmark_run.json`. It exercises search switches (PVS, null move,
LMR, eval cache, singular extensions, MVV-LVA, TT sizes) on startpos, mate-in-one
and hanging-queen at a fixed node budget. This is a functional/behavioral
harness, not an Elo measurement.

## Unit tests

`ctest --output-on-failure -C Release --test-dir build`: 7/7 passing (smoke,
representation, movegen, search, nnue, eval, uci).
