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

/// Return true if `sq` is attacked by any piece of `by_color`.
constexpr bool is_square_attacked(const Position& pos, Square sq, Color by_color) noexcept {
    // Pawn attacks: a pawn of `by_color` attacks `sq` if `sq` is diagonally in front of it.
    const int f = file_of(sq);
    const int r = rank_of(sq);
    const Bitboard pawns = pos.piece_bitboard(by_color, PieceType::Pawn);
    const int pawn_rank = (by_color == Color::White) ? (r - 1) : (r + 1);
    if (pawn_rank >= 0 && pawn_rank < 8) {
        if (f > 0 && (pawns & bit(make_square(f - 1, pawn_rank)))) return true;
        if (f < 7 && (pawns & bit(make_square(f + 1, pawn_rank)))) return true;
    }

    if (knight_attack(sq) & pos.piece_bitboard(by_color, PieceType::Knight)) return true;
    if (king_attack(sq) & pos.piece_bitboard(by_color, PieceType::King)) return true;

    const Bitboard queens = pos.piece_bitboard(by_color, PieceType::Queen);
    const Bitboard bishops = pos.piece_bitboard(by_color, PieceType::Bishop) | queens;
    if (bishop_attack(sq, pos.all_pieces) & bishops) return true;

    const Bitboard rooks = pos.piece_bitboard(by_color, PieceType::Rook) | queens;
    if (rook_attack(sq, pos.all_pieces) & rooks) return true;

    return false;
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

/// Return true for a capture, en-passant capture, or promotion move.
constexpr bool is_tactical_move(const Position& pos, Move move) noexcept {
    const Square to = to_square(move);
    return is_promotion(move) ||
           (pos.color_bitboard(other(pos.side_to_move)) & bit(to)) != 0 ||
           (is_special(move) && to == pos.en_passant);
}

/// Generate all legal moves for the side to move.
inline void generate_legal_moves(Position& pos, MoveList& list) noexcept {
    MoveList pseudo;
    generate_pseudo_legal_moves(pos, pseudo);
    list.clear();

    const Color us = pos.side_to_move;
    UndoInfo undo;
    for (Move m : pseudo) {
        make_move(pos, m, undo);
        if (!in_check(pos, us)) {
            list.push_back(m);
        }
        unmake_move(pos, m, undo);
    }
}

/// Generate legal captures and promotions without testing quiet moves for legality.
inline void generate_legal_tactical_moves(Position& pos, MoveList& list) noexcept {
    MoveList pseudo;
    generate_pseudo_legal_moves(pos, pseudo);
    list.clear();

    const Color us = pos.side_to_move;
    UndoInfo undo;
    for (Move move : pseudo) {
        if (!is_tactical_move(pos, move)) continue;
        make_move(pos, move, undo);
        if (!in_check(pos, us)) {
            list.push_back(move);
        }
        unmake_move(pos, move, undo);
    }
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
