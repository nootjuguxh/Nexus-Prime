#pragma once

#include "chess/attacks.hpp"
#include "chess/bitboard.hpp"
#include "chess/move.hpp"
#include "chess/position.hpp"
#include "chess/types.hpp"

#include <array>
#include <bit>
#include <cstdint>
#include <span>
#include <type_traits>

namespace nexus {

/// Fixed-capacity stack-allocated move list (max legal moves in a chess position is 218).
struct MoveList {
    std::array<Move, 256> moves{};
    int count = 0;

    constexpr void clear() noexcept { count = 0; }
    constexpr void push_back(Move m) noexcept { moves[count++] = m; }
    constexpr int size() const noexcept { return count; }
    constexpr bool empty() const noexcept { return count == 0; }

    constexpr Move operator[](int idx) const noexcept { return moves[idx]; }
    constexpr const Move* begin() const noexcept { return moves.data(); }
    constexpr const Move* end() const noexcept { return moves.data() + count; }
    constexpr Move* begin() noexcept { return moves.data(); }
    constexpr Move* end() noexcept { return moves.data() + count; }
};

/// Return true if `sq` is attacked by any piece of `by_color`, using `occupied`
/// for sliding attacks. Enemy piece bitboards are taken from the position.
constexpr bool is_square_attacked_occ(
    const Position& pos, Square sq, Color by_color, Bitboard occupied) noexcept {
    if (pawn_attackers_to(by_color, sq) & pos.piece_bitboard(by_color, PieceType::Pawn)) return true;
    if (knight_attack(sq) & pos.piece_bitboard(by_color, PieceType::Knight)) return true;
    if (king_attack(sq) & pos.piece_bitboard(by_color, PieceType::King)) return true;

    const Bitboard queens = pos.piece_bitboard(by_color, PieceType::Queen);
    if (bishop_attack(sq, occupied) &
        (pos.piece_bitboard(by_color, PieceType::Bishop) | queens)) {
        return true;
    }
    if (rook_attack(sq, occupied) &
        (pos.piece_bitboard(by_color, PieceType::Rook) | queens)) {
        return true;
    }
    return false;
}

/// Return true if `sq` is attacked by any piece of `by_color`.
constexpr bool is_square_attacked(const Position& pos, Square sq, Color by_color) noexcept {
    return is_square_attacked_occ(pos, sq, by_color, pos.all_pieces);
}

/// Return true if `color`'s king is currently in check.
constexpr bool in_check(const Position& pos, Color color) noexcept {
    const Bitboard king_bb = pos.piece_bitboard(color, PieceType::King);
    if (king_bb == 0) return false;
    const Square king_sq = static_cast<Square>(std::countr_zero(king_bb));
    return is_square_attacked(pos, king_sq, other(color));
}

/// Return true if the side to move is in check.
constexpr bool in_check(const Position& pos) noexcept {
    return in_check(pos, pos.side_to_move);
}

namespace detail {

constexpr void add_promotions(Square from, Square to, MoveList& list) noexcept {
    list.push_back(make_promotion_move(from, to, PieceType::Queen));
    list.push_back(make_promotion_move(from, to, PieceType::Rook));
    list.push_back(make_promotion_move(from, to, PieceType::Bishop));
    list.push_back(make_promotion_move(from, to, PieceType::Knight));
}

/// Nearest blocker along a ray direction.
template <int Dir>
constexpr Square nearest_square(Bitboard blockers) noexcept {
    if constexpr (Dir <= NorthWest) {
        return static_cast<Square>(std::countr_zero(blockers));
    } else {
        return static_cast<Square>(63 - std::countl_zero(blockers));
    }
}

/// Squares strictly beyond `sq` along direction `Dir`.
template <int Dir>
constexpr Bitboard beyond(Square sq, Bitboard blockers_on_ray) noexcept {
    const Bitboard beyond_sq = ray_table[Dir][square_index(sq)];
    return blockers_on_ray & beyond_sq;
}

}  // namespace detail

/// Generate pseudo-legal pawn moves for the side to move.
constexpr void generate_pawn_moves(const Position& pos, MoveList& list) noexcept {
    const Color us = pos.side_to_move;
    const Color them = other(us);
    const Bitboard pawns = pos.piece_bitboard(us, PieceType::Pawn);
    const Bitboard enemies = pos.color_bitboard(them);
    const Bitboard empty = ~pos.all_pieces;

    const int push_dir = (us == Color::White) ? 1 : -1;
    const int start_rank = (us == Color::White) ? 1 : 6;
    const int promo_rank = (us == Color::White) ? 7 : 0;

    Bitboard bb = pawns;
    while (bb) {
        const Square from = static_cast<Square>(std::countr_zero(bb));
        bb &= bb - 1;

        const int f = file_of(from);
        const int r = rank_of(from);
        const int next_r = r + push_dir;

        // Single push
        if (next_r >= 0 && next_r < 8) {
            const Square to = make_square(f, next_r);
            if (empty & bit(to)) {
                if (next_r == promo_rank) {
                    detail::add_promotions(from, to, list);
                } else {
                    list.push_back(make_move(from, to));
                    // Double push from starting rank
                    if (r == start_rank) {
                        const Square to2 = make_square(f, r + 2 * push_dir);
                        if (empty & bit(to2)) {
                            list.push_back(make_move(from, to2));
                        }
                    }
                }
            }

            // Captures (left and right)
            for (int df : {-1, 1}) {
                const int nf = f + df;
                if (nf < 0 || nf >= 8) continue;
                const Square cap_sq = make_square(nf, next_r);
                if (enemies & bit(cap_sq)) {
                    if (next_r == promo_rank) {
                        detail::add_promotions(from, cap_sq, list);
                    } else {
                        list.push_back(make_move(from, cap_sq));
                    }
                } else if (cap_sq == pos.en_passant && pos.en_passant != Square::None) {
                    list.push_back(make_special_move(from, cap_sq));
                }
            }
        }
    }
}

/// Generate pseudo-legal moves for a non-pawn, non-king piece type.
constexpr void generate_piece_moves(const Position& pos, PieceType type, MoveList& list) noexcept {
    const Color us = pos.side_to_move;
    const Bitboard friendly = pos.color_bitboard(us);
    Bitboard bb = pos.piece_bitboard(us, type);

    while (bb) {
        const Square from = static_cast<Square>(std::countr_zero(bb));
        bb &= bb - 1;

        Bitboard targets = 0;
        switch (type) {
            case PieceType::Knight: targets = knight_attack(from); break;
            case PieceType::Bishop: targets = bishop_attack(from, pos.all_pieces); break;
            case PieceType::Rook:   targets = rook_attack(from, pos.all_pieces); break;
            case PieceType::Queen:  targets = queen_attack(from, pos.all_pieces); break;
            default: break;
        }

        targets &= ~friendly;
        while (targets) {
            const Square to = static_cast<Square>(std::countr_zero(targets));
            targets &= targets - 1;
            list.push_back(make_move(from, to));
        }
    }
}

/// Generate pseudo-legal king moves (including castling) for the side to move.
constexpr void generate_king_moves(const Position& pos, MoveList& list) noexcept {
    const Color us = pos.side_to_move;
    const Color them = other(us);
    const Bitboard king_bb = pos.piece_bitboard(us, PieceType::King);
    if (king_bb == 0) return;

    const Square from = static_cast<Square>(std::countr_zero(king_bb));
    Bitboard targets = king_attack(from) & ~pos.color_bitboard(us);
    while (targets) {
        const Square to = static_cast<Square>(std::countr_zero(targets));
        targets &= targets - 1;
        list.push_back(make_move(from, to));
    }

    // Castling
    if (us == Color::White && from == Square::E1 && !is_square_attacked(pos, Square::E1, them)) {
        if (has_castling(pos.castling, Castling::WhiteKing)) {
            if (!(pos.all_pieces & (bit(Square::F1) | bit(Square::G1))) &&
                !is_square_attacked(pos, Square::F1, them) &&
                !is_square_attacked(pos, Square::G1, them)) {
                list.push_back(make_special_move(Square::E1, Square::G1));
            }
        }
        if (has_castling(pos.castling, Castling::WhiteQueen)) {
            if (!(pos.all_pieces & (bit(Square::D1) | bit(Square::C1) | bit(Square::B1))) &&
                !is_square_attacked(pos, Square::D1, them) &&
                !is_square_attacked(pos, Square::C1, them)) {
                list.push_back(make_special_move(Square::E1, Square::C1));
            }
        }
    } else if (us == Color::Black && from == Square::E8 && !is_square_attacked(pos, Square::E8, them)) {
        if (has_castling(pos.castling, Castling::BlackKing)) {
            if (!(pos.all_pieces & (bit(Square::F8) | bit(Square::G8))) &&
                !is_square_attacked(pos, Square::F8, them) &&
                !is_square_attacked(pos, Square::G8, them)) {
                list.push_back(make_special_move(Square::E8, Square::G8));
            }
        }
        if (has_castling(pos.castling, Castling::BlackQueen)) {
            if (!(pos.all_pieces & (bit(Square::D8) | bit(Square::C8) | bit(Square::B8))) &&
                !is_square_attacked(pos, Square::D8, them) &&
                !is_square_attacked(pos, Square::C8, them)) {
                list.push_back(make_special_move(Square::E8, Square::C8));
            }
        }
    }
}

/// Generate all pseudo-legal moves for the side to move.
constexpr void generate_pseudo_legal_moves(const Position& pos, MoveList& list) noexcept {
    list.clear();
    generate_pawn_moves(pos, list);
    generate_piece_moves(pos, PieceType::Knight, list);
    generate_piece_moves(pos, PieceType::Bishop, list);
    generate_piece_moves(pos, PieceType::Rook, list);
    generate_piece_moves(pos, PieceType::Queen, list);
    generate_king_moves(pos, list);
}

/// Generate pseudo-legal captures, en-passant captures and promotions only.
/// Used by quiescence so quiet moves are never materialized or filtered.
constexpr void generate_tactical_moves(const Position& pos, MoveList& list) noexcept {
    list.clear();
    const Color us = pos.side_to_move;
    const Color them = other(us);
    const Bitboard enemies = pos.color_bitboard(them);
    const Bitboard empty = ~pos.all_pieces;

    const int push_dir = (us == Color::White) ? 1 : -1;
    const int promo_rank = (us == Color::White) ? 7 : 0;

    Bitboard bb = pos.piece_bitboard(us, PieceType::Pawn);
    while (bb) {
        const Square from = static_cast<Square>(std::countr_zero(bb));
        bb &= bb - 1;
        const int f = file_of(from);
        const int next_r = rank_of(from) + push_dir;
        if (next_r < 0 || next_r >= 8) continue;

        if (next_r == promo_rank) {
            const Square push_to = make_square(f, next_r);
            if (empty & bit(push_to)) {
                detail::add_promotions(from, push_to, list);
            }
        }

        for (int df : {-1, 1}) {
            const int nf = f + df;
            if (nf < 0 || nf >= 8) continue;
            const Square to = make_square(nf, next_r);
            if (enemies & bit(to)) {
                if (next_r == promo_rank) {
                    detail::add_promotions(from, to, list);
                } else {
                    list.push_back(make_move(from, to));
                }
            } else if (to == pos.en_passant && pos.en_passant != Square::None) {
                list.push_back(make_special_move(from, to));
            }
        }
    }

    for (PieceType type : {PieceType::Knight, PieceType::Bishop,
                           PieceType::Rook, PieceType::Queen}) {
        Bitboard pieces = pos.piece_bitboard(us, type);
        while (pieces) {
            const Square from = static_cast<Square>(std::countr_zero(pieces));
            pieces &= pieces - 1;
            Bitboard targets = 0;
            switch (type) {
                case PieceType::Knight: targets = knight_attack(from); break;
                case PieceType::Bishop: targets = bishop_attack(from, pos.all_pieces); break;
                case PieceType::Rook:   targets = rook_attack(from, pos.all_pieces); break;
                case PieceType::Queen:  targets = queen_attack(from, pos.all_pieces); break;
                default: break;
            }
            targets &= enemies;
            while (targets) {
                const Square to = static_cast<Square>(std::countr_zero(targets));
                targets &= targets - 1;
                list.push_back(make_move(from, to));
            }
        }
    }

    const Bitboard king_bb = pos.piece_bitboard(us, PieceType::King);
    if (king_bb != 0) {
        const Square from = static_cast<Square>(std::countr_zero(king_bb));
        Bitboard targets = king_attack(from) & enemies;
        while (targets) {
            const Square to = static_cast<Square>(std::countr_zero(targets));
            targets &= targets - 1;
            list.push_back(make_move(from, to));
        }
    }
}

/// Return true for a capture, en-passant capture, or promotion move.
constexpr bool is_tactical_move(const Position& pos, Move move) noexcept {
    const Square to = to_square(move);
    return is_promotion(move) ||
           (pos.color_bitboard(other(pos.side_to_move)) & bit(to)) != 0 ||
           (is_special(move) && to == pos.en_passant);
}

namespace detail {

/// Precomputed per-position legality information: checkers, check-evasion
/// mask, pinned pieces and the king square.
struct LegalContext {
    Color us = Color::White;
    Color them = Color::Black;
    Square king_sq = Square::None;
    Bitboard checkers = 0;
    Bitboard check_mask = ~Bitboard{0};
    Bitboard pinned = 0;
    bool double_check = false;
};

/// Bitboard of enemy pieces giving check to the side to move. This is the
/// expensive part of legality detection, so callers may compute it once and
/// pass it to make_legal_context().
inline Bitboard compute_checkers(const Position& pos) noexcept {
    const Color us = pos.side_to_move;
    const Color them = other(us);
    const Bitboard king_bb = pos.piece_bitboard(us, PieceType::King);
    if (king_bb == 0) return 0;
    const Square king_sq = static_cast<Square>(std::countr_zero(king_bb));

    const Bitboard occupied = pos.all_pieces;
    const Bitboard their_diag =
        pos.piece_bitboard(them, PieceType::Bishop) |
        pos.piece_bitboard(them, PieceType::Queen);
    const Bitboard their_orth =
        pos.piece_bitboard(them, PieceType::Rook) |
        pos.piece_bitboard(them, PieceType::Queen);

    Bitboard checkers =
        pawn_attackers_to(them, king_sq) & pos.piece_bitboard(them, PieceType::Pawn);
    checkers |= knight_attack(king_sq) & pos.piece_bitboard(them, PieceType::Knight);
    checkers |= king_attack(king_sq) & pos.piece_bitboard(them, PieceType::King);
    checkers |= bishop_attack(king_sq, occupied) & their_diag;
    checkers |= rook_attack(king_sq, occupied) & their_orth;
    return checkers;
}

inline LegalContext make_legal_context(const Position& pos, Bitboard checkers) noexcept {
    LegalContext ctx;
    ctx.us = pos.side_to_move;
    ctx.them = other(ctx.us);

    const Bitboard king_bb = pos.piece_bitboard(ctx.us, PieceType::King);
    if (king_bb == 0) {
        ctx.check_mask = 0;
        return ctx;
    }
    ctx.king_sq = static_cast<Square>(std::countr_zero(king_bb));
    ctx.checkers = checkers;
    ctx.double_check = (checkers & (checkers - 1)) != 0;

    if (checkers == 0) {
        ctx.check_mask = ~Bitboard{0};
    } else if (!ctx.double_check) {
        const Square checker_sq = static_cast<Square>(std::countr_zero(checkers));
        ctx.check_mask =
            between_table[square_index(ctx.king_sq)][square_index(checker_sq)] | bit(checker_sq);
    } else {
        ctx.check_mask = 0;
    }

    const Bitboard occupied = pos.all_pieces;
    const Bitboard their_diag =
        pos.piece_bitboard(ctx.them, PieceType::Bishop) |
        pos.piece_bitboard(ctx.them, PieceType::Queen);
    const Bitboard their_orth =
        pos.piece_bitboard(ctx.them, PieceType::Rook) |
        pos.piece_bitboard(ctx.them, PieceType::Queen);

    // Pinned pieces: nearest own blocker on a king ray with an enemy slider behind it.
    const Bitboard our_pieces = pos.color_bitboard(ctx.us);
    const int king_idx = square_index(ctx.king_sq);

    const auto scan_direction = [&](auto dir_tag, Bitboard snipers) {
        constexpr int Dir = decltype(dir_tag)::value;
        const Bitboard ray = ray_table[Dir][king_idx];
        const Bitboard blockers = ray & occupied;
        if (blockers == 0) return;
        const Square first = nearest_square<Dir>(blockers);
        if ((our_pieces & bit(first)) == 0) return;
        const Bitboard rest = ray_table[Dir][square_index(first)] & occupied;
        if (rest == 0) return;
        const Square second = nearest_square<Dir>(rest);
        if (snipers & bit(second)) {
            ctx.pinned |= bit(first);
        }
    };

    scan_direction(std::integral_constant<int, North>{}, their_orth);
    scan_direction(std::integral_constant<int, East>{}, their_orth);
    scan_direction(std::integral_constant<int, South>{}, their_orth);
    scan_direction(std::integral_constant<int, West>{}, their_orth);
    scan_direction(std::integral_constant<int, NorthEast>{}, their_diag);
    scan_direction(std::integral_constant<int, NorthWest>{}, their_diag);
    scan_direction(std::integral_constant<int, SouthEast>{}, their_diag);
    scan_direction(std::integral_constant<int, SouthWest>{}, their_diag);

    return ctx;
}

inline LegalContext make_legal_context(const Position& pos) noexcept {
    return make_legal_context(pos, compute_checkers(pos));
}

/// Validate an en-passant candidate by simulating the double pawn removal on
/// the occupancy used for attack detection.
inline bool en_passant_is_legal(
    const Position& pos, const LegalContext& ctx, Move move) noexcept {
    const Square from = from_square(move);
    const Square to = to_square(move);
    const Bitboard captured_sq = (ctx.us == Color::White)
        ? bit(make_square(file_of(to), rank_of(to) - 1))
        : bit(make_square(file_of(to), rank_of(to) + 1));
    const Bitboard occupied =
        (pos.all_pieces ^ bit(from) ^ captured_sq) | bit(to);

    if (pawn_attackers_to(ctx.them, ctx.king_sq) &
        (pos.piece_bitboard(ctx.them, PieceType::Pawn) & ~captured_sq)) {
        return false;
    }
    if (knight_attack(ctx.king_sq) & pos.piece_bitboard(ctx.them, PieceType::Knight)) {
        return false;
    }
    if (king_attack(ctx.king_sq) & pos.piece_bitboard(ctx.them, PieceType::King)) {
        return false;
    }
    const Bitboard queens = pos.piece_bitboard(ctx.them, PieceType::Queen);
    if (bishop_attack(ctx.king_sq, occupied) &
        (pos.piece_bitboard(ctx.them, PieceType::Bishop) | queens)) {
        return false;
    }
    if (rook_attack(ctx.king_sq, occupied) &
        (pos.piece_bitboard(ctx.them, PieceType::Rook) | queens)) {
        return false;
    }
    return true;
}

inline void filter_legal_moves(
    const Position& pos, const MoveList& pseudo, MoveList& out, bool tactical_only,
    const LegalContext& ctx) noexcept {
    out.clear();

    for (Move move : pseudo) {
        if (tactical_only && !is_tactical_move(pos, move)) continue;

        const Square from = from_square(move);
        const Square to = to_square(move);

        if (from == ctx.king_sq) {
            const bool is_castle =
                is_special(move) && !is_promotion(move) &&
                pos.piece_at(from).type == PieceType::King;
            if (is_castle) {
                // The generator already verified empty squares and safe transit.
                out.push_back(move);
                continue;
            }
            const Bitboard occupied = pos.all_pieces ^ bit(from);
            if (!is_square_attacked_occ(pos, to, ctx.them, occupied)) {
                out.push_back(move);
            }
            continue;
        }

        const bool en_passant_capture =
            is_special(move) && !is_promotion(move) &&
            pos.piece_at(from).type == PieceType::Pawn;
        if (en_passant_capture) {
            // En passant removes a pawn that is not on the destination square,
            // so it can evade check or expose a pin without the destination
            // lying on the check mask/king line. Verify it by simulation.
            if (en_passant_is_legal(pos, ctx, move)) out.push_back(move);
            continue;
        }

        if (ctx.double_check) continue;
        if (ctx.pinned & bit(from)) {
            if ((line_table[square_index(ctx.king_sq)][square_index(from)] & bit(to)) == 0) {
                continue;
            }
        }
        if ((ctx.check_mask & bit(to)) == 0) continue;
        out.push_back(move);
    }
}

inline void filter_legal_moves(
    const Position& pos, const MoveList& pseudo, MoveList& out, bool tactical_only) noexcept {
    filter_legal_moves(pos, pseudo, out, tactical_only, make_legal_context(pos));
}

}  // namespace detail

using LegalContext = detail::LegalContext;
using detail::compute_checkers;
using detail::make_legal_context;

/// Generate all legal moves for the side to move using a precomputed context.
inline void generate_legal_moves(
    const Position& pos, MoveList& list, const LegalContext& ctx) noexcept {
    MoveList pseudo;
    generate_pseudo_legal_moves(pos, pseudo);
    detail::filter_legal_moves(pos, pseudo, list, false, ctx);
}

/// Generate all legal moves for the side to move.
inline void generate_legal_moves(Position& pos, MoveList& list) noexcept {
    MoveList pseudo;
    generate_pseudo_legal_moves(pos, pseudo);
    detail::filter_legal_moves(pos, pseudo, list, false, make_legal_context(pos));
}

/// Generate legal captures and promotions using a precomputed context and a
/// tactical-only pseudo generator.
inline void generate_legal_tactical_moves(
    const Position& pos, MoveList& list, const LegalContext& ctx) noexcept {
    MoveList pseudo;
    generate_tactical_moves(pos, pseudo);
    detail::filter_legal_moves(pos, pseudo, list, false, ctx);
}

/// Generate legal captures and promotions without testing quiet moves for legality.
inline void generate_legal_tactical_moves(Position& pos, MoveList& list) noexcept {
    MoveList pseudo;
    generate_tactical_moves(pos, pseudo);
    detail::filter_legal_moves(pos, pseudo, list, false, make_legal_context(pos));
}

/// Return true if the side to move is in checkmate.
inline bool is_checkmate(Position& pos) noexcept {
    if (!in_check(pos)) return false;
    MoveList legal;
    generate_legal_moves(pos, legal);
    return legal.empty();
}

/// Return true if the side to move is in stalemate.
inline bool is_stalemate(Position& pos) noexcept {
    if (in_check(pos)) return false;
    MoveList legal;
    generate_legal_moves(pos, legal);
    return legal.empty();
}

/// Return true if the 50-move rule draw threshold (100 halfmoves) has been reached.
constexpr bool is_fifty_move_draw(const Position& pos) noexcept {
    return pos.halfmove_clock >= 100;
}

/// Return true if `current_key` has appeared at least 3 times in `history` (including itself).
inline bool is_threefold_repetition(std::uint64_t current_key,
                                      std::span<const std::uint64_t> history) noexcept {
    int count = 0;
    for (std::uint64_t key : history) {
        if (key == current_key) {
            ++count;
            if (count >= 3) return true;
        }
    }
    return false;
}

/// Count leaf nodes at `depth` from `pos` (perft).
inline std::uint64_t perft(Position& pos, int depth) noexcept {
    if (depth == 0) return 1;

    MoveList legal;
    generate_legal_moves(pos, legal);
    if (depth == 1) return static_cast<std::uint64_t>(legal.size());

    std::uint64_t nodes = 0;
    UndoInfo undo;
    for (Move m : legal) {
        make_move(pos, m, undo);
        nodes += perft(pos, depth - 1);
        unmake_move(pos, m, undo);
    }
    return nodes;
}

}  // namespace nexus
