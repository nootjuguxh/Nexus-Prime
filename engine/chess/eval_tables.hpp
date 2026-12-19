#pragma once

#include "chess/types.hpp"

#include <array>
#include <cstdint>

namespace nexus {

constexpr std::array<int, 6> kPieceValues = {
    100,    // Pawn
    320,    // Knight
    330,    // Bishop
    500,    // Rook
    900,    // Queen
    20000   // King
};

constexpr int piece_value(PieceType type) noexcept {
    const int idx = static_cast<int>(type);
    return (idx >= 0 && idx < 6) ? kPieceValues[idx] : 0;
}

namespace detail {

// Piece-square tables from White's perspective (a1=0 .. h8=63).
constexpr std::array<int, 64> kPawnPST = {
     0,  0,  0,  0,  0,  0,  0,  0,
     5, 10, 10,-20,-20, 10, 10,  5,
     5, -5,-10,  0,  0,-10, -5,  5,
     0,  0,  0, 20, 20,  0,  0,  0,
     5,  5, 10, 25, 25, 10,  5,  5,
    10, 10, 20, 30, 30, 20, 10, 10,
    50, 50, 50, 50, 50, 50, 50, 50,
     0,  0,  0,  0,  0,  0,  0,  0
};

constexpr std::array<int, 64> kKnightPST = {
    -50,-40,-30,-30,-30,-30,-40,-50,
    -40,-20,  0,  5,  5,  0,-20,-40,
    -30,  5, 10, 15, 15, 10,  5,-30,
    -30,  0, 15, 20, 20, 15,  0,-30,
    -30,  5, 15, 20, 20, 15,  5,-30,
    -30,  0, 10, 15, 15, 10,  0,-30,
    -40,-20,  0,  0,  0,  0,-20,-40,
    -50,-40,-30,-30,-30,-30,-40,-50
};

constexpr std::array<int, 64> kBishopPST = {
    -20,-10,-10,-10,-10,-10,-10,-20,
    -10,  5,  0,  0,  0,  0,  5,-10,
    -10, 10, 10, 10, 10, 10, 10,-10,
    -10,  0, 10, 10, 10, 10,  0,-10,
    -10,  5,  5, 10, 10,  5,  5,-10,
    -10,  0,  5, 10, 10,  5,  0,-10,
    -10,  0,  0,  0,  0,  0,  0,-10,
    -20,-10,-10,-10,-10,-10,-10,-20
};

constexpr std::array<int, 64> kRookPST = {
     0,  0,  0,  5,  5,  0,  0,  0,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
     5, 10, 10, 10, 10, 10, 10,  5,
     0,  0,  0,  0,  0,  0,  0,  0
};

constexpr std::array<int, 64> kQueenPST = {
    -20,-10,-10, -5, -5,-10,-10,-20,
    -10,  0,  5,  0,  0,  0,  0,-10,
    -10,  5,  5,  5,  5,  5,  0,-10,
      0,  0,  5,  5,  5,  5,  0, -5,
     -5,  0,  5,  5,  5,  5,  0, -5,
    -10,  0,  5,  5,  5,  5,  0,-10,
    -10,  0,  0,  0,  0,  0,  0,-10,
    -20,-10,-10, -5, -5,-10,-10,-20
};

constexpr std::array<int, 64> kKingPST = {
     20, 30, 10,  0,  0, 10, 30, 20,
     20, 20,  0,  0,  0,  0, 20, 20,
    -10,-20,-20,-20,-20,-20,-20,-10,
    -20,-30,-30,-40,-40,-30,-30,-20,
    -30,-40,-40,-50,-50,-40,-40,-30,
    -30,-40,-40,-50,-50,-40,-40,-30,
    -30,-40,-40,-50,-50,-40,-40,-30,
    -30,-40,-40,-50,-50,-40,-40,-30
};

constexpr std::array<int, 64> kKingEndgamePST = {
    -50,-30,-30,-30,-30,-30,-30,-50,
    -30,-30,  0,  0,  0,  0,-30,-30,
    -30,-10, 20, 30, 30, 20,-10,-30,
    -30,-10, 30, 40, 40, 30,-10,-30,
    -30,-10, 30, 40, 40, 30,-10,-30,
    -30,-10, 20, 30, 30, 20,-10,-30,
    -30,-20,-10,  0,  0,-10,-20,-30,
    -50,-40,-30,-20,-20,-30,-40,-50
};

constexpr int kMidgameMaterial = 6400;

/// Blend the middlegame and endgame king tables by remaining non-pawn material.
constexpr int tapered_king_bonus(Color color, int sq, int phase) noexcept {
    const int idx = (color == Color::White) ? sq : (sq ^ 56);
    return (kKingPST[idx] * phase +
            kKingEndgamePST[idx] * (kMidgameMaterial - phase)) / kMidgameMaterial;
}

constexpr std::array<int, 8> kPassedPawnBonus = {
    0, 8, 16, 28, 50, 85, 140, 0
};

constexpr int pst_bonus(PieceType type, Color color, int sq) noexcept {
    const int idx = (color == Color::White) ? sq : (sq ^ 56);
    switch (type) {
        case PieceType::Pawn:   return kPawnPST[idx];
        case PieceType::Knight: return kKnightPST[idx];
        case PieceType::Bishop: return kBishopPST[idx];
        case PieceType::Rook:   return kRookPST[idx];
        case PieceType::Queen:  return kQueenPST[idx];
        case PieceType::King:   return kKingPST[idx];
        default:                return 0;
    }
}

/// Colour-specific piece-square tables (PST only, not material).
constexpr std::array<std::array<std::array<int, 64>, 6>, 2> make_pst_tables() noexcept {
    std::array<std::array<std::array<int, 64>, 6>, 2> table{};
    for (int c = 0; c < 2; ++c) {
        for (int p = 0; p < 6; ++p) {
            for (int sq = 0; sq < 64; ++sq) {
                table[c][p][sq] = pst_bonus(static_cast<PieceType>(p),
                                            static_cast<Color>(c), sq);
            }
        }
    }
    return table;
}
inline constexpr auto kPstTables = make_pst_tables();

constexpr std::array<std::array<int, 64>, 2> make_king_tables(const std::array<int, 64>& src) noexcept {
    std::array<std::array<int, 64>, 2> table{};
    for (int c = 0; c < 2; ++c) {
        for (int sq = 0; sq < 64; ++sq) {
            table[c][sq] = src[(c == 0) ? sq : (sq ^ 56)];
        }
    }
    return table;
}
inline constexpr auto kKingMg = make_king_tables(kKingPST);
inline constexpr auto kKingEg = make_king_tables(kKingEndgamePST);

/// Signed PST values indexed directly by mailbox code (0 = empty, 1..6 White,
/// 7..12 Black). King entries are zero because they are tapered separately.
constexpr std::array<std::array<int, 64>, 13> make_signed_pst_tables() noexcept {
    std::array<std::array<int, 64>, 13> table{};
    for (int c = 0; c < 2; ++c) {
        for (int p = 0; p < 5; ++p) {
            const int sign = (c == 0) ? 1 : -1;
            for (int sq = 0; sq < 64; ++sq) {
                table[1 + c * 6 + p][sq] = sign * kPstTables[c][p][sq];
            }
        }
    }
    return table;
}
inline constexpr auto kPstSigned = make_signed_pst_tables();

/// Signed non-king material indexed by mailbox code. Kings are excluded to
/// match the evaluation's material term.
constexpr std::array<int, 13> make_signed_material() noexcept {
    std::array<int, 13> table{};
    for (int c = 0; c < 2; ++c) {
        for (int p = 0; p < 5; ++p) {
            const int sign = (c == 0) ? 1 : -1;
            table[1 + c * 6 + p] = sign * kPieceValues[p];
        }
    }
    return table;
}
inline constexpr auto kSignedMaterial = make_signed_material();

/// Non-pawn material contributed by each mailbox code, counted for both sides.
constexpr std::array<int, 13> make_phase_values() noexcept {
    std::array<int, 13> table{};
    for (int c = 0; c < 2; ++c) {
        for (int p = 1; p < 5; ++p) {
            table[1 + c * 6 + p] = kPieceValues[p];
        }
    }
    return table;
}
inline constexpr auto kPhaseValues = make_phase_values();

}  // namespace detail

}  // namespace nexus
