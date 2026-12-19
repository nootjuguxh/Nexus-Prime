# V5 Baseline Audit

## Trees inspected

- `C:\Users\Administrator\Desktop\NEXUS\Nexus Engine` - 0.3.0 reference.
- `C:\Users\Administrator\Desktop\NEXUS\NEXUS-0.3.0-STABLE` - stable 0.3.0.
- `C:\Users\Administrator\Desktop\NEXUS\NEXUS-0.4.0-dev` - 0.4.0 development
  tree containing releases, benchmarks, docs, datasets, NNUE model and baseline
  binaries.

None of these trees were modified.

## V4 source observations

- `Position` stores 12 piece bitboards plus combined boards, but every
  `set_piece`/`remove_piece` recomputes combined boards and piece lookup used a
  12-way bitboard chain.
- Slider attacks in `attacks.hpp` were computed by linear loops per direction.
- Legal move generation made/unmade every pseudo-legal move and tested check,
  repeating work for each move.
- Search allocated `std::vector<Move>` principal-variation objects per node.
- Static evaluation recomputed attack/mobility and pawn information from scratch
  with many popcounts and per-term loops.
- V3 and V4 shared `position.hpp`, `movegen.hpp` and `nnue.hpp`; `main.cpp`,
  `eval.hpp`, `search.hpp` and `search_test.cpp` differed.

## Baseline binaries

- V4: `NEXUS-0.4.0-dev\releases\nexus-0.4.0-20261216-223600\nexus.exe`
- V3: `NEXUS-0.4.0-dev\build\baseline-0.3.0-v3\nexus.exe`
- V2: `NEXUS-0.4.0-dev\build\baseline-0.2.0-v3\nexus.exe`

## Baseline measurements

An earlier audit run (before V5 source edits, different machine load state)
recorded roughly 160K, 144K and 192K NPS for V4 on startpos, kiwipete and the
midgame position at `go movetime 1000`.

A fresh side-by-side run made for V5 (two runs per cell, interleaved engines)
recorded higher absolute numbers, showing the laptop's timing sensitivity:

| Engine | startpos | kiwipete | midgame | Max depth (1 s) |
| --- | ---: | ---: | ---: | --- |
| NEXUS-0.2.0-V3 | 726,693 | 679,925 | 812,621 | 9 / 6 / 10 |
| NEXUS-0.3.0-V3 | 732,742 | 647,920 | 646,200 | 12 / 8 / 11 |
| NEXUS-0.4.0 | 561,372 | 415,106 | 518,410 | 12 / 9 / 11 |
| NEXUS V5 | 1,570,816 | 1,441,792 | 1,371,648 | 14 / 11 / 13 |

Both datasets are preserved in `docs/PERFORMANCE_LOG.md` and
`benchmarks/v5_baseline_comparison.json`. Raw NPS comparisons are only valid
within the same run; the interleaved run is the reference for V5 speedups
(average +193% versus V4, +116% versus V3).

## Reuse decisions

- Carried forward: bitboard/zobrist core, FEN/perft helpers, UCI protocol
  surface, NNUE module and model, test suite, build scripts and benchmark
  tooling.
- Replaced or extended: attack generation, position lookup, legal move
  filtering, PV storage, static-eval hot paths.
- Not duplicated: Stockfish binaries, CuteChess tools and teacher datasets stay
  in the V4 tree and are referenced rather than copied.
