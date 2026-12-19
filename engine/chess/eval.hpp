#pragma once

#include "chess/attacks.hpp"
#include "chess/bitboard.hpp"
#include "chess/eval_tables.hpp"
#include "chess/position.hpp"
#include "chess/types.hpp"

#include <algorithm>
#include <array>
#include <bit>
#include <cstdlib>

namespace nexus {

constexpr int kMateScore = 30000;
constexpr int kMateThreshold = 29000;

#ifndef NEXUS_EVAL_WEIGHTS_DEFINED
#define NEXUS_EVAL_WEIGHTS_DEFINED
constexpr int kEvalBias = 30;
constexpr int kPstWeight = 230;
constexpr int kMobilityWeight = 180;
constexpr int kPawnStructureWeight = 80;
constexpr int kKingSafetyWeight = 290;
constexpr int kKingAttackWeight = 320;
constexpr int kBishopPairWeight = 317;
constexpr int kRookFilesWeight = 400;
constexpr int kCoordinationWeight = 150;
constexpr int kThreatsWeight = 480;
constexpr int kSpaceWeight = 400;
constexpr int kEndgameWeight = 300;
#endif

struct EvalBreakdown {
    int material = 0;
    int pst = 0;
    int mobility = 0;
    int pawn_structure = 0;
    int king_safety = 0;
    int king_attack = 0;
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
                 king_attack * kKingAttackWeight +
                 bishop_pair * kBishopPairWeight +
                 rook_files * kRookFilesWeight +
                 coordination * kCoordinationWeight +
                 threats * kThreatsWeight +
                 space * kSpaceWeight +
                 endgame * kEndgameWeight) >> 8);
    }
};

namespace detail {

constexpr Bitboard kFileA = file_mask(0);
constexpr Bitboard kFileH = file_mask(7);

constexpr std::array<Bitboard, 8> make_adjacent_file_masks() noexcept {
    std::array<Bitboard, 8> table{};
    for (int f = 0; f < 8; ++f) {
        Bitboard mask = 0;
        if (f > 0) mask |= file_mask(f - 1);
        if (f < 7) mask |= file_mask(f + 1);
        table[f] = mask;
    }
    return table;
}
inline constexpr auto kAdjacentFileMasks = make_adjacent_file_masks();

constexpr std::array<Bitboard, 64> make_file_masks_by_square() noexcept {
    std::array<Bitboard, 64> table{};
    for (int sq = 0; sq < 64; ++sq) table[sq] = file_mask(sq & 7);
    return table;
}
inline constexpr auto kFileMasksBySquare = make_file_masks_by_square();

constexpr std::array<Bitboard, 64> make_same_file_masks() noexcept {
    std::array<Bitboard, 64> table{};
    for (int sq = 0; sq < 64; ++sq) table[sq] = file_mask(sq & 7) ^ bit(static_cast<Square>(sq));
    return table;
}
inline constexpr auto kSameFileMasks = make_same_file_masks();

constexpr std::array<Bitboard, 64> make_adjacent_masks_by_square() noexcept {
    std::array<Bitboard, 64> table{};
    for (int sq = 0; sq < 64; ++sq) table[sq] = kAdjacentFileMasks[sq & 7];
    return table;
}
inline constexpr auto kAdjacentMasksBySquare = make_adjacent_masks_by_square();

constexpr std::array<Bitboard, 64> make_king_zones() noexcept {
    std::array<Bitboard, 64> table{};
    for (int s = 0; s < 64; ++s) {
        const Square sq = static_cast<Square>(s);
        table[s] = king_attack(sq) | bit(sq);
    }
    return table;
}
inline constexpr auto kKingZones = make_king_zones();

struct PassedPawnInfo {
    Bitboard span = 0;
    int bonus = 0;
};

constexpr std::array<std::array<PassedPawnInfo, 64>, 2> make_passed_tables() noexcept {
    std::array<std::array<PassedPawnInfo, 64>, 2> table{};
    for (int c = 0; c < 2; ++c) {
        for (int sq = 0; sq < 64; ++sq) {
            const int f = sq & 7;
            const int r = sq >> 3;
            Bitboard front = 0;
            if (c == 0) {
                for (int rr = r + 1; rr < 8; ++rr) front |= rank_mask(rr);
            } else {
                for (int rr = 0; rr < r; ++rr) front |= rank_mask(rr);
            }
            const int adv = (c == 0) ? r : (7 - r);
            table[c][sq] = {(file_mask(f) | kAdjacentFileMasks[f]) & front,
                            10 + kPassedPawnBonus[adv]};
        }
    }
    return table;
}
inline constexpr auto kPassedTable = make_passed_tables();

constexpr std::array<std::array<Bitboard, 64>, 2> make_shield_masks() noexcept {
    std::array<std::array<Bitboard, 64>, 2> table{};
    for (int c = 0; c < 2; ++c) {
        for (int sq = 0; sq < 64; ++sq) {
            const int kf = sq & 7;
            const int kr = sq >> 3;
            const int sr = (c == 0) ? (kr + 1) : (kr - 1);
            Bitboard mask = 0;
            if (sr >= 0 && sr < 8) {
                for (int df = -1; df <= 1; ++df) {
                    const int nf = kf + df;
                    if (nf >= 0 && nf < 8) mask |= bit(make_square(nf, sr));
                }
            }
            table[c][sq] = mask;
        }
    }
    return table;
}
inline constexpr auto kShieldMasks = make_shield_masks();

constexpr std::array<std::array<int, 64>, 2> make_shield_counts() noexcept {
    std::array<std::array<int, 64>, 2> table{};
    for (int c = 0; c < 2; ++c) {
        for (int sq = 0; sq < 64; ++sq) {
            table[c][sq] = std::popcount(kShieldMasks[c][sq]);
        }
    }
    return table;
}
inline constexpr auto kShieldCounts = make_shield_counts();

constexpr Bitboard pawn_attack_map(Bitboard pawns, Color us) noexcept {
    if (us == Color::White) {
        return ((pawns & ~kFileA) << 7) | ((pawns & ~kFileH) << 9);
    }
    return ((pawns & ~kFileA) >> 9) | ((pawns & ~kFileH) >> 7);
}

constexpr int evaluate_side_pawns(
    Bitboard our_pawns, Bitboard their_pawns, Color us, int phase) noexcept {
    const std::array<PassedPawnInfo, 64>& passed = kPassedTable[static_cast<int>(us)];

    int score = 10 * std::popcount(our_pawns & ((our_pawns & ~kFileA) >> 1));

    const int passed_scale =
        256 + ((kMidgameMaterial - phase) * 128) / kMidgameMaterial;

    const Bitboard supported = our_pawns & pawn_attack_map(our_pawns, us);
    const Bitboard blocked = (us == Color::White)
        ? (their_pawns >> 8) & our_pawns
        : (their_pawns << 8) & our_pawns;
    score -= 12 * std::popcount(blocked & ~supported);

    Bitboard bb = our_pawns;
    while (bb) {
        const int sq = std::countr_zero(bb);
        bb &= bb - 1;
        if (our_pawns & kSameFileMasks[sq]) {
            score -= 10;
        }
        if ((our_pawns & kAdjacentMasksBySquare[sq]) == 0) {
            score -= 12;
        }
        const PassedPawnInfo& info = passed[sq];
        if ((their_pawns & info.span) == 0) {
            score += (info.bonus * passed_scale) >> 8;
        }
    }
    return score;
}

struct SideEval {
    int mob = 0;
    int rook = 0;
    int coord = 0;
    int king_attack = 0;
    Bitboard defended = 0;
    Bitboard pawn_att = 0;
    Bitboard att_n = 0;
    Bitboard att_b = 0;
    Bitboard att_r = 0;
    Bitboard att_q = 0;
};

constexpr void evaluate_side_pieces(
    Color us,
    Bitboard friendly,
    Bitboard our_pawns,
    Bitboard their_pawns,
    Bitboard enemy_pawn_attacks,
    Bitboard occupied,
    Bitboard knights,
    Bitboard bishops,
    Bitboard rooks,
    Bitboard queens,
    Bitboard enemy_king_zone,
    SideEval& out) noexcept {
    out.pawn_att = pawn_attack_map(our_pawns, us);
    out.defended |= out.pawn_att & friendly;
    out.coord += std::popcount(out.pawn_att & friendly);
    out.king_attack += std::popcount(out.pawn_att & enemy_king_zone);

    const Bitboard safe_mask = ~friendly & ~enemy_pawn_attacks;

    Bitboard bb = knights;
    while (bb) {
        const Square sq = static_cast<Square>(std::countr_zero(bb));
        bb &= bb - 1;
        const Bitboard att = knight_attack(sq);
        out.att_n |= att;
        out.defended |= att & friendly;
        out.mob += std::popcount(att & safe_mask) * 4;
        out.coord += std::popcount(att & friendly) * 2;
        if (att & enemy_king_zone) out.king_attack += 2;
    }

    bb = bishops;
    while (bb) {
        const Square sq = static_cast<Square>(std::countr_zero(bb));
        bb &= bb - 1;
        const Bitboard att = bishop_attack(sq, occupied);
        out.att_b |= att;
        out.defended |= att & friendly;
        out.mob += std::popcount(att & safe_mask) * 3;
        out.coord += std::popcount(att & friendly) * 2;
        if (att & enemy_king_zone) out.king_attack += 2;
    }

    bb = rooks;
    while (bb) {
        const int sq_index = std::countr_zero(bb);
        bb &= bb - 1;
        const Square sq = static_cast<Square>(sq_index);
        const Bitboard fmask = kFileMasksBySquare[sq_index];
        if ((our_pawns & fmask) == 0) {
            out.rook += ((their_pawns & fmask) == 0) ? 20 : 10;
        }
        const bool seventh = (us == Color::White) ? (rank_of(sq) == 6) : (rank_of(sq) == 1);
        if (seventh) out.rook += 15;
        const Bitboard att = rook_attack(sq, occupied);
        out.att_r |= att;
        out.defended |= att & friendly;
        out.mob += std::popcount(att & safe_mask) * 2;
        out.coord += std::popcount(att & friendly) * 2;
        if (att & enemy_king_zone) out.king_attack += 3;
    }

    bb = queens;
    while (bb) {
        const Square sq = static_cast<Square>(std::countr_zero(bb));
        bb &= bb - 1;
        const Bitboard att = queen_attack(sq, occupied);
        out.att_q |= att;
        out.defended |= att & friendly;
        out.mob += std::popcount(att & safe_mask);
        out.coord += std::popcount(att & friendly);
        if (att & enemy_king_zone) out.king_attack += 5;
    }
}

constexpr int king_attack_danger(int units, int missing_shield, int phase) noexcept {
    if (units <= 0) return 0;
    const int base = units * units * 5 + units * missing_shield * 10;
    const int scaled = base * (phase + 2400) / (kMidgameMaterial + 2400);
    return std::min(scaled, 1500);
}

constexpr int king_safety_for(
    Color us,
    int king_sq,
    Bitboard our_pawns,
    Bitboard their_pawns,
    bool enemy_heavy,
    int phase) noexcept {
    if (!enemy_heavy) return 0;
    const int dir = (us == Color::White) ? 1 : -1;
    const int kf = file_of(static_cast<Square>(king_sq));
    const int kr = rank_of(static_cast<Square>(king_sq));
    int present1 = 0;
    int present2 = 0;
    int files = 0;
    int score = 0;

    for (int df = -1; df <= 1; ++df) {
        const int f = kf + df;
        if (f < 0 || f > 7) continue;
        ++files;
        const int r1 = kr + dir;
        const int r2 = kr + 2 * dir;
        if (r1 >= 0 && r1 < 8 &&
            (our_pawns & bit(make_square(f, r1))) != 0) {
            ++present1;
        }
        if (r2 >= 0 && r2 < 8 &&
            (our_pawns & bit(make_square(f, r2))) != 0) {
            ++present2;
        }
        const Bitboard fmask = file_mask(f);
        if ((our_pawns & fmask) == 0) {
            score -= ((their_pawns & fmask) == 0) ? 18 : 10;
        }
    }

    score += present1 * 12 + present2 * 5 - (files - present1) * 14;

    if (phase > 2400) {
        if (us == Color::White && kr >= 1) score -= 35;
        if (us == Color::Black && kr <= 6) score -= 35;
    }
    return score;
}

constexpr int evaluate_threats(
    const SideEval& us,
    const SideEval& them,
    Bitboard enemy_pawns,
    Bitboard enemy_knights,
    Bitboard enemy_bishops,
    Bitboard enemy_rooks,
    Bitboard enemy_queens) noexcept {
    const Bitboard enemy_minors = enemy_knights | enemy_bishops;
    const Bitboard enemy_all = enemy_pawns | enemy_minors | enemy_rooks | enemy_queens;
    int score = 0;

    const Bitboard pawn_hits = us.pawn_att & enemy_all;
    score += std::popcount(pawn_hits & enemy_pawns);
    score += std::popcount(pawn_hits & enemy_minors) * 7;
    score += std::popcount(pawn_hits & enemy_rooks) * 12;
    score += std::popcount(pawn_hits & enemy_queens) * 16;

    const Bitboard minor_att = us.att_n | us.att_b;
    const Bitboard minor_hits = minor_att & enemy_all;
    score += std::popcount(minor_hits & enemy_pawns) * 2;
    score += std::popcount(minor_hits & enemy_rooks) * 12;
    score += std::popcount(minor_hits & enemy_queens) * 16;
    score += std::popcount(minor_hits & enemy_minors) * 4;

    const Bitboard rook_hits = us.att_r & enemy_all;
    score += std::popcount(rook_hits & enemy_pawns) * 2;
    score += std::popcount(rook_hits & enemy_queens) * 18;
    score += std::popcount(rook_hits & enemy_rooks) * 6;
    score += std::popcount(rook_hits & enemy_minors) * 6;

    const Bitboard queen_hits = us.att_q & (enemy_minors | enemy_rooks);
    score += std::popcount(queen_hits) * 4;

    const Bitboard all_att = us.pawn_att | minor_att | us.att_r | us.att_q;
    const Bitboard hanging = all_att & enemy_all & ~them.defended;
    score += std::popcount(hanging & enemy_pawns) * 8;
    score += std::popcount(hanging & enemy_minors) * 6;
    score += std::popcount(hanging & enemy_rooks) * 12;
    score += std::popcount(hanging & enemy_queens) * 18;

    return std::min(score, 90);
}

inline constexpr Bitboard kSpaceZone =
    (file_mask(2) | file_mask(3) | file_mask(4) | file_mask(5)) &
    (rank_mask(3) | rank_mask(4));

}  // namespace detail

/// Compute a detailed evaluation breakdown from `pos.side_to_move`'s point of view.
constexpr EvalBreakdown evaluate_detailed(const Position& pos) noexcept {
    EvalBreakdown b;

    const int non_pawn_material = pos.non_pawn_material;
    const int phase = std::min(non_pawn_material, detail::kMidgameMaterial);

    b.material = pos.material_score;

    int pst = pos.pst_score;
    if (pos.white_kings != 0) {
        const int sq = static_cast<int>(std::countr_zero(pos.white_kings));
        pst += (detail::kKingMg[0][sq] * phase +
                detail::kKingEg[0][sq] * (detail::kMidgameMaterial - phase)) /
               detail::kMidgameMaterial;
    }
    if (pos.black_kings != 0) {
        const int sq = static_cast<int>(std::countr_zero(pos.black_kings));
        pst -= (detail::kKingMg[1][sq] * phase +
                detail::kKingEg[1][sq] * (detail::kMidgameMaterial - phase)) /
               detail::kMidgameMaterial;
    }
    b.pst = pst;

    b.pawn_structure = detail::evaluate_side_pawns(
                           pos.white_pawns, pos.black_pawns, Color::White, phase) -
                       detail::evaluate_side_pawns(
                           pos.black_pawns, pos.white_pawns, Color::Black, phase);

    const Bitboard white_rq = pos.white_rooks | pos.white_queens;
    const Bitboard black_rq = pos.black_rooks | pos.black_queens;
    const bool has_white_king = pos.white_kings != 0;
    const bool has_black_king = pos.black_kings != 0;
    const int white_king_sq = has_white_king
        ? static_cast<int>(std::countr_zero(pos.white_kings)) : 0;
    const int black_king_sq = has_black_king
        ? static_cast<int>(std::countr_zero(pos.black_kings)) : 0;
    const Bitboard white_king_zone = has_white_king
        ? detail::kKingZones[white_king_sq] : 0;
    const Bitboard black_king_zone = has_black_king
        ? detail::kKingZones[black_king_sq] : 0;
    const Bitboard white_king_attack_zone =
        (white_king_zone & ~pos.white_pieces) | pos.white_kings;
    const Bitboard black_king_attack_zone =
        (black_king_zone & ~pos.black_pieces) | pos.black_kings;

    const int white_shield_present = has_white_king
        ? std::popcount(pos.white_pawns & detail::kShieldMasks[0][white_king_sq]) : 0;
    const int black_shield_present = has_black_king
        ? std::popcount(pos.black_pawns & detail::kShieldMasks[1][black_king_sq]) : 0;
    const int white_missing_shield = has_white_king
        ? detail::kShieldCounts[0][white_king_sq] - white_shield_present : 0;
    const int black_missing_shield = has_black_king
        ? detail::kShieldCounts[1][black_king_sq] - black_shield_present : 0;

    b.king_safety =
        detail::king_safety_for(Color::White, white_king_sq, pos.white_pawns,
                                pos.black_pawns, black_rq != 0 && has_white_king, phase) -
        detail::king_safety_for(Color::Black, black_king_sq, pos.black_pawns,
                                pos.white_pawns, white_rq != 0 && has_black_king, phase);

    if ((pos.white_bishops & (pos.white_bishops - 1)) != 0) b.bishop_pair += 30;
    if ((pos.black_bishops & (pos.black_bishops - 1)) != 0) b.bishop_pair -= 30;

    detail::SideEval w{};
    detail::SideEval bk{};
    detail::evaluate_side_pieces(
        Color::White, pos.white_pieces, pos.white_pawns, pos.black_pawns,
        detail::pawn_attack_map(pos.black_pawns, Color::Black),
        pos.all_pieces, pos.white_knights, pos.white_bishops, pos.white_rooks,
        pos.white_queens, black_king_attack_zone, w);
    detail::evaluate_side_pieces(
        Color::Black, pos.black_pieces, pos.black_pawns, pos.white_pawns,
        detail::pawn_attack_map(pos.white_pawns, Color::White),
        pos.all_pieces, pos.black_knights, pos.black_bishops, pos.black_rooks,
        pos.black_queens, white_king_attack_zone, bk);

    b.king_attack =
        detail::king_attack_danger(w.king_attack, black_missing_shield, phase) -
        detail::king_attack_danger(bk.king_attack, white_missing_shield, phase);

    b.mobility = w.mob - bk.mob;
    b.rook_files = w.rook - bk.rook;
    b.coordination = w.coord - bk.coord;
    b.threats =
        static_cast<int>(detail::evaluate_threats(
            w, bk, pos.black_pawns, pos.black_knights, pos.black_bishops,
            pos.black_rooks, pos.black_queens)) -
        static_cast<int>(detail::evaluate_threats(
            bk, w, pos.white_pawns, pos.white_knights, pos.white_bishops,
            pos.white_rooks, pos.white_queens));

    if (non_pawn_material > 2000) {
        const Bitboard white_nonpawns = pos.white_pieces & ~pos.white_pawns;
        const Bitboard black_nonpawns = pos.black_pieces & ~pos.black_pawns;
        const int w_space = std::popcount(pos.white_pawns & detail::kSpaceZone) * 2 +
                            std::popcount(white_nonpawns & detail::kSpaceZone);
        const int b_space = std::popcount(pos.black_pawns & detail::kSpaceZone) * 2 +
                            std::popcount(black_nonpawns & detail::kSpaceZone);
        b.space = (w_space - b_space) * 3;
    }

    if (non_pawn_material <= 2200 && std::abs(b.material) >= 200 &&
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
        const int mopup = (14 - king_distance) * 8 + (3 - edge_distance) * 12;
        b.endgame = white_ahead ? mopup : -mopup;
    }

    if (pos.side_to_move == Color::Black) {
        b.material = -b.material;
        b.pst = -b.pst;
        b.mobility = -b.mobility;
        b.pawn_structure = -b.pawn_structure;
        b.king_safety = -b.king_safety;
        b.king_attack = -b.king_attack;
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




