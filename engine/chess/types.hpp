#pragma once

#include <cstdint>
#include <string>
#include <string_view>

namespace nexus {

/// Side to move. White is 0 so a colour can index [2] tables later.
enum class Color : std::uint8_t { White = 0, Black = 1 };

constexpr Color other(Color color) noexcept {
    return color == Color::White ? Color::Black : Color::White;
}

enum class PieceType : std::uint8_t {
    Pawn = 0,
    Knight,
    Bishop,
    Rook,
    Queen,
    King,
    None
};

struct Piece {
    PieceType type = PieceType::None;
    Color color = Color::White;

    constexpr bool exists() const noexcept { return type != PieceType::None; }
};

/// Square index, little-endian rank-file: a1 = 0, h1 = 7, a8 = 56, h8 = 63.
/// File is the low 3 bits and rank is the next 3 bits.
/// Square::None is a parse failure. It is not a board square.
enum class Square : std::uint8_t {
    A1 = 0, B1, C1, D1, E1, F1, G1, H1,
    A2, B2, C2, D2, E2, F2, G2, H2,
    A3, B3, C3, D3, E3, F3, G3, H3,
    A4, B4, C4, D4, E4, F4, G4, H4,
    A5, B5, C5, D5, E5, F5, G5, H5,
    A6, B6, C6, D6, E6, F6, G6, H6,
    A7, B7, C7, D7, E7, F7, G7, H7,
    A8, B8, C8, D8, E8, F8, G8, H8,
    None = 64
};

constexpr int square_index(Square square) noexcept { return static_cast<int>(square); }

constexpr int file_of(Square square) noexcept { return square_index(square) & 7; }

constexpr int rank_of(Square square) noexcept { return square_index(square) >> 3; }

/// `file` and `rank` must each be in 0..7.
constexpr Square make_square(int file, int rank) noexcept {
    return static_cast<Square>(rank * 8 + file);
}

constexpr char file_char(Square square) noexcept {
    return static_cast<char>('a' + file_of(square));
}

constexpr char rank_char(Square square) noexcept {
    return static_cast<char>('1' + rank_of(square));
}

inline std::string square_to_string(Square square) {
    if (square == Square::None) {
        return "-";
    }
    return std::string{file_char(square), rank_char(square)};
}

inline Square square_from_string(std::string_view text) noexcept {
    if (text.size() != 2) {
        return Square::None;
    }
    const int file = static_cast<int>(text[0] - 'a');
    const int rank = static_cast<int>(text[1] - '1');
    if (file < 0 || file > 7 || rank < 0 || rank > 7) {
        return Square::None;
    }
    return make_square(file, rank);
}

}  // namespace nexus
