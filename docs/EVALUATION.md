# Evaluation

## Terms

NEXUS V5 uses the V4 handcrafted evaluation from the side-to-move's point of
view. `EvalBreakdown` tracks:

- material and piece-square tables (tapered king middle/endgame blend),
- mobility, pawn structure, king safety, bishop pair, rook files, coordination,
  threats, space, endgame mop-up, tempo and a constant bias.

Weights are preserved in `eval.hpp` (`kPstWeight`, `kMobilityWeight`,
`kPawnStructureWeight`, etc.). `evaluate()` is `evaluate_detailed(pos).total()`.

## Fast implementation details

- Colour-specific PSTs are precomputed from White's perspective tables and
  indexed directly by square for both colours. A signed table indexed by mailbox
  code (0..12) accumulates all non-king PSTs in one 64-square loop.
- White and black material and non-pawn material/phase are derived from hardware
  `popcount` calls on the bitboards.
- King PSTs are tapered with precomputed white/black oriented tables and integer
  phase blending (midgame material cap 6400).
- Pawn structure uses bitboard shifts for adjacent-pawn (phalanx) bonuses, a
  precomputed adjacent-file mask table for isolated pawns, per-file checks for
  doubled pawns and a precomputed `PassedPawnInfo` table for passed pawns.
- King safety uses precomputed shield masks/counts per colour and king square.
- Piece features compute attacks once per piece and combine popcounts against
  friendly/enemy masks; enemy rook/queen masks are passed in rather than rebuilt.

## Semantic equivalence

After the rewrite, V4 and V5 `--eval-batch` output was compared over 25 FENs
collected from tests and documentation; all breakdowns matched exactly. Two
bugs found during this effort were fixed and documented in `DEVELOPMENT_LOG.md`:
isolated-pawn adjacency and black PST orientation.

## NNUE

`nnue.hpp` preserves the V4 optional NNUE evaluator and model loading. `UseNNUE`
defaults to false; the `NEXUS_NNUE` test target verifies model loading and
consistency. NNUE evaluation is not enabled in benchmark numbers by default.

## Measurement

Internal eval microbenchmark on the development midgame FEN reached roughly
5.7M evals/s (~176 ns/eval) after the rewrite, compared with ~2.9M/s before it
(and much slower before `-march=native`). Absolute numbers vary with CPU state.
