# NEXUS V6 experiments

Date started: 2026-12-19  
Last updated: 2026-12-20  
Branch: `v6-dev`  
Baseline commit: `4eeb3e2aeb2cbf3e19a5d6029db6ad47d9e3ed9b`  
Latest engine binary SHA-256: `f20237efb78b185a361ae222674031567cda5986ef6f91a682f5fad6a6b165c6`  
Identity: `NEXUS 6.0.0-dev`

This log records measured V6 experiments. Each section states the binary it
used where it differs from the baseline. Earlier sections used
`42fbbbd9e9eb19b5d8d6031e151a7c082964db558ce47e67eb871ab55bf4b51e` and then
`5167c68a81619eae494a6c19c018695b2d94511f54f105dd93785dc4868efe14`. Match Elo
numbers are sample estimates from the named games only. They are not a
certified rating.

## Phase 2.1 — Existing NNUE A/B

Decision: **reject** enabling `UseNNUE=true` as the default. The inherited
768→32 net is kept as an optional UCI path and remains off.

### Assets

| Item | Value |
| --- | --- |
| Engine | `build/nexus.exe` SHA-256 `42fbbbd9e9eb19b5d8d6031e151a7c082964db558ce47e67eb871ab55bf4b51e` |
| NNUE net | `ai/models/nexus_nnue.bin` SHA-256 `250dc2f43c2daf1092016c111b70481a8d59a61a70c81859ec1eb53736c92c07` |
| fastchess | `tools/fastchess/fastchess.exe` SHA-256 `a7aa6762058e1f699809e9f3d1a35b609e90dbb2c3dde32d99099d641780eb9b` |
| Opening book | `benchmarks/openings/8moves_v3.pgn` SHA-256 `5835239f88cc2c7511b177c32392a69f3ede21819cf0616f80a7f907cd21d17e` |
| Match PGN | `experiments/nnue_ab/nnue-vs-hce.pgn` SHA-256 `31aa6527a9281eccce2bb4add521c1c152aff26207960eb71f70c6f4a9fa1bca` (150,655 bytes, gitignored) |

`EvalFile` was loaded before `UseNNUE=true`. An earlier aborted run that set
`UseNNUE` first is discarded: the engine printed `NNUE model must be loaded
before enabling` and stayed on handcrafted evaluation.

### NPS / depth, startpos, same binary

| Mode | Limit | Depth | Nodes | NPS | Score | Bestmove |
| --- | --- | ---: | ---: | ---: | --- | --- |
| HCE (`UseNNUE=false`) | 1 s | 15 | 2,412,544 | 2,412,544 | cp 15 | `b1c3` |
| NNUE (`UseNNUE=true`) | 1 s | 30 | 1,902,592 | 1,902,592 | cp 0 | `a2a3` |
| HCE | depth 4 | 4 | 766 | — | cp 40 | `b1c3` |
| NNUE | depth 4 | 4 | 681 | — | cp 0 | `a2a3` |

NNUE is about 21% slower in this 1-second probe (1.90 Mnps vs 2.41 Mnps). The
deeper NNUE search is not a strength signal: the net returns 0 on the stored
quantized test positions, including KQ vs K, and the 1-second PV is a quiet
rook shuffle.

The tracked quantized expectations in `ai/models/quantized_test_positions.tsv`
are all `0`. The V4 trainer labelled synthetic positions with material-only
scores and finished with validation L1 near 370 cp, so the exported net never
learned a usable scale.

### 100-game fixed-time match

Command:

```text
fastchess
  -engine cmd=build/nexus.exe name=NEXUS-NNUE args=--uci
    option.EvalFile=ai/models/nexus_nnue.bin option.UseNNUE=true
  -engine cmd=build/nexus.exe name=NEXUS-HCE args=--uci
    option.UseNNUE=false
  -each st=0.2
  -rounds 50 -games 2 -repeat
  -concurrency 1
  -openings file=benchmarks/openings/8moves_v3.pgn format=pgn order=random
```

fastchess summary, NNUE vs HCE:

| Metric | Value |
| --- | --- |
| Games | 100 |
| NNUE W-L-D | 16-83-1 |
| Points | 16.5 / 100 (16.50%) |
| Score Wilson 95% CI | 10.5% – 25.0% |
| Elo delta | **-281.68 ± 93.47** |
| nElo | -325.26 ± 68.10 |
| LOS | 0.00% |
| Ptnml(0-2) | [34, 1, 14, 0, 1] |
| Wall time | 00:11:10 |

Color split for NNUE: White 8-41-1, Black 8-42-0.

### PGN audit

Direct PGN audit, not the fastchess `DrawRatio` field:

| Termination | Count |
| --- | ---: |
| Checkmate | 78 |
| Time forfeit | 21 |
| Threefold repetition | 1 |
| Unspecified / missing result | 0 |

Time forfeits were 1–4 ms overruns at `st=0.2`. HCE lost on time 16 times;
NNUE lost on time 5 times. All 16 NNUE wins were HCE time forfeits.

On the 79 games that ended without a time forfeit, NNUE scored **0-78-1**
(0.63%). That subset is the cleaner strength comparison. The existing net
does not convert, defend, or keep material.

### Gate outcome

- `UseNNUE` default stays `false`.
- Phase 2.3 must train a new net; the V4/V5 file is not a candidate for
  default enablement.
- Time-forfeit contamination is logged for the Phase 3 time-management work.
- Static HCE calibration on this binary is unchanged from V5: n=390,
  MAE 340.8, bias **-333.3**.

No engine source was changed for this A/B. CTest remains 7/7 and perft 6/6
from the Phase 1 baseline rebuild.

## Phase 2.2 — Held-out eval calibration and fixed-node search

### Dataset

A balanced set was labelled with full-strength Stockfish 19, not the V5
lopsided 10-game PGN. Openings came from `8moves_v3.pgn`, followed by short
seeded legal playouts. Positions with mates or `|SF| > 250` were dropped.

| Item | Value |
| --- | --- |
| File | `datasets/processed/v6_balanced_calibration.jsonl` (gitignored) |
| SHA-256 | `94fbde60008d711454fc3a4f6faee1b9b4450b43ac76b148564ec765ad5e0a98` |
| Positions | 841 kept, 741 dropped |
| Split | train 695 / held-out 146 (`sha256(fen) % 5 == 0`) |
| Labels | Stockfish `nodes=20000`, Threads=1, Hash=64 |
| SF range | -249 .. +250; 654 positions with `|SF|<=100` |

### Static HCE on the two datasets

The V5 390-position set is unchanged on this binary: MAE 340.8, bias **-333.3**.
That set is still the lopsided full-strength Stockfish match sample.

On the new balanced set, raw static HCE is much closer:

| Split | n | MAE | RMSE | Bias |
| --- | ---: | ---: | ---: | ---: |
| train raw | 695 | 105.5 | 159.5 | -32.6 |
| held-out raw | 146 | 110.5 | 153.0 | -29.1 |

A train-only linear fit produced `scale=0.1146`, `offset=+30.04`. Held-out
MAE fell to 61.8, but that scale would shrink a queen from 900 cp to about
103 cp. The balanced-position correlation is too weak for a global multiply.
Offset-only (`+32.65`) zeroed bias and did not improve MAE. **No eval scale
was applied to the engine.**

### Fixed-node search

`scripts/search_calibration.py` now accepts `--nodes` and `--dataset`.
UCI `go nodes N` previously kept the bare-`go` depth cap of 6; it now
iterates to depth 64 unless `depth` is also given. After the fix,
`go nodes 80000` from startpos reached depth 9, 80,000 nodes, score cp 23,
bestmove `b1c3`.

Search at 20,000 nodes on the balanced set:

| Split | n | MAE | Bias | Sign on `|SF|>=100` |
| --- | ---: | ---: | ---: | ---: |
| train | 695 | 65.3 | -11.0 | 80.9% |
| held-out | 146 | 62.0 | +1.2 | 83.3% |

The documented -194 cp search bias belongs to the lopsided V5 sample. An
80-position 20,000-node rerun of that PGN still showed bias -229.6.

### Tests after the UCI nodes fix

- CTest **7/7**
- Perft **6/6** exact: 4865609, 4085603, 674624, 422333, 2103487, 3894594
- Candidate binary SHA-256: `ec41fc5df6bb7f35a3818060699c7457535da08c1a90dc08f8cf6ea585751c23`

### SPRT `nodes-vs-ad1d713` — stopped, inconclusive

The owner stopped the match. `fastchess` and both engine processes were
killed. No further games will be played for this candidate.

| Item | Value |
| --- | --- |
| Candidate | `NEXUS-nodes` SHA-256 `ec41fc5df6bb7f35a3818060699c7457535da08c1a90dc08f8cf6ea585751c23` |
| Baseline | `ad1d713` rebuild SHA-256 `f7bf017477c6e703fbf2bfdcc0e42b7a4bcb97ce194dbf731995e2e215341569` |
| Time control | `st=0.2`, `timemargin=50` |
| SPRT | elo0=0, elo1=10, alpha=0.05, beta=0.05 |
| Stop snapshot at 70 games | 34.0/70 (48.6%), +13 =42 -15, 60% draws |
| Audited PGN at kill | 79 games, 15-16-48, 39.0/79 (49.4%) |
| PGN SHA-256 | `c8c4cc982a5e9e5c3b7a8ff69e0ced7a42a3965c841d68b6e8763880869edc1f` |
| Terminations | 31 mates, 48 threefold draws, 0 time forfeits, 0 unspecified |

Decision: **revert / park**. The `go nodes` UCI change is not accepted.
Engine sources `uci.hpp` and `search_test.cpp` were restored to `ad1d713`.
Calibration scripts and the balanced dataset stay parked on disk and are
not the playing baseline. Clean baseline remains commit `ad1d713`.

The stopped match also reconfirmed the conversion leak: 48/79 games drew
by threefold, including game 67 at +353 cp and game 68 at +533 cp, with
`Warning; PV continues after threefold repetition` in both builds.

## Phase 3.1 — Game-history repetition

UCI now records every position key from `position ... moves ...` and
passes that history into search. Search treats a repeated key inside the
reversible window as a draw, including keys from before the root. The
printed PV stops at the third occurrence of a position.

Regression fixture: KQ vs K after
`e1e2 e8e7 e2e1 e7e8 e1e2 e8e7`. Depth 6 now plays `e2e3` with score
cp 1316 and does not choose the drawing retreat `e2e1`. The same
`ad1d713` binary also plays `e2e3` on that fixture, so the assertion is
a conversion check rather than a history-only discriminator.

A later probe of aborted-match game 23 is history-sensitive. After
`8/4kP2/6P1/5P2/6K1/8/8/8 w - - 7 89`, the position has already
occurred. At 200 ms the baseline still plays `g4g5` (cp 2635) and
re-enters the cycle; the candidate plays `g4h5` (cp 2484).

- CTest **7/7**, including the new conversion assertion in `search_test.cpp`
- Perft **6/6** exact
- Candidate binary SHA-256: `19aecbecb426733ea39246d132bcb26620bc3b849ae45e81841bcd2f2bbaeed3`

### SPRT `repetition-vs-ad1d713` — aborted at 72 games

The first SPRT was aborted when the session ended. No SPRT bound was
crossed. The candidate is not accepted.

| Item | Value |
| --- | --- |
| Candidate | `NEXUS-repetition` SHA-256 `19aecbecb426733ea39246d132bcb26620bc3b849ae45e81841bcd2f2bbaeed3` |
| Baseline | `ad1d713` rebuild SHA-256 `f7bf017477c6e703fbf2bfdcc0e42b7a4bcb97ce194dbf731995e2e215341569` |
| Time control | `st=0.2`, `timemargin=50`, concurrency 2 |
| SPRT | elo0=0, elo1=10, alpha=0.05, beta=0.05 |
| Games | 72, 36 complete pairs |
| Candidate W-L-D | 17-18-37, 35.5/72 (49.31%) |
| Color split | White 8-5-23, Black 9-13-14 |
| Score Wilson 95% CI | 38.1% – 60.6% |
| Elo point estimate | **-4.83** |
| Pair pentanomial | [0, 14, 10, 11, 1] |
| Approx. LLR | **-0.12** (bounds ±2.94) |
| Terminations | 35 mates, 37 threefold draws, 0 time forfeits, 0 unspecified |
| PGN | `experiments/repetition/repetition-vs-ad1d713-aborted-72.pgn` |
| PGN SHA-256 | `64fcb40b90bcc37c16e91ea551dfe5e601434e05e060f872689294613ac7531a` |

Stockfish 20k-node checks 8 plies before each threefold finish found
12 draws in which the baseline was still at least 150 cp ahead, and
none in which the candidate was. Every `Warning; PV continues after
threefold repetition` in the aborted log came from `NEXUS-ad1d713`.

Decision: **revert**. The owner accepted the 72-game sample as enough
to decide. The result is flat, so the change is not accepted. Engine
sources `search.hpp`, `uci.hpp`, and `search_test.cpp` were restored to
`ad1d713`. `ad1d713` remains the playing baseline.

## Phase 3.2 — Soft/hard time management

Clock searches now compute a soft target and a hard cap from remaining
time, increment, `movestogo`, and Move Overhead. The hard cap is twice
the soft target, bounded by the usable clock. Search may stop after a
completed depth once the soft target is reached, unless that depth just
changed the best move. `go movetime` still spends the given budget in
full.

- CTest **7/7**
- Perft **6/6** exact
- Candidate binary SHA-256: `33d1419059f1cd1de948ccb3b3a3c10f8c3c587c017baf4e0a74377686ee80ae`
- Clock probe, `go wtime 10000 btime 10000 winc 100 binc 100`: depth 14,
  bestmove `g1f3`

### Match `timemgr-vs-ad1d713` — stopped at the 50-game cap

The owner stopped the planned 400-game SPRT. Future local strength checks
are capped at 50 games and do not wait for SPRT bounds.

| Item | Value |
| --- | --- |
| Candidate | `NEXUS-timemgr` SHA-256 `33d1419059f1cd1de948ccb3b3a3c10f8c3c587c017baf4e0a74377686ee80ae` |
| Baseline | `ad1d713` rebuild SHA-256 `f7bf017477c6e703fbf2bfdcc0e42b7a4bcb97ce194dbf731995e2e215341569` |
| Time control | `tc=10+0.1`, `timemargin=50`, concurrency 2 |
| Games completed | 51 |
| Candidate W-L-D | 9-8-34, 26.0/51 (50.98%) |
| Color split | White 6-3-17, Black 3-5-17 |
| Score Wilson 95% CI | 37.7% – 64.1% |
| Elo point estimate | **+6.81** |
| 40-game fastchess snapshot | 5-6-29, 19.5/40 (48.75%), Elo -8.69 ± 56.87, LLR -0.07 |
| Pair pentanomial | [0, 7, 9, 9, 0] over 25 complete pairs; game 51 unpaired |
| Terminations | 17 mates, 34 threefold draws, 0 time forfeits, 0 unspecified |
| PGN | `experiments/timemgr/timemgr-vs-ad1d713.pgn` |
| PGN SHA-256 | `cd67c73b491bf967c603db444732da4b511daa8bcf5c37b7bea6ffab81c4019b` |

Decision: **revert**. The capped sample is flat. Engine sources and the
time-manager helper were restored to `ad1d713`. `ad1d713` remains the
playing baseline.

## Phase 3.3 — Staged negamax move generation

Negamax validated a TT move with `is_legal_move` and searched that move
before generating the remaining legal list. A TT beta cutoff returned
without generating the rest. Remaining moves were generated only after
the TT move failed to cut off, then ordered with the post-TT history
tables.

- CTest **7/7**, including `is_legal_move` oracle checks against full generation
- Perft **6/6** exact
- Candidate binary SHA-256: `fab9150af40866bb62d9547ade0a83821eb841e96ac54d03099bfae1b8efcbd5`
- Depth-8 startpos on the candidate: score cp 23, 26,680 nodes, bestmove `b1c3`
- Depth-8 startpos on `ad1d713`: score cp 40, 40,863 nodes, bestmove `g1f3`

The node and best-move change is expected: remaining moves were ordered
after the TT search updated history.

### Match `staged-vs-ad1d713` — 50-game cap

| Item | Value |
| --- | --- |
| Candidate | `NEXUS-staged` SHA-256 `fab9150af40866bb62d9547ade0a83821eb841e96ac54d03099bfae1b8efcbd5` |
| Baseline | `ad1d713` rebuild SHA-256 `f7bf017477c6e703fbf2bfdcc0e42b7a4bcb97ce194dbf731995e2e215341569` |
| Time control | `st=0.2`, `timemargin=50`, concurrency 2 |
| Games | 50, 25 complete pairs |
| Candidate W-L-D | 11-8-31, 26.5/50 (53.00%) |
| Color split | White 6-3-16, Black 5-5-15 |
| Score Wilson 95% CI | 39.5% – 66.1% |
| Elo point estimate | **+20.87 ± 62.78** |
| LOS | 74.55% |
| Pair pentanomial | [2, 2, 12, 9, 0] |
| Terminations | 18 mates, 28 threefold draws, 1 stalemate, 2 insufficient material, 1 time forfeit |
| Time forfeit | game 29, `ad1d713` lost on time by 65 ms; staged was White |
| Result without that forfeit | 10-8-31, 25.5/49 (52.04%), Elo point **+14.19** |
| PGN | `experiments/staged/staged-vs-ad1d713.pgn` |
| PGN SHA-256 | `27f776018a797373fc831c6b239b8e23ae0ecc75ce509db14a51d246cb430ac5` |

Decision: **revert**. The 50-game sample is not a demonstrated gain.
The Wilson interval includes 50%, and one baseline time forfeit accounts
for part of the plus score. Engine sources `movegen.hpp`, `search.hpp`,
and `movegen_test.cpp` were restored to `ad1d713`. `ad1d713` remains the
playing baseline.

## Engineering notes after the 50-game match cap

The owner stopped automatic fastchess checks. Later work is verified with
CTest, perft, and node-count probes. Matches run only when requested.

History aging halves every history score at the start of each search.
A `history-vs-ad1d713` match was cancelled after 18 completed games and
is not a strength result.

`go nodes N` now iterates to depth 64 unless `depth` is also given.
Startpos `go nodes 80000` reached depth 9, 80,000 nodes, bestmove `b1c3`.

The V6 `(768->256)x2->1` loader and accumulator compile into the `nnue`
test. A synthetic `NXNNUE02` net matched refresh after `e2e4`. The V5
loader still rejects that file. `SearchEngine` now loads either
`NXNNUE01` or `NXNNUE02`. `UseNNUE` stays off.

V6 `evaluate()` previously refreshed only while `dirty_` was set, so later
positions reused the first accumulator. Evaluate now refreshes on a Zobrist
mismatch. Search refreshes the root accumulator and applies or undoes piece
deltas around `make_move` / `unmake_move`. Null moves update only the
accumulator key. The `nnue` test checks sequential startpos/`e2e4` eval,
apply/undo for capture, en passant, promotion, and castling, and a depth-3
V6 search.

A first V6 net was trained on Stockfish 20k-node labels:

| Item | Value |
| --- | --- |
| Labels | `datasets/processed/v6_nnue_labels.jsonl` (gitignored) |
| SHA-256 | `b6600c9cf4ea1811fb2b63746065f6e6903ad8127467e4cd9c8556d4079b9eeb` |
| Positions | 4184 kept, 3704 dropped; train 3357 / held-out 827 |
| Net | `ai/models/nexus_nnue_v6.bin` SHA-256 `bcec54eec24cd36d06c60a812d699aa91338d83f16c4315a7e27ebe7dff2c749` |
| Held-out quantized MAE | 60.98 cp, bias -3.68 |
| Startpos `go nodes 80000`, NNUE on | depth 7, score cp 22, bestmove `b1c3` |
| Startpos `go nodes 80000`, HCE | depth 9, score cp 23, bestmove `b1c3` |

The earlier NNUE-on probe (`e2e4`, cp 29, depth 9) was taken before the
accumulator refresh fix and is discarded. These node-count probes are not a
strength result. No match was run.

A second V6 net was trained on the 500k UHO label set:

| Item | Value |
| --- | --- |
| Labels | `datasets/processed/v6_nnue_labels_500k.jsonl` (gitignored) |
| SHA-256 | `342339afe12283e6be33a27108d2fbdb378b035d338366102a9c3ad8e9c31ebe` |
| Positions | 500000 kept, 3 dropped; train 400161 / held-out 99839 |
| Label nodes | Stockfish 20000 on every kept row |
| Training | 8 epochs, batch 256, seed 20261219 |
| Final float L1 | train 38.16 / held-out 38.00 |
| Net | `ai/models/nexus_nnue_v6.bin` SHA-256 `2306251fc8b79b25485b429e94fa84f6b26d30da3e222d487af8d59cc657502d` |
| Held-out quantized MAE | 53.24 cp, bias +5.41 |
| Previous 4184-label net | `ai/models/nexus_nnue_v6_4184.bin` SHA-256 `bcec54eec24cd36d06c60a812d699aa91338d83f16c4315a7e27ebe7dff2c749` |

After that retrain, CTest was 7/7 and perft was 6/6. Startpos `go nodes 80000`
with handcrafted eval was depth 9, cp 23, bestmove `b1c3`. The same probe with
the 500k net and `UseNNUE=true` was depth 9, cp 62, bestmove `g1f3`. `UseNNUE`
default remains `false`. These probes are not a strength result. No match had
been run at that point; Phase 2.3 below records the subsequent 50-game A/B.

## Phase 2.3 - V6 NNUE A/B, material diagnostics, and mixed-data retrain

Date: 2026-12-20  
Branch: `v6-dev`  
Engine: `build/nexus.exe` SHA-256 `5167c68a81619eae494a6c19c018695b2d94511f54f105dd93785dc4868efe14`  
Identity: `NEXUS 6.0.0-dev`  
fastchess: `tools/fastchess/fastchess.exe` SHA-256 `a7aa6762058e1f699809e9f3d1a35b609e90dbb2c3dde32d99099d641780eb9b`  
Opening book: `benchmarks/openings/8moves_v3.pgn` SHA-256 `5835239f88cc2c7511b177c32392a69f3ede21819cf0616f80a7f907cd21d17e`

Decision: **reject both V6 candidate nets for default play**. `UseNNUE` remains
`false`, and the UCI `EvalFile` default remains `ai/models/nexus_nnue.bin`.
Neither trained net is registered, promoted, or enabled by default.

The owner's 50-game match cap applies. The 10-game mixed-net A/B is a screening
result only; the 50-game 500k-net A/B is the larger sample. Both are measured on
the same binary for both sides at `st=0.2`, `concurrency 2`, with the same
opening book.

### 500k UHO net diagnostics

The 500k net's static output matches the Python quantized evaluator exactly on a
500-position held-out sample (`0` mismatches; sample MAE `54.96` cp), so this is
an eval-quality problem, not a loader or sign bug.

| Probe (C++ `evaluate`, side to move) | 500k UHO net |
| --- | ---: |
| KQ vs K, White to move | -6 cp |
| KQ vs K, Black to move | -13 cp |
| KR vs K, White to move | +6 cp |
| K vs K, White to move | -4 cp |
| Startpos, White to move | +73 cp |

A 100,000-row sample of `v6_nnue_labels_500k.jsonl` (every 5th row) has
`78.7%` material-equal positions, and its Stockfish labels span only
`-205..+229` cp. The dataset is UHO opening positions clipped to `|sf| <= 250`.
The net learned opening-style preferences but has no usable material scale:
KQ vs K is effectively zero.

### 500k UHO net 50-game A/B

Command:

```powershell
.\scripts\run_nnue_ab.ps1 -EvalFile ai/models/nexus_nnue_v6.bin -Rounds 25 -Pgn experiments/nnue_ab/nnue-vs-hce-v6.pgn
```

fastchess summary, NNUE 500k net vs HCE:

| Metric | Value |
| --- | --- |
| Games | 50 |
| NNUE W-L-D | 0-49-1 |
| Points | 0.5 / 50 (1.00%) |
| Color split | White 0-24-1, Black 0-25-0 |
| Terminations | 49 checkmates, 1 threefold repetition, 0 time forfeits |
| Elo delta | **-798.25** (nElo -2457.25 +/- 96.30) |
| LOS | 0.00% |
| DrawRatio | 0.00% |
| Ptnml(0-2) | [24, 1, 0, 0, 0] |
| Wall time | 00:02:57 |
| Match PGN | `experiments/nnue_ab/nnue-vs-hce-v6.pgn` SHA-256 `2e2dee859ae407647fcea43fb84a9fc696fe31727b5dc77f851904dd67b7058e` (gitignored) |
| Match log | `experiments/nnue_ab/nnue-v6-500k-vs-hce.log` (gitignored) |

### Mixed-data labeling and retrain

To give the net material examples, `scripts/label_nnue_positions.py` was
extended with `--source mixed`, `--pgn-root`, and `--pgn-stride` (default `1`).
The mixed source scans PGN game trees under the experiment directories and
labels deduplicated FENs with Stockfish, without the `|sf| <= 250` UHO clip.

| Item | Value |
| --- | --- |
| Labeler | `scripts/label_nnue_positions.py` SHA-256 `b80f658beda86be135f58d2b735c27b1e24b787b1b14ecbde6a09b63f47e2b46` |
| Labels | `datasets/processed/v6_nnue_labels_mixed.jsonl` (gitignored) |
| Dataset SHA-256 | `e10878ac8cd1e034910b5065f3b9819d8bb9d95d96b7c018c263fd816e3fe596` |
| Positions | 60000 kept, 3084 dropped; train 47852 / held-out 12148 |
| Label nodes / range | Stockfish 1000 nodes; `|sf| <= 1500`; observed labels `-1499..+1500` |
| Material diversity | 65.9% of 60000 rows have non-zero material difference (vs 21.3% in the 500k sample) |
| Label log | `experiments/nnue_labels/label_mixed.log` (gitignored) |
| UHO supplement | `datasets/processed/v6_nnue_labels_uho20k.jsonl` SHA-256 `d9af9404a93f6395bfddfd3b4489c03cc572076bce2ffbb8254060edbdf66c65` (20000 rows) |
| Trainer | `ai/train_nnue.py` SHA-256 `f566a9c1fd15af7d9f13b22322421d60b13ccb3b26f7e562e30f24537e99e878` |
| A/B runner | `scripts/run_nnue_ab.ps1` SHA-256 `5dd6aa7f87488efcd789515fa0f6291828cd193a900e74498fe8f94d649531c3` (later extended with `-NNUEWeight`) |

`ai/train_nnue.py` now accepts repeated `--dataset` paths, `--lr`, and
`--min-lr-ratio` (cosine annealing; `1.0` keeps constant LR). Two runs were
trained:

| Run | Data | Epochs / LR | Held-out L1 / quant MAE | Material probes (KQ white/black) | A/B result |
| --- | --- | --- | --- | --- | --- |
| Mixed 8-epoch | 60k mixed + 60k UHO + 4184 | 8 / 0.001 | quant MAE 165.11 cp | +193 / -150 cp | 0-10 (all mates) |
| Mixed 24-epoch | 60k mixed + 20k UHO + 4184 | 24 / 0.003 cosine to 0.0003 | held-out L1 131.84 cp; quant MAE 143.67 cp, bias -16.36 cp | +710 / -595 cp | 0-6-4 |

The final 24-epoch run has 84,184 rows total (train 67,146 / held-out 17,038),
finished in 823.6 s, and wrote `ai/models/nexus_nnue_v6_mixed.bin` SHA-256
`5c12db381714b32bdee3b0c75c8c463471beab2f4e463fe09722df7fd2c670fd`. Training
log: `experiments/nnue_labels/train_mixed.log` (gitignored).

Additional 24-epoch diagnostics:

| Probe | Value |
| --- | --- |
| Mixed-only held-out C++ eval (12148 rows) | MAE 178.11 cp, bias +19.47 cp |
| HCE static eval, 2000-row mixed held-out sample | MAE 237.9 cp |
| KQ vs K, White / Black to move | +710 / -595 cp |
| KR vs K, White / Black to move | +399 / -305 cp |
| K vs K, White to move | +56 cp |
| Startpos static | +29 cp |
| Startpos 1 s, NNUE on | depth 12, 940,032 nodes, 939,092 nps, cp 30, `e2e4` |
| Startpos 1 s, HCE | depth 14, 1,636,352 nodes, 1,636,352 nps, cp 19, `g1f3` |

The mixed net gained material scale and a lower static MAE than HCE on the
mixed held-out sample, but it is still weaker in play and about 43% slower in
NPS at 1 s (depth 12 vs 14).

### Mixed-net 10-game A/B screening

The 8-epoch mixed net:

| Metric | Value |
| --- | --- |
| Games | 10 |
| NNUE W-L-D | 0-10-0 |
| Points | 0.0 / 10 (0.00%) |
| Color split | White 0-5-0, Black 0-5-0 |
| Terminations | 10 checkmates, 0 time forfeits |
| PGN / log | `experiments/nnue_ab/nnue-mixed-vs-hce-10g.pgn` SHA-256 `1779c62eeb39f34b5b663fab31aab4c52d6b31da2e965ea0cae55b2da9bc6460`; `experiments/nnue_ab/nnue-mixed-vs-hce-10g.log` (both gitignored) |

The 24-epoch mixed net:

| Metric | Value |
| --- | --- |
| Games | 10 |
| NNUE W-L-D | 0-6-4 |
| Points | 2.0 / 10 (20.00%) |
| Color split | White 0-3-2, Black 0-3-2 |
| Terminations | 6 checkmates, 4 threefold repetitions, 0 time forfeits |
| Elo delta | **-240.82 +/- 237.03** (nElo -393.95 +/- 215.34) |
| LOS | 0.02% |
| DrawRatio | 20.00% |
| Ptnml(0-2) | [2, 2, 1, 0, 0] |
| Wall time | 00:01:37 |
| Match PGN | `experiments/nnue_ab/nnue-mixed2-vs-hce-10g.pgn` SHA-256 `b04275e93b2284db9a7f4c7abeea9d9a63593a46725437422f02f2b20daabda7` (gitignored) |
| Match log | `experiments/nnue_ab/nnue-mixed2-vs-hce-10g.log` (gitignored) |

The improvement from 0-10 to 0-6-4 is not enough to justify enabling NNUE. The
next NNUE attempt needs broader, deeper-labeled positions (material-rich,
non-opening), more training, and a faster accumulator/eval path before an
interleaved SPRT-sized match is warranted.

### V6 verification snapshot

- `ctest --test-dir build --output-on-failure`: **7/7 passed**.
- Standard perft: **6/6 exact node counts**.
- `UseNNUE` default: `false`; V6 nets are not promoted or enabled.
- Phase 2.3 matching made no engine source changes; Phase 2.4 below adds the
  opt-in hybrid `NNUEWeight` option.

## Phase 2.4 - Hybrid HCE + NNUE evaluation (2026-12-20)

Decision: **add opt-in hybrid evaluation; keep the default on HCE**. The UCI
option `NNUEWeight` (spin `0..100`, default `100`) blends handcrafted and NNUE
scores when `UseNNUE=true`:

```text
static_eval = (HCE * (100 - NNUEWeight) + NNUE * NNUEWeight) / 100
```

`NNUEWeight=0` returns pure HCE (behaviorally identical to `UseNNUE=false`),
`NNUEWeight=100` returns pure NNUE (the previous behavior), and intermediate
values use both. `set_nnue_weight()` clears caches when the weight changes, and
the `nnue` test checks out-of-range rejection plus hybrid searches at weights
`0, 30, 50, 100`. The hybrid path is opt-in and is not enabled by default.

| Item | Value |
| --- | --- |
| Engine binary | `build/nexus.exe` SHA-256 `f20237efb78b185a361ae222674031567cda5986ef6f91a682f5fad6a6b165c6` |
| Search change | `engine/chess/search.hpp` SHA-256 `3e4939d08a92bd515ae8a130f2dda30d7ad2b1134b3256f86800a6f300d58811` |
| UCI change | `engine/chess/uci.hpp` SHA-256 `c134f73c83fec404670ab1476e19bd15b34e0f6d0b9a924bce5dedbfe35c3cbb` |
| Test change | `tests/nnue_test.cpp` SHA-256 `c23a174031df374fda6a49ef4848b650085d0f4cec64ccdb0682380e47ef4748` |
| A/B runner | `scripts/run_nnue_ab.ps1` SHA-256 `5dd6aa7f87488efcd789515fa0f6291828cd193a900e74498fe8f94d649531c3` |

Exact depth-8 startpos probe:

| Mode | Score | Nodes | PV / bestmove |
| --- | ---: | ---: | --- |
| HCE (`UseNNUE=false`) | cp 40 | 40863 | `g1f3 g8f6 d2d4 b8c6 b1c3 d7d5 c1f4 c8f5` |
| Hybrid `NNUEWeight=0` (UseNNUE on) | cp 40 | 40863 | same PV as HCE |
| Hybrid `NNUEWeight=50` | cp 35 | 46279 | `b1c3 ...`, bestmove `b1c3` |
| Pure NNUE `NNUEWeight=100` | cp 27 | 48288 | `e2e4 ...`, bestmove `e2e4` |

Startpos 1 s probes with the mixed net: hybrid weight 25 reached depth 12,
724,992 nodes / 724,992 nps; weight 50 reached depth 12, 720,896 nodes /
720,896 nps; pure NNUE reached depth 12, 739,328 nodes / 739,328 nps. HCE in
the Phase 2.3 probe reached depth 14 at 1.64 Mnps. Hybrid evaluation costs
roughly the same as pure NNUE in this probe and remains slower than HCE.

Static blend fit against Stockfish labels on the mixed held-out set (12,148
positions, mixed net):

| Weight | 0 (HCE) | 25 | 50 | 75 | 85 (best) | 100 (NNUE) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| MAE (cp) | 236.47 | 208.80 | 187.34 | 175.48 | 174.60 | 178.11 |

### Hybrid 10-game screening matches (no time forfeits)

| Setup | W-L-D vs HCE | Score | Elo | LOS | PGN SHA-256 |
| --- | --- | ---: | --- | ---: | --- |
| Mixed net, `NNUEWeight=25` | 2-1-7 | 55.00% | +34.86 +/- 119.77 | 72.50% | `daf8f7ffbb5435ec2e74da695238b517d0247f7fe6df8929e8bf3f6e9ae2ca9c` |
| Mixed net, `NNUEWeight=50` | 4-2-4 | 60.00% | +70.44 +/- 133.94 | 86.82% | `e4584998569cbd4a07ccff82a8bf7e110df81ffb133e78d756b0c8aebaa967ec` |

PGNs/logs (all gitignored):

- `experiments/nnue_ab/nnue-hybrid25-vs-hce-10g.pgn` and `.log`
- `experiments/nnue_ab/nnue-hybrid50-vs-hce-10g.pgn` and `.log`

### Hybrid 20-game confirmation, `NNUEWeight=50`

Command:

```powershell
.\scripts\run_nnue_ab.ps1 -EvalFile ai/models/nexus_nnue_v6_mixed.bin -Rounds 10 -Pgn experiments\nnue_ab\nnue-hybrid50-20g.pgn -NNUEWeight 50
```

| Metric | Value |
| --- | --- |
| Games | 20 |
| W-L-D | 8-3-9 |
| Points | 12.5 / 20 (62.50%) |
| Elo delta | **+88.74 +/- 95.36** (nElo +152.36 +/- 152.27) |
| LOS | 97.51% |
| DrawRatio | 40.00% |
| Ptnml(0-2) | [0, 1, 4, 4, 1] |
| Terminations | 17 normal (8 checkmates, 9 threefold repetitions), 3 time forfeits |
| PGN | `experiments/nnue_ab/nnue-hybrid50-20g.pgn` SHA-256 `0674fe4eed6b1d447efca501dcfc6df3888457520c09bcb69be77c0aacc84592` (gitignored) |
| Log | `experiments/nnue_ab/nnue-hybrid50-20g.log` (gitignored) |

The 3 time forfeits are 2 HCE clocks that overran by ~172.7 s together in
round 8 (games 15 and 16 started together and both ended at 11:11:21) and 1
NNUE clock that overran by 64 ms on its first timed move. Excluding all 3
forfeits leaves 17 normal games at 6-2-9 (61.76%) for the hybrid. This is a
promising but small sample and the 20-game match is not a clean strength
certificate. Treat `NNUEWeight=50` + `nexus_nnue_v6_mixed.bin` as the leading
experimental hybrid configuration; it is not accepted as the default.

### V6 hybrid verification snapshot

- `ctest --test-dir build --output-on-failure`: **7/7 passed** after adding
  `NNUEWeight`.
- Exact depth-8 parity at weight 0 confirms hybrid weight 0 equals HCE search.
- `UseNNUE` default remains `false`; hybrid is opt-in via
  `EvalFile` + `NNUEWeight` + `UseNNUE true`.
- Next steps for a "monster" configuration: run a clean 50-game confirmation,
  tune weights around 40-60, then train a stronger net (broader/deeper labels)
  and consider residual hybrid training instead of raw score averaging.
