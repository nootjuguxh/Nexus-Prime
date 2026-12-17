#pragma once

#include "chess/types.hpp"

#include <cstdint>

namespace nexus {

/// Move encoding: 16-bit move word.
/// Bits 0-5: from square (0-63)
/// Bits 6-11: to square (0-63)
/// Bits 12-14: promotion piece (0=none, 1=knight, 2=bishop, 3=rook, 4=queen)
/// Bit 15: special flag (castling or en passant)
using Move = std::uint16_t;

constexpr Move kNoMove = 0;

namespace detail {

constexpr int kFromShift = 0;
constexpr int kToShift = 6;
constexpr int kPromotionShift = 12;
constexpr int kSpecialShift = 15;

constexpr Move kFromMask = 0x3F;      // 6 bits
constexpr Move kToMask = 0x3F;       // 6 bits
constexpr Move kPromotionMask = 0x7; // 3 bits
constexpr Move kSpecialMask = 0x1;   // 1 bit

}  // namespace detail

/// Encode a normal move (no promotion, no special).
constexpr Move make_move(Square from, Square to) noexcept {
    return static_cast<Move>(
        (static_cast<Move>(square_index(from)) << detail::kFromShift) |
        (static_cast<Move>(square_index(to)) << detail::kToShift)
    );
}

/// Encode a promotion move.
constexpr Move make_promotion_move(Square from, Square to, PieceType promotion) noexcept {
    return static_cast<Move>(
        (static_cast<Move>(square_index(from)) << detail::kFromShift) |
        (static_cast<Move>(square_index(to)) << detail::kToShift) |
        (static_cast<Move>(promotion) << detail::kPromotionShift)  // Store promotion directly: 1=knight, 2=bishop, 3=rook, 4=queen
    );
}

/// Encode a special move (castling or en passant).
constexpr Move make_special_move(Square from, Square to) noexcept {
    return static_cast<Move>(
        (static_cast<Move>(square_index(from)) << detail::kFromShift) |
        (static_cast<Move>(square_index(to)) << detail::kToShift) |
        (Move{1} << detail::kSpecialShift)
    );
}

/// Extract the from square.
constexpr Square from_square(Move move) noexcept {
    return static_cast<Square>((move >> detail::kFromShift) & detail::kFromMask);
}

/// Extract the to square.
constexpr Square to_square(Move move) noexcept {
    return static_cast<Square>((move >> detail::kToShift) & detail::kToMask);
}

/// Extract the promotion piece (returns PieceType::None if not a promotion).
constexpr PieceType promotion_piece(Move move) noexcept {
    const int promo = (move >> detail::kPromotionShift) & detail::kPromotionMask;
    if (promo == 0) return PieceType::None;
    return static_cast<PieceType>(promo);  // Direct mapping: 1=knight, 2=bishop, 3=rook, 4=queen
}

/// Check if this is a special move (castling or en passant).
constexpr bool is_special(Move move) noexcept {
    return (move >> detail::kSpecialShift) & detail::kSpecialMask;
}

/// Check if this is a promotion move.
constexpr bool is_promotion(Move move) noexcept {
    return promotion_piece(move) != PieceType::None;
}

/// Convert a move to a string (e.g., "e2e4", "a7a8q").
inline std::string move_to_string(Move move) {
    if (move == kNoMove) {
        return "0000";
    }
    std::string result = square_to_string(from_square(move)) + square_to_string(to_square(move));
    if (is_promotion(move)) {
        const PieceType promo = promotion_piece(move);
        const char promo_char = [](PieceType p) {
            switch (p) {
                case PieceType::Knight: return 'n';
                case PieceType::Bishop: return 'b';
                case PieceType::Rook: return 'r';
                case PieceType::Queen: return 'q';
                default: return '\0';
            }
        }(promo);
        if (promo_char) {
            result += promo_char;
        }
    }
    return result;
}

}  // namespace nexus
