#pragma once

#include "chess/attacks.hpp"
#include "chess/bitboard.hpp"
#include "chess/position.hpp"
#include "chess/types.hpp"

#include <algorithm>
#include <array>
#include <bit>
#include <cstdlib>

namespace nexus {

constexpr int kMateScore = 30000;
constexpr int kMateThreshold = 29000;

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
    0, 5, 10, 20, 35, 60, 100, 0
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

}  // namespace detail

#ifndef NEXUS_EVAL_WEIGHTS_DEFINED
#define NEXUS_EVAL_WEIGHTS_DEFINED
constexpr int kEvalBias = 30;
constexpr int kPstWeight = 315;
constexpr int kMobilityWeight = 136;
constexpr int kPawnStructureWeight = 230;
constexpr int kKingSafetyWeight = 261;
constexpr int kBishopPairWeight = 317;
constexpr int kRookFilesWeight = 417;
constexpr int kCoordinationWeight = -389;
constexpr int kThreatsWeight = 840;
constexpr int kSpaceWeight = 553;
constexpr int kEndgameWeight = 230;
#endif

struct EvalBreakdown {
    int material = 0;
    int pst = 0;
    int mobility = 0;
    int pawn_structure = 0;
    int king_safety = 0;
    int bishop_pair = 0;
    int rook_files = 0;
    int coordination = 0;
    int threats = 0;
    int space = 0;
    int endgame = 0;
    int tempo = 0;

    constexpr int total() const noexcept {
        return material + tempo + kEvalBias +
               ((pst * kPstWeight +
                 mobility * kMobilityWeight +
                 pawn_structure * kPawnStructureWeight +
                 king_safety * kKingSafetyWeight +
                 bishop_pair * kBishopPairWeight +
                 rook_files * kRookFilesWeight +
                 coordination * kCoordinationWeight +
                 threats * kThreatsWeight +
                 space * kSpaceWeight +
                 endgame * kEndgameWeight) >> 8);
    }
};

namespace detail {

constexpr Bitboard adjacent_files(int file) noexcept {
    Bitboard mask = 0;
    if (file > 0) mask |= file_mask(file - 1);
    if (file < 7) mask |= file_mask(file + 1);
    return mask;
}

constexpr int evaluate_side_pawns(const Position& pos, Color us) noexcept {
    const Color them = other(us);
    const Bitboard our_pawns = pos.piece_bitboard(us, PieceType::Pawn);
    const Bitboard their_pawns = pos.piece_bitboard(them, PieceType::Pawn);
    int score = 0;

    Bitboard bb = our_pawns;
    while (bb) {
        const int sq = std::countr_zero(bb);
        bb &= bb - 1;
        const int f = sq & 7;
        const int r = sq >> 3;

        // Doubled pawn penalty
        if (std::popcount(our_pawns & file_mask(f)) > 1) {
            score -= 12;
        }
        // Isolated pawn penalty
        if ((our_pawns & adjacent_files(f)) == 0) {
            score -= 15;
        }
        // Connected (phalanx) pawn bonus
        if (f > 0 && (our_pawns & bit(make_square(f - 1, r)))) score += 5;
        if (f < 7 && (our_pawns & bit(make_square(f + 1, r)))) score += 5;
        // Passed pawn bonus
        const Bitboard front_ranks = (us == Color::White)
            ? (~Bitboard{0} << ((r + 1) * 8))
            : ((r > 0) ? ((Bitboard{1} << (r * 8)) - 1) : 0ULL);
        const Bitboard span = (file_mask(f) | adjacent_files(f)) & front_ranks;
        if ((their_pawns & span) == 0) {
            const int adv = (us == Color::White) ? r : (7 - r);
            score += 10 + kPassedPawnBonus[adv];
        }
    }
    return score;
}

constexpr int evaluate_side_pieces(const Position& pos, Color us, int& mob_out, int& rook_out, int& coord_out, int& threat_out) noexcept {
    const Color them = other(us);
    const Bitboard friendly = pos.color_bitboard(us);
    const Bitboard enemies = pos.color_bitboard(them);
    const Bitboard our_pawns = pos.piece_bitboard(us, PieceType::Pawn);
    const Bitboard their_pawns = pos.piece_bitboard(them, PieceType::Pawn);

    // Knights
    Bitboard kn = pos.piece_bitboard(us, PieceType::Knight);
    while (kn) {
        const Square sq = static_cast<Square>(std::countr_zero(kn));
        kn &= kn - 1;
        const Bitboard att = knight_attack(sq);
        mob_out += std::popcount(att & ~friendly) * 4;
        coord_out += std::popcount(att & friendly) * 2;
        if (att & (pos.piece_bitboard(them, PieceType::Rook) | pos.piece_bitboard(them, PieceType::Queen))) {
            threat_out += 15;
        }
    }

    // Bishops
    Bitboard bi = pos.piece_bitboard(us, PieceType::Bishop);
    while (bi) {
        const Square sq = static_cast<Square>(std::countr_zero(bi));
        bi &= bi - 1;
        const Bitboard att = bishop_attack(sq, pos.all_pieces);
        mob_out += std::popcount(att & ~friendly) * 3;
        coord_out += std::popcount(att & friendly) * 2;
        if (att & (pos.piece_bitboard(them, PieceType::Rook) | pos.piece_bitboard(them, PieceType::Queen))) {
            threat_out += 15;
        }
    }

    // Rooks
    Bitboard rk = pos.piece_bitboard(us, PieceType::Rook);
    while (rk) {
        const Square sq = static_cast<Square>(std::countr_zero(rk));
        rk &= rk - 1;
        const int f = file_of(sq);
        const Bitboard fmask = file_mask(f);
        if ((our_pawns & fmask) == 0) {
            rook_out += ((their_pawns & fmask) == 0) ? 20 : 10;
        }
        const Bitboard att = rook_attack(sq, pos.all_pieces);
        mob_out += std::popcount(att & ~friendly) * 2;
        coord_out += std::popcount(att & friendly) * 2;
        if (att & pos.piece_bitboard(them, PieceType::Queen)) {
            threat_out += 20;
        }
    }

    // Queens
    Bitboard qn = pos.piece_bitboard(us, PieceType::Queen);
    while (qn) {
        const Square sq = static_cast<Square>(std::countr_zero(qn));
        qn &= qn - 1;
        const Bitboard att = queen_attack(sq, pos.all_pieces);
        mob_out += std::popcount(att & ~friendly);
        coord_out += std::popcount(att & friendly);
    }

    (void)enemies;
    return 0;
}

constexpr int evaluate_king_safety(const Position& pos, Color us) noexcept {
    const Bitboard king_bb = pos.piece_bitboard(us, PieceType::King);
    if (king_bb == 0) return 0;
    const Square ksq = static_cast<Square>(std::countr_zero(king_bb));
    const int kf = file_of(ksq);
    const int kr = rank_of(ksq);
    const Bitboard our_pawns = pos.piece_bitboard(us, PieceType::Pawn);

    int score = 0;
    const int shield_rank = (us == Color::White) ? (kr + 1) : (kr - 1);
    if (shield_rank >= 0 && shield_rank < 8) {
        for (int df = -1; df <= 1; ++df) {
            const int nf = kf + df;
            if (nf >= 0 && nf < 8) {
                if (our_pawns & bit(make_square(nf, shield_rank))) {
                    score += 12;
                } else {
                    score -= 10;
                }
            }
        }
    }
    return score;
}

}  // namespace detail

/// Compute a detailed evaluation breakdown from `pos.side_to_move`'s point of view.
constexpr EvalBreakdown evaluate_detailed(const Position& pos) noexcept {
    EvalBreakdown b;

    int non_pawn_material = 0;
    for (int p = 1; p <= 4; ++p) {
        const PieceType type = static_cast<PieceType>(p);
        non_pawn_material += kPieceValues[p] *
            (std::popcount(pos.piece_bitboard(Color::White, type)) +
             std::popcount(pos.piece_bitboard(Color::Black, type)));
    }
    const int phase = std::min(non_pawn_material, detail::kMidgameMaterial);

    for (int p = 0; p < 6; ++p) {
        const PieceType type = static_cast<PieceType>(p);
        const int val = kPieceValues[p];

        Bitboard wbb = pos.piece_bitboard(Color::White, type);
        while (wbb) {
            const int sq = std::countr_zero(wbb);
            b.material += val;
            b.pst += (type == PieceType::King)
                ? detail::tapered_king_bonus(Color::White, sq, phase)
                : detail::pst_bonus(type, Color::White, sq);
            wbb &= wbb - 1;
        }

        Bitboard bbb = pos.piece_bitboard(Color::Black, type);
        while (bbb) {
            const int sq = std::countr_zero(bbb);
            b.material -= val;
            b.pst -= (type == PieceType::King)
                ? detail::tapered_king_bonus(Color::Black, sq, phase)
                : detail::pst_bonus(type, Color::Black, sq);
            bbb &= bbb - 1;
        }
    }

    b.pawn_structure = detail::evaluate_side_pawns(pos, Color::White) -
                       detail::evaluate_side_pawns(pos, Color::Black);

    const bool white_has_heavy_attackers = (pos.white_rooks | pos.white_queens) != 0;
    const bool black_has_heavy_attackers = (pos.black_rooks | pos.black_queens) != 0;
    b.king_safety =
        (black_has_heavy_attackers ? detail::evaluate_king_safety(pos, Color::White) : 0) -
        (white_has_heavy_attackers ? detail::evaluate_king_safety(pos, Color::Black) : 0);

    if (std::popcount(pos.white_bishops) >= 2) b.bishop_pair += 30;
    if (std::popcount(pos.black_bishops) >= 2) b.bishop_pair -= 30;

    int w_mob = 0, w_rook = 0, w_coord = 0, w_threat = 0;
    int b_mob = 0, b_rook = 0, b_coord = 0, b_threat = 0;
    detail::evaluate_side_pieces(pos, Color::White, w_mob, w_rook, w_coord, w_threat);
    detail::evaluate_side_pieces(pos, Color::Black, b_mob, b_rook, b_coord, b_threat);

    b.mobility = w_mob - b_mob;
    b.rook_files = w_rook - b_rook;
    b.coordination = w_coord - b_coord;
    b.threats = w_threat - b_threat;

    // Middlegame space (central ranks 3-6)
    if (non_pawn_material > 2000) {
        const Bitboard center_w = rank_mask(2) | rank_mask(3);
        const Bitboard center_b = rank_mask(4) | rank_mask(5);
        b.space = (std::popcount(pos.white_pieces & center_w) -
                   std::popcount(pos.black_pieces & center_b)) * 4;
    }

    // Endgame mop-up: drive the losing king towards the friendly king and the edge.
    if (non_pawn_material <= 2000 && std::abs(b.material) >= 300 &&
        pos.white_kings != 0 && pos.black_kings != 0) {
        const Square white_king = static_cast<Square>(std::countr_zero(pos.white_kings));
        const Square black_king = static_cast<Square>(std::countr_zero(pos.black_kings));
        const bool white_ahead = b.material > 0;
        const Square winning_king = white_ahead ? white_king : black_king;
        const Square losing_king = white_ahead ? black_king : white_king;
        const int king_distance =
            std::abs(file_of(winning_king) - file_of(losing_king)) +
            std::abs(rank_of(winning_king) - rank_of(losing_king));
        const int edge_distance = std::min({
            file_of(losing_king),
            7 - file_of(losing_king),
            rank_of(losing_king),
            7 - rank_of(losing_king)
        });
        const int mopup = (14 - king_distance) * 4 + (3 - edge_distance) * 6;
        b.endgame = white_ahead ? mopup : -mopup;
    }

    if (pos.side_to_move == Color::Black) {
        b.material = -b.material;
        b.pst = -b.pst;
        b.mobility = -b.mobility;
        b.pawn_structure = -b.pawn_structure;
        b.king_safety = -b.king_safety;
        b.bishop_pair = -b.bishop_pair;
        b.rook_files = -b.rook_files;
        b.coordination = -b.coordination;
        b.threats = -b.threats;
        b.space = -b.space;
        b.endgame = -b.endgame;
    }

    b.tempo = 10;
    return b;
}

/// Evaluate `pos` in centipawns from `pos.side_to_move`'s point of view.
constexpr int evaluate(const Position& pos) noexcept {
    return evaluate_detailed(pos).total();
}

}  // namespace nexus
