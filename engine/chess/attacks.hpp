#pragma once

#include "chess/bitboard.hpp"
#include "chess/types.hpp"

#include <array>

namespace nexus {

/// Knight attack masks for each square (precomputed).
constexpr std::array<Bitboard, 64> knight_attacks = [] {
    std::array<Bitboard, 64> table{};
    for (int sq = 0; sq < 64; ++sq) {
        const int file = sq & 7;
        const int rank = sq >> 3;
        Bitboard mask = 0;
        // Knight moves: ±2 files ±1 rank, or ±1 file ±2 ranks
        const int offsets[8][2] = {
            {-2, -1}, {-2, 1}, {-1, -2}, {-1, 2},
            {1, -2}, {1, 2}, {2, -1}, {2, 1}
        };
        for (const auto& [df, dr] : offsets) {
            const int nf = file + df;
            const int nr = rank + dr;
            if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
                mask |= bit(make_square(nf, nr));
            }
        }
        table[sq] = mask;
    }
    return table;
}();

/// King attack masks for each square (precomputed).
constexpr std::array<Bitboard, 64> king_attacks = [] {
    std::array<Bitboard, 64> table{};
    for (int sq = 0; sq < 64; ++sq) {
        const int file = sq & 7;
        const int rank = sq >> 3;
        Bitboard mask = 0;
        // King moves: one square in any direction (including diagonals)
        for (int df = -1; df <= 1; ++df) {
            for (int dr = -1; dr <= 1; ++dr) {
                if (df == 0 && dr == 0) continue;
                const int nf = file + df;
                const int nr = rank + dr;
                if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
                    mask |= bit(make_square(nf, nr));
                }
            }
        }
        table[sq] = mask;
    }
    return table;
}();

/// Get knight attacks from a square.
constexpr Bitboard knight_attack(Square square) noexcept {
    return knight_attacks[static_cast<int>(square)];
}

/// Get king attacks from a square.
constexpr Bitboard king_attack(Square square) noexcept {
    return king_attacks[static_cast<int>(square)];
}

/// Sliding piece attacks (bishop, rook, queen) considering blockers.
/// `occupied` is the bitboard of all pieces on the board.
/// For rook/queen, stops at the first piece in each direction.
/// For bishop/queen, stops at the first piece on each diagonal.

namespace detail {

/// North sliding (towards higher ranks). Returns squares from sq+8 up to edge or blocker.
constexpr Bitboard slide_north(Square square, Bitboard occupied) noexcept {
    Bitboard attacks = 0;
    int file = file_of(square);
    for (int rank = rank_of(square) + 1; rank < 8; ++rank) {
        Square target = make_square(file, rank);
        attacks |= bit(target);
        if (occupied & bit(target)) break;
    }
    return attacks;
}

/// South sliding (towards lower ranks).
constexpr Bitboard slide_south(Square square, Bitboard occupied) noexcept {
    Bitboard attacks = 0;
    int file = file_of(square);
    for (int rank = rank_of(square) - 1; rank >= 0; --rank) {
        Square target = make_square(file, rank);
        attacks |= bit(target);
        if (occupied & bit(target)) break;
    }
    return attacks;
}

/// East sliding (towards higher files).
constexpr Bitboard slide_east(Square square, Bitboard occupied) noexcept {
    Bitboard attacks = 0;
    int rank = rank_of(square);
    for (int file = file_of(square) + 1; file < 8; ++file) {
        Square target = make_square(file, rank);
        attacks |= bit(target);
        if (occupied & bit(target)) break;
    }
    return attacks;
}

/// West sliding (towards lower files).
constexpr Bitboard slide_west(Square square, Bitboard occupied) noexcept {
    Bitboard attacks = 0;
    int rank = rank_of(square);
    for (int file = file_of(square) - 1; file >= 0; --file) {
        Square target = make_square(file, rank);
        attacks |= bit(target);
        if (occupied & bit(target)) break;
    }
    return attacks;
}

/// Northeast sliding (higher file, higher rank).
constexpr Bitboard slide_northeast(Square square, Bitboard occupied) noexcept {
    Bitboard attacks = 0;
    int file = file_of(square) + 1;
    int rank = rank_of(square) + 1;
    while (file < 8 && rank < 8) {
        Square target = make_square(file, rank);
        attacks |= bit(target);
        if (occupied & bit(target)) break;
        ++file;
        ++rank;
    }
    return attacks;
}

/// Northwest sliding (lower file, higher rank).
constexpr Bitboard slide_northwest(Square square, Bitboard occupied) noexcept {
    Bitboard attacks = 0;
    int file = file_of(square) - 1;
    int rank = rank_of(square) + 1;
    while (file >= 0 && rank < 8) {
        Square target = make_square(file, rank);
        attacks |= bit(target);
        if (occupied & bit(target)) break;
        --file;
        ++rank;
    }
    return attacks;
}

/// Southeast sliding (higher file, lower rank).
constexpr Bitboard slide_southeast(Square square, Bitboard occupied) noexcept {
    Bitboard attacks = 0;
    int file = file_of(square) + 1;
    int rank = rank_of(square) - 1;
    while (file < 8 && rank >= 0) {
        Square target = make_square(file, rank);
        attacks |= bit(target);
        if (occupied & bit(target)) break;
        ++file;
        --rank;
    }
    return attacks;
}

/// Southwest sliding (lower file, lower rank).
constexpr Bitboard slide_southwest(Square square, Bitboard occupied) noexcept {
    Bitboard attacks = 0;
    int file = file_of(square) - 1;
    int rank = rank_of(square) - 1;
    while (file >= 0 && rank >= 0) {
        Square target = make_square(file, rank);
        attacks |= bit(target);
        if (occupied & bit(target)) break;
        --file;
        --rank;
    }
    return attacks;
}

}  // namespace detail

/// Rook attacks (orthogonal) with blockers.
constexpr Bitboard rook_attack(Square square, Bitboard occupied) noexcept {
    return detail::slide_north(square, occupied) |
           detail::slide_south(square, occupied) |
           detail::slide_east(square, occupied) |
           detail::slide_west(square, occupied);
}

/// Bishop attacks (diagonal) with blockers.
constexpr Bitboard bishop_attack(Square square, Bitboard occupied) noexcept {
    return detail::slide_northeast(square, occupied) |
           detail::slide_northwest(square, occupied) |
           detail::slide_southeast(square, occupied) |
           detail::slide_southwest(square, occupied);
}

/// Queen attacks (orthogonal + diagonal) with blockers.
constexpr Bitboard queen_attack(Square square, Bitboard occupied) noexcept {
    return rook_attack(square, occupied) | bishop_attack(square, occupied);
}

}  // namespace nexus
