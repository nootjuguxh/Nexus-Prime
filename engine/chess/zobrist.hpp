#pragma once

#include "chess/types.hpp"

#include <array>
#include <cstdint>

namespace nexus::zobrist {

namespace detail {

constexpr std::uint64_t splitmix64(std::uint64_t& state) noexcept {
    state += 0x9E3779B97F4A7C15ULL;
    std::uint64_t z = state;
    z = (z ^ (z >> 30)) * 0xBF58476D1CE4E5B9ULL;
    z = (z ^ (z >> 27)) * 0x94D049BB133111EBULL;
    return z ^ (z >> 31);
}

struct Tables {
    std::array<std::array<std::array<std::uint64_t, 64>, 6>, 2> piece{};
    std::uint64_t side = 0;
    std::array<std::uint64_t, 16> castling{};
    std::array<std::uint64_t, 8> ep_file{};
};

constexpr Tables make_tables() noexcept {
    Tables t{};
    std::uint64_t seed = 0x4E45585553303130ULL;  // "NEXUS010"
    for (int c = 0; c < 2; ++c) {
        for (int p = 0; p < 6; ++p) {
            for (int sq = 0; sq < 64; ++sq) {
                t.piece[c][p][sq] = splitmix64(seed);
            }
        }
    }
    t.side = splitmix64(seed);
    for (int i = 0; i < 16; ++i) {
        t.castling[i] = splitmix64(seed);
    }
    for (int f = 0; f < 8; ++f) {
        t.ep_file[f] = splitmix64(seed);
    }
    return t;
}

inline constexpr Tables kTables = make_tables();

}  // namespace detail

constexpr std::uint64_t piece_key(Color color, PieceType type, Square square) noexcept {
    const int piece = static_cast<int>(type);
    if (piece < 0 || piece >= 6) return 0;
    return detail::kTables.piece[static_cast<int>(color)][piece][square_index(square)];
}

constexpr std::uint64_t side_key() noexcept {
    return detail::kTables.side;
}

constexpr std::uint64_t castling_key(std::uint8_t rights) noexcept {
    return detail::kTables.castling[rights & 0xF];
}

constexpr std::uint64_t ep_key(Square square) noexcept {
    return detail::kTables.ep_file[file_of(square)];
}

}  // namespace nexus::zobrist
