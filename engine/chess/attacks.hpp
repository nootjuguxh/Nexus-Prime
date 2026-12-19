#pragma once

#include "chess/bitboard.hpp"
#include "chess/types.hpp"

#include <array>
#include <bit>
#include <cstdint>
#include <type_traits>

#if defined(__BMI2__) && (defined(__x86_64__) || defined(__i386__))
#define NEXUS_HAS_PEXT 1
#include <immintrin.h>
#endif

namespace nexus {

/// Knight attack masks for each square (precomputed).
constexpr std::array<Bitboard, 64> knight_attacks = [] {
    std::array<Bitboard, 64> table{};
    for (int sq = 0; sq < 64; ++sq) {
        const int file = sq & 7;
        const int rank = sq >> 3;
        Bitboard mask = 0;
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

/// Pawn attack masks by color and square. pawn_attacks[color][sq] is the
/// bitboard of squares attacked by a pawn of `color` standing on `sq`.
constexpr std::array<std::array<Bitboard, 64>, 2> pawn_attacks = [] {
    std::array<std::array<Bitboard, 64>, 2> table{};
    for (int sq = 0; sq < 64; ++sq) {
        const int f = sq & 7;
        const int r = sq >> 3;
        if (r < 7) {
            Bitboard mask = 0;
            if (f > 0) mask |= bit(make_square(f - 1, r + 1));
            if (f < 7) mask |= bit(make_square(f + 1, r + 1));
            table[0][sq] = mask;
        }
        if (r > 0) {
            Bitboard mask = 0;
            if (f > 0) mask |= bit(make_square(f - 1, r - 1));
            if (f < 7) mask |= bit(make_square(f + 1, r - 1));
            table[1][sq] = mask;
        }
    }
    return table;
}();

/// Squares from which a pawn of `color` attacks `sq`.
constexpr Bitboard pawn_attackers_to(Color color, Square sq) noexcept {
    return pawn_attacks[color == Color::White ? 1 : 0][square_index(sq)];
}

/// Get knight attacks from a square.
constexpr Bitboard knight_attack(Square square) noexcept {
    return knight_attacks[static_cast<int>(square)];
}

/// Get king attacks from a square.
constexpr Bitboard king_attack(Square square) noexcept {
    return king_attacks[static_cast<int>(square)];
}

/// Direction indices. The first four directions increase square index and use
/// the least-significant blocker; the last four decrease square index and use
/// the most-significant blocker.
enum Direction : int {
    North = 0, East = 1, NorthEast = 2, NorthWest = 3,
    South = 4, West = 5, SouthEast = 6, SouthWest = 7
};

/// Ray bitboard for every direction and origin square: all squares strictly
/// ahead in that direction.
constexpr std::array<std::array<Bitboard, 64>, 8> ray_table = [] {
    std::array<std::array<Bitboard, 64>, 8> table{};
    constexpr int df[8] = {0, 1, 1, -1, 0, -1, 1, -1};
    constexpr int dr[8] = {1, 0, 1, 1, -1, 0, -1, -1};
    for (int d = 0; d < 8; ++d) {
        for (int sq = 0; sq < 64; ++sq) {
            int f = sq & 7;
            int r = sq >> 3;
            Bitboard mask = 0;
            while (true) {
                f += df[d];
                r += dr[d];
                if (f < 0 || f > 7 || r < 0 || r > 7) break;
                mask |= bit(make_square(f, r));
            }
            table[d][sq] = mask;
        }
    }
    return table;
}();

/// Squares strictly between two aligned squares; zero when they are not on a
/// common rank, file or diagonal.
constexpr std::array<std::array<Bitboard, 64>, 64> between_table = [] {
    std::array<std::array<Bitboard, 64>, 64> table{};
    for (int a = 0; a < 64; ++a) {
        const int fa = a & 7;
        const int ra = a >> 3;
        for (int b = 0; b < 64; ++b) {
            if (a == b) continue;
            const int fb = b & 7;
            const int rb = b >> 3;
            const int df = fb - fa;
            const int dr = rb - ra;
            int sf = 0;
            int sr = 0;
            if (df == 0) {
                sf = 0;
                sr = dr > 0 ? 1 : -1;
            } else if (dr == 0) {
                sf = df > 0 ? 1 : -1;
                sr = 0;
            } else if (df == dr || df == -dr) {
                sf = df > 0 ? 1 : -1;
                sr = dr > 0 ? 1 : -1;
            } else {
                continue;
            }
            Bitboard mask = 0;
            int f = fa + sf;
            int r = ra + sr;
            while (f != fb || r != rb) {
                mask |= bit(make_square(f, r));
                f += sf;
                r += sr;
            }
            table[a][b] = mask;
        }
    }
    return table;
}();

/// All squares on the common rank, file or diagonal through `a` and `b`
/// (including both endpoints); zero when not aligned.
constexpr std::array<std::array<Bitboard, 64>, 64> line_table = [] {
    std::array<std::array<Bitboard, 64>, 64> table{};
    for (int a = 0; a < 64; ++a) {
        const int fa = a & 7;
        const int ra = a >> 3;
        for (int b = 0; b < 64; ++b) {
            if (a == b) continue;
            const int fb = b & 7;
            const int rb = b >> 3;
            const int df = fb - fa;
            const int dr = rb - ra;
            int sf = 0;
            int sr = 0;
            if (df == 0) {
                sr = 1;
            } else if (dr == 0) {
                sf = 1;
            } else if (df == dr || df == -dr) {
                sf = 1;
                sr = dr * df > 0 ? 1 : -1;
            } else {
                continue;
            }
            Bitboard mask = 0;
            int f = fa;
            int r = ra;
            while (f >= 0 && f < 8 && r >= 0 && r < 8) {
                f -= sf;
                r -= sr;
                if (f < 0 || f > 7 || r < 0 || r > 7) break;
            }
            f += sf;
            r += sr;
            while (f >= 0 && f < 8 && r >= 0 && r < 8) {
                mask |= bit(make_square(f, r));
                f += sf;
                r += sr;
            }
            table[a][b] = mask;
        }
    }
    return table;
}();

namespace detail {

/// Sliding attack along one ray using the classical ray-XOR technique:
/// find the nearest blocker and remove everything strictly beyond it.
template <int Dir>
constexpr Bitboard ray_attack(Square square, Bitboard occupied) noexcept {
    const int sq = square_index(square);
    const Bitboard ray = ray_table[Dir][sq];
    const Bitboard blockers = ray & occupied;
    if (blockers == 0) return ray;
    if constexpr (Dir <= NorthWest) {
        return ray ^ ray_table[Dir][static_cast<int>(std::countr_zero(blockers))];
    } else {
        const int blocker = 63 - std::countl_zero(blockers);
        return ray ^ ray_table[Dir][blocker];
    }
}

constexpr Bitboard classical_rook(Square square, Bitboard occupied) noexcept {
    return ray_attack<North>(square, occupied) | ray_attack<East>(square, occupied) |
           ray_attack<South>(square, occupied) | ray_attack<West>(square, occupied);
}

constexpr Bitboard classical_bishop(Square square, Bitboard occupied) noexcept {
    return ray_attack<NorthEast>(square, occupied) | ray_attack<NorthWest>(square, occupied) |
           ray_attack<SouthEast>(square, occupied) | ray_attack<SouthWest>(square, occupied);
}

}  // namespace detail

#ifdef NEXUS_HAS_PEXT
namespace detail {

struct PextTables {
    std::array<std::array<Bitboard, 4096>, 64> rook{};
    std::array<std::array<Bitboard, 512>, 64> bishop{};
    std::array<Bitboard, 64> rook_mask{};
    std::array<Bitboard, 64> bishop_mask{};
};

PextTables make_pext_tables() noexcept {
    PextTables table{};
    constexpr Bitboard kRank0 = rank_mask(0);
    constexpr Bitboard kRank7 = rank_mask(7);
    constexpr Bitboard kFile0 = file_mask(0);
    constexpr Bitboard kFile7 = file_mask(7);
    constexpr Bitboard kNE = kRank7 | kFile7;
    constexpr Bitboard kNW = kRank7 | kFile0;
    constexpr Bitboard kSE = kRank0 | kFile7;
    constexpr Bitboard kSW = kRank0 | kFile0;

    for (int s = 0; s < 64; ++s) {
        const Square square = static_cast<Square>(s);
        const Bitboard rmask =
            (ray_table[North][s] & ~kRank7) |
            (ray_table[East][s] & ~kFile7) |
            (ray_table[South][s] & ~kRank0) |
            (ray_table[West][s] & ~kFile0);
        const Bitboard bmask =
            (ray_table[NorthEast][s] & ~kNE) |
            (ray_table[NorthWest][s] & ~kNW) |
            (ray_table[SouthEast][s] & ~kSE) |
            (ray_table[SouthWest][s] & ~kSW);
        table.rook_mask[s] = rmask;
        table.bishop_mask[s] = bmask;

        const int rbits = std::popcount(rmask);
        for (int i = 0; i < (1 << rbits); ++i) {
            Bitboard occ = 0;
            Bitboard m = rmask;
            for (int b = 0; b < rbits; ++b) {
                const int sq = std::countr_zero(m);
                m &= m - 1;
                if (i & (1 << b)) occ |= bit(static_cast<Square>(sq));
            }
            table.rook[s][i] = classical_rook(square, occ);
        }

        const int bbits = std::popcount(bmask);
        for (int i = 0; i < (1 << bbits); ++i) {
            Bitboard occ = 0;
            Bitboard m = bmask;
            for (int b = 0; b < bbits; ++b) {
                const int sq = std::countr_zero(m);
                m &= m - 1;
                if (i & (1 << b)) occ |= bit(static_cast<Square>(sq));
            }
            table.bishop[s][i] = classical_bishop(square, occ);
        }
    }
    return table;
}

inline const PextTables kPext = make_pext_tables();

}  // namespace detail
#endif

/// Rook attacks (orthogonal) with blockers.
constexpr Bitboard rook_attack(Square square, Bitboard occupied) noexcept {
#ifdef NEXUS_HAS_PEXT
    if (!std::is_constant_evaluated()) {
        const int s = square_index(square);
        return detail::kPext.rook[s][static_cast<int>(
            _pext_u64(occupied, detail::kPext.rook_mask[s]))];
    }
#endif
    return detail::classical_rook(square, occupied);
}

/// Bishop attacks (diagonal) with blockers.
constexpr Bitboard bishop_attack(Square square, Bitboard occupied) noexcept {
#ifdef NEXUS_HAS_PEXT
    if (!std::is_constant_evaluated()) {
        const int s = square_index(square);
        return detail::kPext.bishop[s][static_cast<int>(
            _pext_u64(occupied, detail::kPext.bishop_mask[s]))];
    }
#endif
    return detail::classical_bishop(square, occupied);
}

/// Queen attacks (orthogonal + diagonal) with blockers.
constexpr Bitboard queen_attack(Square square, Bitboard occupied) noexcept {
    return rook_attack(square, occupied) | bishop_attack(square, occupied);
}

}  // namespace nexus
