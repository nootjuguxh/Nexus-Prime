#pragma once

#include "chess/bitboard.hpp"
#include "chess/move.hpp"
#include "chess/types.hpp"
#include "chess/zobrist.hpp"

#include <bit>
#include <cmath>
#include <cstdint>
#include <string>
#include <string_view>

namespace nexus {

/// Castling rights flags.
enum class Castling : std::uint8_t {
    None = 0,
    WhiteKing = 1 << 0,
    WhiteQueen = 1 << 1,
    BlackKing = 1 << 2,
    BlackQueen = 1 << 3
};

constexpr Castling operator|(Castling a, Castling b) noexcept {
    return static_cast<Castling>(static_cast<std::uint8_t>(a) | static_cast<std::uint8_t>(b));
}

constexpr Castling operator&(Castling a, Castling b) noexcept {
    return static_cast<Castling>(static_cast<std::uint8_t>(a) & static_cast<std::uint8_t>(b));
}

constexpr Castling operator~(Castling a) noexcept {
    return static_cast<Castling>(~static_cast<std::uint8_t>(a));
}

constexpr bool has_castling(Castling rights, Castling flag) noexcept {
    return (rights & flag) != Castling::None;
}

/// Chess position state.
struct Position {
    // Piece bitboards by color and type
    Bitboard white_pawns = 0;
    Bitboard white_knights = 0;
    Bitboard white_bishops = 0;
    Bitboard white_rooks = 0;
    Bitboard white_queens = 0;
    Bitboard white_kings = 0;

    Bitboard black_pawns = 0;
    Bitboard black_knights = 0;
    Bitboard black_bishops = 0;
    Bitboard black_rooks = 0;
    Bitboard black_queens = 0;
    Bitboard black_kings = 0;

    // Combined color bitboards
    Bitboard white_pieces = 0;
    Bitboard black_pieces = 0;
    Bitboard all_pieces = 0;

    // Game state
    Color side_to_move = Color::White;
    Castling castling = Castling::WhiteKing | Castling::WhiteQueen |
                        Castling::BlackKing | Castling::BlackQueen;
    Square en_passant = Square::None;
    int halfmove_clock = 0;  // 50-move rule counter
    int fullmove_number = 1;  // Starts at 1, increments after black's move
    std::uint64_t zobrist_key = 0;

    /// Get the bitboard for a specific piece.
    constexpr Bitboard piece_bitboard(Color color, PieceType type) const noexcept {
        if (color == Color::White) {
            switch (type) {
                case PieceType::Pawn: return white_pawns;
                case PieceType::Knight: return white_knights;
                case PieceType::Bishop: return white_bishops;
                case PieceType::Rook: return white_rooks;
                case PieceType::Queen: return white_queens;
                case PieceType::King: return white_kings;
                default: return 0;
            }
        } else {
            switch (type) {
                case PieceType::Pawn: return black_pawns;
                case PieceType::Knight: return black_knights;
                case PieceType::Bishop: return black_bishops;
                case PieceType::Rook: return black_rooks;
                case PieceType::Queen: return black_queens;
                case PieceType::King: return black_kings;
                default: return 0;
            }
        }
    }

    /// Get the combined bitboard for a color.
    constexpr Bitboard color_bitboard(Color color) const noexcept {
        return color == Color::White ? white_pieces : black_pieces;
    }

    /// Recompute combined bitboards from piece bitboards.
    constexpr void recompute_bitboards() noexcept {
        white_pieces = white_pawns | white_knights | white_bishops |
                       white_rooks | white_queens | white_kings;
        black_pieces = black_pawns | black_knights | black_bishops |
                       black_rooks | black_queens | black_kings;
        all_pieces = white_pieces | black_pieces;
    }

    /// Set a piece on a square.
    constexpr void set_piece(Square square, Color color, PieceType type) noexcept {
        Bitboard mask = bit(square);
        if (color == Color::White) {
            switch (type) {
                case PieceType::Pawn: white_pawns |= mask; break;
                case PieceType::Knight: white_knights |= mask; break;
                case PieceType::Bishop: white_bishops |= mask; break;
                case PieceType::Rook: white_rooks |= mask; break;
                case PieceType::Queen: white_queens |= mask; break;
                case PieceType::King: white_kings |= mask; break;
                default: break;
            }
        } else {
            switch (type) {
                case PieceType::Pawn: black_pawns |= mask; break;
                case PieceType::Knight: black_knights |= mask; break;
                case PieceType::Bishop: black_bishops |= mask; break;
                case PieceType::Rook: black_rooks |= mask; break;
                case PieceType::Queen: black_queens |= mask; break;
                case PieceType::King: black_kings |= mask; break;
                default: break;
            }
        }
        recompute_bitboards();
    }

    /// Remove a piece from a square.
    constexpr void remove_piece(Square square, Color color, PieceType type) noexcept {
        Bitboard mask = bit(square);
        if (color == Color::White) {
            switch (type) {
                case PieceType::Pawn: white_pawns &= ~mask; break;
                case PieceType::Knight: white_knights &= ~mask; break;
                case PieceType::Bishop: white_bishops &= ~mask; break;
                case PieceType::Rook: white_rooks &= ~mask; break;
                case PieceType::Queen: white_queens &= ~mask; break;
                case PieceType::King: white_kings &= ~mask; break;
                default: break;
            }
        } else {
            switch (type) {
                case PieceType::Pawn: black_pawns &= ~mask; break;
                case PieceType::Knight: black_knights &= ~mask; break;
                case PieceType::Bishop: black_bishops &= ~mask; break;
                case PieceType::Rook: black_rooks &= ~mask; break;
                case PieceType::Queen: black_queens &= ~mask; break;
                case PieceType::King: black_kings &= ~mask; break;
                default: break;
            }
        }
        recompute_bitboards();
    }

    /// Clear the position to empty.
    constexpr void clear() noexcept {
        white_pawns = white_knights = white_bishops = white_rooks = white_queens = white_kings = 0;
        black_pawns = black_knights = black_bishops = black_rooks = black_queens = black_kings = 0;
        white_pieces = black_pieces = all_pieces = 0;
        side_to_move = Color::White;
        castling = Castling::WhiteKing | Castling::WhiteQueen |
                  Castling::BlackKing | Castling::BlackQueen;
        en_passant = Square::None;
        halfmove_clock = 0;
        fullmove_number = 1;
        zobrist_key = 0;
    }
};

/// Recompute the full Zobrist hash from scratch.
constexpr std::uint64_t compute_zobrist(const Position& pos) noexcept {
    std::uint64_t key = 0;
    for (int c = 0; c < 2; ++c) {
        const Color color = static_cast<Color>(c);
        for (int p = 0; p < 6; ++p) {
            const PieceType type = static_cast<PieceType>(p);
            Bitboard bb = pos.piece_bitboard(color, type);
            while (bb) {
                const int sq = std::countr_zero(bb);
                key ^= zobrist::piece_key(color, type, static_cast<Square>(sq));
                bb &= bb - 1;
            }
        }
    }
    if (pos.side_to_move == Color::Black) {
        key ^= zobrist::side_key();
    }
    key ^= zobrist::castling_key(static_cast<std::uint8_t>(pos.castling));
    if (pos.en_passant != Square::None) {
        key ^= zobrist::ep_key(pos.en_passant);
    }
    return key;
}

/// Create the starting chess position.
constexpr Position start_position() noexcept {
    Position pos;
    pos.white_pawns = 0x000000000000FF00ULL;  // Rank 2
    pos.white_knights = 0x0000000000000042ULL;  // B1, G1
    pos.white_bishops = 0x0000000000000024ULL;  // C1, F1
    pos.white_rooks = 0x0000000000000081ULL;    // A1, H1
    pos.white_queens = 0x0000000000000008ULL;   // D1
    pos.white_kings = 0x0000000000000010ULL;    // E1

    pos.black_pawns = 0x00FF000000000000ULL;  // Rank 7
    pos.black_knights = 0x4200000000000000ULL;  // B8, G8
    pos.black_bishops = 0x2400000000000000ULL;  // C8, F8
    pos.black_rooks = 0x8100000000000000ULL;    // A8, H8
    pos.black_queens = 0x0800000000000000ULL;   // D8
    pos.black_kings = 0x1000000000000000ULL;    // E8

    pos.recompute_bitboards();
    pos.zobrist_key = compute_zobrist(pos);
    return pos;
}

/// Parse a FEN string into a Position.
/// Returns a cleared position on parse failure.
inline Position parse_fen(std::string_view fen) noexcept {
    Position pos;
    pos.clear();

    size_t idx = 0;

    // Parse piece placement (ranks 8 to 1)
    int rank = 7;
    int file = 0;

    while (rank >= 0 && idx < fen.size()) {
        char c = fen[idx];
        ++idx;

        if (c == ' ') {
            break;  // End of piece placement
        }

        if (c == '/') {
            --rank;
            file = 0;
            continue;
        }

        if (c >= '1' && c <= '8') {
            file += (c - '0');
            continue;
        }

        // Piece characters
        Color color = (c >= 'A' && c <= 'Z') ? Color::White : Color::Black;
        PieceType type;
        char lower = (c >= 'A' && c <= 'Z') ? (c - 'A' + 'a') : c;

        switch (lower) {
            case 'p': type = PieceType::Pawn; break;
            case 'n': type = PieceType::Knight; break;
            case 'b': type = PieceType::Bishop; break;
            case 'r': type = PieceType::Rook; break;
            case 'q': type = PieceType::Queen; break;
            case 'k': type = PieceType::King; break;
            default: return pos;  // Invalid character
        }

        if (file < 8 && rank >= 0) {
            pos.set_piece(make_square(file, rank), color, type);
            ++file;
        }
    }

    // Skip whitespace
    while (idx < fen.size() && fen[idx] == ' ') ++idx;

    // Parse side to move
    if (idx < fen.size()) {
        char c = fen[idx];
        ++idx;
        pos.side_to_move = (c == 'w') ? Color::White : Color::Black;
    } else {
        return pos;
    }

    // Skip whitespace
    while (idx < fen.size() && fen[idx] == ' ') ++idx;

    // Parse castling rights
    pos.castling = Castling::None;
    if (idx < fen.size()) {
        if (fen[idx] != '-') {
            while (idx < fen.size() && fen[idx] != ' ') {
                char c = fen[idx];
                ++idx;
                switch (c) {
                    case 'K': pos.castling = pos.castling | Castling::WhiteKing; break;
                    case 'Q': pos.castling = pos.castling | Castling::WhiteQueen; break;
                    case 'k': pos.castling = pos.castling | Castling::BlackKing; break;
                    case 'q': pos.castling = pos.castling | Castling::BlackQueen; break;
                }
            }
        } else {
            // Skip the '-'
            ++idx;
        }
    }

    // Skip whitespace
    while (idx < fen.size() && fen[idx] == ' ') ++idx;

    // Parse en passant square
    if (idx < fen.size()) {
        if (fen[idx] != '-') {
            if (idx + 1 < fen.size()) {
                std::string_view square_str = fen.substr(idx, 2);
                pos.en_passant = square_from_string(square_str);
                idx += 2;
            }
        } else {
            // Skip the '-'
            ++idx;
        }
    }

    // Skip whitespace
    while (idx < fen.size() && fen[idx] == ' ') ++idx;

    // Parse halfmove clock
    int halfmove = 0;
    while (idx < fen.size() && fen[idx] >= '0' && fen[idx] <= '9') {
        halfmove = halfmove * 10 + (fen[idx] - '0');
        ++idx;
    }
    pos.halfmove_clock = halfmove;

    // Skip whitespace
    while (idx < fen.size() && fen[idx] == ' ') ++idx;

    // Parse fullmove number
    int fullmove = 0;
    while (idx < fen.size() && fen[idx] >= '0' && fen[idx] <= '9') {
        fullmove = fullmove * 10 + (fen[idx] - '0');
        ++idx;
    }
    pos.fullmove_number = fullmove == 0 ? 1 : fullmove;  // Default to 1 if not specified
    pos.zobrist_key = compute_zobrist(pos);

    return pos;
}

/// Convert a Position to a FEN string.
inline std::string to_fen(const Position& pos) noexcept {
    std::string fen;

    // Write piece placement (ranks 8 to 1)
    for (int rank = 7; rank >= 0; --rank) {
        int empty_count = 0;
        for (int file = 0; file < 8; ++file) {
            Square sq = make_square(file, rank);
            Bitboard mask = bit(sq);

            char piece_char = 0;

            if (pos.white_pawns & mask) { piece_char = 'P'; }
            else if (pos.white_knights & mask) { piece_char = 'N'; }
            else if (pos.white_bishops & mask) { piece_char = 'B'; }
            else if (pos.white_rooks & mask) { piece_char = 'R'; }
            else if (pos.white_queens & mask) { piece_char = 'Q'; }
            else if (pos.white_kings & mask) { piece_char = 'K'; }
            else if (pos.black_pawns & mask) { piece_char = 'p'; }
            else if (pos.black_knights & mask) { piece_char = 'n'; }
            else if (pos.black_bishops & mask) { piece_char = 'b'; }
            else if (pos.black_rooks & mask) { piece_char = 'r'; }
            else if (pos.black_queens & mask) { piece_char = 'q'; }
            else if (pos.black_kings & mask) { piece_char = 'k'; }

            if (piece_char != 0) {
                if (empty_count > 0) {
                    fen += static_cast<char>('0' + empty_count);
                    empty_count = 0;
                }
                fen += piece_char;
            } else {
                ++empty_count;
            }
        }

        if (empty_count > 0) {
            fen += static_cast<char>('0' + empty_count);
        }

        if (rank > 0) {
            fen += '/';
        }
    }

    // Side to move
    fen += ' ';
    fen += (pos.side_to_move == Color::White) ? 'w' : 'b';

    // Castling rights
    fen += ' ';
    if (pos.castling == Castling::None) {
        fen += '-';
    } else {
        if (has_castling(pos.castling, Castling::WhiteKing)) fen += 'K';
        if (has_castling(pos.castling, Castling::WhiteQueen)) fen += 'Q';
        if (has_castling(pos.castling, Castling::BlackKing)) fen += 'k';
        if (has_castling(pos.castling, Castling::BlackQueen)) fen += 'q';
    }

    // En passant square
    fen += ' ';
    if (pos.en_passant == Square::None) {
        fen += '-';
    } else {
        fen += square_to_string(pos.en_passant);
    }

    // Halfmove clock
    fen += ' ';
    fen += std::to_string(pos.halfmove_clock);

    // Fullmove number
    fen += ' ';
    fen += std::to_string(pos.fullmove_number);

    return fen;
}

/// Information needed to undo a move.
struct UndoInfo {
    Piece captured_piece;
    Square en_passant;
    Castling castling;
    int halfmove_clock;
    std::uint64_t zobrist_key;
    bool was_castling;
    bool was_en_passant;
    bool was_promotion;
    PieceType promotion_piece;
};

/// Make a pass for null-move pruning.  Only reversible state that affects
/// chess rules or Zobrist identity is changed.
inline void make_null_move(Position& pos, UndoInfo& undo) noexcept {
    undo.en_passant = pos.en_passant;
    undo.castling = pos.castling;
    undo.halfmove_clock = pos.halfmove_clock;
    undo.zobrist_key = pos.zobrist_key;
    undo.captured_piece = Piece{};
    undo.was_castling = false;
    undo.was_en_passant = false;
    undo.was_promotion = false;
    undo.promotion_piece = PieceType::None;

    if (pos.en_passant != Square::None) {
        pos.zobrist_key ^= zobrist::ep_key(pos.en_passant);
    }
    pos.en_passant = Square::None;
    pos.side_to_move = other(pos.side_to_move);
    pos.zobrist_key ^= zobrist::side_key();
}

/// Restore the exact state saved by make_null_move().
inline void unmake_null_move(Position& pos, const UndoInfo& undo) noexcept {
    pos.side_to_move = other(pos.side_to_move);
    pos.en_passant = undo.en_passant;
    pos.castling = undo.castling;
    pos.halfmove_clock = undo.halfmove_clock;
    pos.zobrist_key = undo.zobrist_key;
}

/// Make a move on the position and store undo information.
inline void make_move(Position& pos, Move move, UndoInfo& undo) noexcept {
    undo.captured_piece = Piece{};
    undo.en_passant = pos.en_passant;
    undo.castling = pos.castling;
    undo.halfmove_clock = pos.halfmove_clock;
    undo.zobrist_key = pos.zobrist_key;
    undo.was_castling = false;
    undo.was_en_passant = false;
    undo.was_promotion = is_promotion(move);
    undo.promotion_piece = promotion_piece(move);

    Square from = from_square(move);
    Square to = to_square(move);

    // Find the piece being moved
    Piece moved_piece;
    Bitboard from_mask = bit(from);
    if (pos.white_pawns & from_mask) { moved_piece = {PieceType::Pawn, Color::White}; }
    else if (pos.white_knights & from_mask) { moved_piece = {PieceType::Knight, Color::White}; }
    else if (pos.white_bishops & from_mask) { moved_piece = {PieceType::Bishop, Color::White}; }
    else if (pos.white_rooks & from_mask) { moved_piece = {PieceType::Rook, Color::White}; }
    else if (pos.white_queens & from_mask) { moved_piece = {PieceType::Queen, Color::White}; }
    else if (pos.white_kings & from_mask) { moved_piece = {PieceType::King, Color::White}; }
    else if (pos.black_pawns & from_mask) { moved_piece = {PieceType::Pawn, Color::Black}; }
    else if (pos.black_knights & from_mask) { moved_piece = {PieceType::Knight, Color::Black}; }
    else if (pos.black_bishops & from_mask) { moved_piece = {PieceType::Bishop, Color::Black}; }
    else if (pos.black_rooks & from_mask) { moved_piece = {PieceType::Rook, Color::Black}; }
    else if (pos.black_queens & from_mask) { moved_piece = {PieceType::Queen, Color::Black}; }
    else if (pos.black_kings & from_mask) { moved_piece = {PieceType::King, Color::Black}; }

    undo.was_castling = is_special(move) && moved_piece.type == PieceType::King;
    undo.was_en_passant = (moved_piece.type == PieceType::Pawn && to == pos.en_passant && pos.en_passant != Square::None);

    // XOR out old en passant and castling
    if (pos.en_passant != Square::None) {
        pos.zobrist_key ^= zobrist::ep_key(pos.en_passant);
    }
    pos.zobrist_key ^= zobrist::castling_key(static_cast<std::uint8_t>(pos.castling));

    // Check for capture
    Bitboard to_mask = bit(to);
    if (pos.all_pieces & to_mask) {
        // Find captured piece
        if (pos.white_pawns & to_mask) { undo.captured_piece = {PieceType::Pawn, Color::White}; }
        else if (pos.white_knights & to_mask) { undo.captured_piece = {PieceType::Knight, Color::White}; }
        else if (pos.white_bishops & to_mask) { undo.captured_piece = {PieceType::Bishop, Color::White}; }
        else if (pos.white_rooks & to_mask) { undo.captured_piece = {PieceType::Rook, Color::White}; }
        else if (pos.white_queens & to_mask) { undo.captured_piece = {PieceType::Queen, Color::White}; }
        else if (pos.white_kings & to_mask) { undo.captured_piece = {PieceType::King, Color::White}; }
        else if (pos.black_pawns & to_mask) { undo.captured_piece = {PieceType::Pawn, Color::Black}; }
        else if (pos.black_knights & to_mask) { undo.captured_piece = {PieceType::Knight, Color::Black}; }
        else if (pos.black_bishops & to_mask) { undo.captured_piece = {PieceType::Bishop, Color::Black}; }
        else if (pos.black_rooks & to_mask) { undo.captured_piece = {PieceType::Rook, Color::Black}; }
        else if (pos.black_queens & to_mask) { undo.captured_piece = {PieceType::Queen, Color::Black}; }
        else if (pos.black_kings & to_mask) { undo.captured_piece = {PieceType::King, Color::Black}; }

        pos.remove_piece(to, undo.captured_piece.color, undo.captured_piece.type);
        pos.zobrist_key ^= zobrist::piece_key(undo.captured_piece.color, undo.captured_piece.type, to);
    }

    // Remove piece from source
    pos.remove_piece(from, moved_piece.color, moved_piece.type);
    pos.zobrist_key ^= zobrist::piece_key(moved_piece.color, moved_piece.type, from);

    // Place piece at destination (with promotion if applicable)
    PieceType dest_type = undo.was_promotion ? undo.promotion_piece : moved_piece.type;
    pos.set_piece(to, moved_piece.color, dest_type);
    pos.zobrist_key ^= zobrist::piece_key(moved_piece.color, dest_type, to);

    // Handle en passant capture
    if (undo.was_en_passant) {
        Square captured_sq = (moved_piece.color == Color::White) ?
            make_square(file_of(to), rank_of(to) - 1) :
            make_square(file_of(to), rank_of(to) + 1);
        undo.captured_piece = {PieceType::Pawn, other(moved_piece.color)};
        pos.remove_piece(captured_sq, undo.captured_piece.color, undo.captured_piece.type);
        pos.zobrist_key ^= zobrist::piece_key(undo.captured_piece.color, undo.captured_piece.type, captured_sq);
    }

    // Handle castling (move the rook)
    if (undo.was_castling) {
        if (to == Square::G1) {  // White kingside
            pos.remove_piece(Square::H1, Color::White, PieceType::Rook);
            pos.set_piece(Square::F1, Color::White, PieceType::Rook);
            pos.zobrist_key ^= zobrist::piece_key(Color::White, PieceType::Rook, Square::H1);
            pos.zobrist_key ^= zobrist::piece_key(Color::White, PieceType::Rook, Square::F1);
        } else if (to == Square::C1) {  // White queenside
            pos.remove_piece(Square::A1, Color::White, PieceType::Rook);
            pos.set_piece(Square::D1, Color::White, PieceType::Rook);
            pos.zobrist_key ^= zobrist::piece_key(Color::White, PieceType::Rook, Square::A1);
            pos.zobrist_key ^= zobrist::piece_key(Color::White, PieceType::Rook, Square::D1);
        } else if (to == Square::G8) {  // Black kingside
            pos.remove_piece(Square::H8, Color::Black, PieceType::Rook);
            pos.set_piece(Square::F8, Color::Black, PieceType::Rook);
            pos.zobrist_key ^= zobrist::piece_key(Color::Black, PieceType::Rook, Square::H8);
            pos.zobrist_key ^= zobrist::piece_key(Color::Black, PieceType::Rook, Square::F8);
        } else if (to == Square::C8) {  // Black queenside
            pos.remove_piece(Square::A8, Color::Black, PieceType::Rook);
            pos.set_piece(Square::D8, Color::Black, PieceType::Rook);
            pos.zobrist_key ^= zobrist::piece_key(Color::Black, PieceType::Rook, Square::A8);
            pos.zobrist_key ^= zobrist::piece_key(Color::Black, PieceType::Rook, Square::D8);
        }
    }

    // Set en passant square for pawn double push
    pos.en_passant = Square::None;
    if (moved_piece.type == PieceType::Pawn && std::abs(rank_of(to) - rank_of(from)) == 2) {
        int ep_rank = (rank_of(from) + rank_of(to)) / 2;
        pos.en_passant = make_square(file_of(from), ep_rank);
    }

    // Update castling rights
    if (moved_piece.type == PieceType::King) {
        if (moved_piece.color == Color::White) {
            pos.castling = pos.castling & ~(Castling::WhiteKing | Castling::WhiteQueen);
        } else {
            pos.castling = pos.castling & ~(Castling::BlackKing | Castling::BlackQueen);
        }
    }
    if (moved_piece.type == PieceType::Rook) {
        if (from == Square::A1) pos.castling = pos.castling & ~Castling::WhiteQueen;
        if (from == Square::H1) pos.castling = pos.castling & ~Castling::WhiteKing;
        if (from == Square::A8) pos.castling = pos.castling & ~Castling::BlackQueen;
        if (from == Square::H8) pos.castling = pos.castling & ~Castling::BlackKing;
    }
    if (undo.captured_piece.type == PieceType::Rook) {
        if (to == Square::A1) pos.castling = pos.castling & ~Castling::WhiteQueen;
        if (to == Square::H1) pos.castling = pos.castling & ~Castling::WhiteKing;
        if (to == Square::A8) pos.castling = pos.castling & ~Castling::BlackQueen;
        if (to == Square::H8) pos.castling = pos.castling & ~Castling::BlackKing;
    }

    // Update clocks
    if (moved_piece.type == PieceType::Pawn || undo.captured_piece.exists()) {
        pos.halfmove_clock = 0;
    } else {
        ++pos.halfmove_clock;
    }

    if (pos.side_to_move == Color::Black) {
        ++pos.fullmove_number;
    }

    pos.side_to_move = other(pos.side_to_move);

    // XOR in new en passant, castling, and side to move
    if (pos.en_passant != Square::None) {
        pos.zobrist_key ^= zobrist::ep_key(pos.en_passant);
    }
    pos.zobrist_key ^= zobrist::castling_key(static_cast<std::uint8_t>(pos.castling));
    pos.zobrist_key ^= zobrist::side_key();
}

/// Unmake a move using stored undo information.
inline void unmake_move(Position& pos, Move move, const UndoInfo& undo) noexcept {
    Square from = from_square(move);
    Square to = to_square(move);

    // Restore side to move first (we need to know whose piece was moved)
    pos.side_to_move = other(pos.side_to_move);

    // Restore clocks
    pos.halfmove_clock = undo.halfmove_clock;
    if (pos.side_to_move == Color::Black) {
        --pos.fullmove_number;
    }

    // Restore castling rights, en passant, and Zobrist key
    pos.castling = undo.castling;
    pos.en_passant = undo.en_passant;
    pos.zobrist_key = undo.zobrist_key;

    // Determine what piece is currently at 'to' (the moved piece, possibly promoted)
    PieceType current_type = PieceType::None;
    Bitboard to_mask = bit(to);
    if (pos.white_pawns & to_mask) { current_type = PieceType::Pawn; }
    else if (pos.white_knights & to_mask) { current_type = PieceType::Knight; }
    else if (pos.white_bishops & to_mask) { current_type = PieceType::Bishop; }
    else if (pos.white_rooks & to_mask) { current_type = PieceType::Rook; }
    else if (pos.white_queens & to_mask) { current_type = PieceType::Queen; }
    else if (pos.white_kings & to_mask) { current_type = PieceType::King; }
    else if (pos.black_pawns & to_mask) { current_type = PieceType::Pawn; }
    else if (pos.black_knights & to_mask) { current_type = PieceType::Knight; }
    else if (pos.black_bishops & to_mask) { current_type = PieceType::Bishop; }
    else if (pos.black_rooks & to_mask) { current_type = PieceType::Rook; }
    else if (pos.black_queens & to_mask) { current_type = PieceType::Queen; }
    else if (pos.black_kings & to_mask) { current_type = PieceType::King; }

    Color moved_color = pos.side_to_move;

    // Remove piece from destination
    pos.remove_piece(to, moved_color, current_type);

    // Place piece back at source (as pawn if it was a promotion)
    PieceType source_type = undo.was_promotion ? PieceType::Pawn : current_type;
    pos.set_piece(from, moved_color, source_type);

    // Restore captured piece (unless it was en passant)
    if (undo.captured_piece.exists() && !undo.was_en_passant) {
        pos.set_piece(to, undo.captured_piece.color, undo.captured_piece.type);
    }

    // Handle en passant capture (restore the captured pawn on the skipped square)
    if (undo.was_en_passant) {
        Square captured_sq = (moved_color == Color::White) ?
            make_square(file_of(to), rank_of(to) - 1) :
            make_square(file_of(to), rank_of(to) + 1);
        pos.set_piece(captured_sq, undo.captured_piece.color, undo.captured_piece.type);
    }

    // Handle castling (move rook back)
    if (undo.was_castling) {
        if (to == Square::G1) {  // White kingside
            pos.remove_piece(Square::F1, Color::White, PieceType::Rook);
            pos.set_piece(Square::H1, Color::White, PieceType::Rook);
        } else if (to == Square::C1) {  // White queenside
            pos.remove_piece(Square::D1, Color::White, PieceType::Rook);
            pos.set_piece(Square::A1, Color::White, PieceType::Rook);
        } else if (to == Square::G8) {  // Black kingside
            pos.remove_piece(Square::F8, Color::Black, PieceType::Rook);
            pos.set_piece(Square::H8, Color::Black, PieceType::Rook);
        } else if (to == Square::C8) {  // Black queenside
            pos.remove_piece(Square::D8, Color::Black, PieceType::Rook);
            pos.set_piece(Square::A8, Color::Black, PieceType::Rook);
        }
    }
}

}  // namespace nexus
