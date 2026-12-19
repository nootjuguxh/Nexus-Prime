# NEXUS V5 Architecture

## Overview

NEXUS V5 is a header-only C++20 chess engine library (`engine/chess/*.hpp`) with
a thin UCI/CLI front end (`engine/main.cpp`, `engine/chess/uci.hpp`). The build
produces the `nexus` executable and seven test executables.

## Components

### Board representation (`position.hpp`, `zobrist.hpp`)

- 12 piece bitboards plus three combined occupancy bitboards.
- 64-byte mailbox (`uint8_t` code: 0 empty, otherwise `1 + color*6 + type`) for
  O(1) `piece_at`, capture lookup and piece iteration.
- `set_piece` / `remove_piece` update both the bitboards and mailbox
  incrementally; `recompute_bitboards` rebuilds both from scratch for setup/FEN.
- Zobrist hashing, undo records, FEN parsing and perft helpers.

### Attacks (`attacks.hpp`, `bitboard.hpp`)

- Precomputed knight, king and pawn attack tables; `between_table`,
  `line_table` and `ray_table` for checks, pins and ray checks.
- Sliding attacks use BMI2 `_pext_u64` with generated attack tables when the
  compiler enables BMI2 (default `NEXUS_NATIVE=ON`). Tables are initialized once
  before `main` (about 2.3 MB of attack data).
- Without BMI2, the same API falls back to classical ray-XOR attacks using
  nearest-blocker lookups.
- PEXT table masks exclude only squares on the far edge of each travel
  direction; excluding whole edge files/ranks would wrongly drop blockers on
  rays that travel along the board edge.

### Move generation (`movegen.hpp`, `move.hpp`)

- Pseudo-legal generation for pawns (pushes, double pushes, promotions,
  captures, en passant), knights, sliders, king and castling.
- `detail::make_legal_context` computes once per position: king square,
  checking pieces, double-check flag, check-evasion mask and pinned pieces.
- `filter_legal_moves` handles king moves by checking attacks with the king
  removed from occupancy, then filters other pieces by pins and the evasion
  mask.
- En-passant candidates are always validated by `en_passant_is_legal`, which
  simulates removal of both the moving pawn and the captured pawn and checks
  every enemy piece type against the king. This handles the two special cases
  where the landing square is not on the check mask: capturing a checking pawn
  en passant and en-passant discovered checks.
- `generate_legal_tactical_moves` returns legal captures/promotions/en passant
  for quiescence search.

### Evaluation (`eval.hpp`)

- Handcrafted evaluation: material, tapered piece-square tables, mobility,
  pawn structure, king safety, bishop pair, rook files, coordination, threats,
  space and endgame mop-up.
- Precomputed colour-specific PST, passed-pawn span/bonus, king shield and
  signed mailbox-indexed PST tables.
- Material and phase are computed from hardware popcounts; piece PSTs are
  accumulated in one 64-square pass. Incremental material/PST/non-pawn-material
  state is maintained in `Position` and restored through `UndoInfo`.
- Session 7 tuned weights: PST weight 230, pawn-structure weight 80, a
  blocked-unsupported pawn penalty of -12 raw and pawn-threat additions, with
  the other weights preserved (`eval.hpp`). Early speed work had preserved exact
  V4 semantics; the final V5 evaluation is a tuned derivative, validated by
  `scripts/eval_calibration.py` and `scripts/search_calibration.py`. NNUE
  remains optional through `nnue.hpp` and is disabled by default.

### Search (`search.hpp`)

- Negamax with alpha-beta, aspiration windows, PVS, transposition table,
  quiescence, null-move pruning, late-move reductions/pruning, futility and
  razoring, check extension, implemented-but-disabled singular extensions,
  history/killer/counter-move ordering and SEE. `UseSingularExtensions` is
  false by default; a tested enabled variant was rejected by calibration.
- Principal variations use a fixed triangular array (`pv_table_`, `pv_len_`)
  rather than per-node `std::vector` allocations. The final UCI PV is copied
  into `SearchStats` once per completed iteration.
- Eval cache: direct-mapped 32K-entry table in `SearchEngine`.
- Position key stack plus halfmove-clock bound for repetition detection.

### Front end (`main.cpp`, `uci.hpp`)

- Standard UCI loop with options for NNUE, PVS, null move, LMR, eval cache,
  MVV-LVA, singular extensions, SEE, LMP, futility, hash size and move overhead.
- Developer commands:
  - `--perft <depth> [fen] [divide]`
  - `--eval-batch` (reads FENs from stdin, prints breakdowns)
  - `--eval-bench <iterations> [fen]`

## Build configuration

- CMake target `NexusEngineV5`, version `5.0.0`, C++20.
- Warnings: `-Wall -Wextra -Wpedantic -Werror` on GCC/Clang; `/W4 /permissive-`
  on MSVC.
- `NEXUS_NATIVE=ON` adds `-march=native`. Disable for portable binaries; attack
  fallback is selected automatically.

## Data flow of a search node

1. Check repetition/limits and compute check status.
2. Probe transposition table; optional IID, RFP/razoring, singular and null
   move logic.
3. Generate legal moves from `LegalContext`.
4. Order moves using TT, promotions, MVV-LVA/SEE, killers, counter moves and
   history.
5. Recurse with make/unmake; update alpha, PV table, killers/history and TT.
6. At depth zero enter quiescence: stand-pat evaluation, legal tactical moves,
   SEE-based pruning and recursive captures.
