# Search Algorithms

## Root and iteration

- Root legal moves are generated once.
- Iterative deepening from depth 1 to `max_depth` or until time/node limits.
- Aspiration windows from depth 3 when the previous score is not a mate score.
- Completed iterations update `SearchStats` (depth, score, nodes, best move,
  PV). A stopped search keeps the last fully completed iteration.

## Negamax

- Repetition check against the position key stack, bounded by halfmove clock.
- Check extension (+1 ply while in check, guarded by ply limit).
- Transposition table probe with mate-score ply adjustment; cutoffs at non-root
  nodes when stored depth is sufficient.
- Staged features in order: TT probe, internal iterative deepening (depth >= 5,
  no TT move, non-check), reverse futility pruning (depth <= 3), razoring
  (depth <= 2, PVS window), legal move generation, fifty-move draw check,
  optional singular extensions, null-move pruning, move ordering, search loop
  with late-move pruning (depth <= 3), quiet futility (depth <= 2), PVS and LMR
  (quiet moves, depth >= 3, move index >= 3, not giving check), killer/history/
  counter-move updates and TT store.

## Move ordering

Priority order in `score_move`:

1. TT move.
2. Promotions.
3. Captures with MVV-LVA and SEE classification (winning SEE first, losing
   later).
4. Killer moves.
5. Counter move.
6. History score.

SEE is a full exchange simulation using least valuable attacker discovery via
the attack tables.

## Quiescence

- If not in check: stand-pat static evaluation with beta cutoff/alpha raise.
- Generates all legal moves when in check; otherwise legal tactical moves.
- Orders moves, applies delta pruning and SEE-based bad-capture pruning, and
  searches recursively with alpha-beta. Checkmate is reported when in check
  with no legal moves.

## Transposition table

- Direct-mapped or set-associative table sized by the `Hash` UCI option
  (1024-1048576 KB, default 65536 KB), storing key, depth, score, flag and best
  move. Mate scores are stored relative to the node.

## Principal variation storage

- `pv_table_[ply][i]` and `pv_len_[ply]` form a fixed triangular table sized by
  `kMaxPly`. On an alpha improvement at a node, the node's move is followed by
  the child's PV slice. No heap allocation occurs per search node.

## Limits and known search weaknesses

- Single-threaded search.
- No time-management sophistication beyond fixed move overhead and a node-count
  based clock check.
- Singular extensions are implemented but disabled by default.
- No opening book or endgame tablebases.
- Evaluation is the dominant per-node cost; incremental evaluation is future
  work.
