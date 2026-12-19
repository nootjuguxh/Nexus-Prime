# NEXUS V6 experiments

Date: 2026-12-19  
Branch: `v6-dev`  
Baseline commit: `4eeb3e2aeb2cbf3e19a5d6029db6ad47d9e3ed9b`  
Engine binary SHA-256: `42fbbbd9e9eb19b5d8d6031e151a7c082964db558ce47e67eb871ab55bf4b51e`  
Identity: `NEXUS 6.0.0-dev`

This log records measured V6 experiments. Match Elo numbers are sample
estimates from the named games only. They are not a certified rating.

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
