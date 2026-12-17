#pragma once

#include "chess/types.hpp"

#include <bit>
#include <cstdint>

namespace nexus {

/// One bit per square. Bit 0 is a1, matching Square's index.
using Bitboard = std::uint64_t;

constexpr Bitboard kEmptyBoard = 0;
constexpr Bitboard kFullBoard = ~Bitboard{0};

/// Precondition: `square` is a real square, not Square::None.
/// A shift of 64 on a 64-bit word is undefined, so None must not be passed.
constexpr Bitboard bit(Square square) noexcept {
    return Bitboard{1} << static_cast<unsigned>(square_index(square));
}

constexpr int popcount(Bitboard board) noexcept { return std::popcount(board); }

/// Bits of one file. `file` must be 0..7 (a..h).
constexpr Bitboard file_mask(int file) noexcept {
    return Bitboard{0x0101010101010101ULL} << file;
}

/// Bits of one rank. `rank` must be 0..7 (rank 1..8).
constexpr Bitboard rank_mask(int rank) noexcept { return Bitboard{0xFFULL} << (rank * 8); }

}  // namespace nexus
