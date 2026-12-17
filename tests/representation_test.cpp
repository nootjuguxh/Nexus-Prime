#include "chess/attacks.hpp"
#include "chess/bitboard.hpp"
#include "chess/move.hpp"
#include "chess/position.hpp"
#include "chess/types.hpp"
#include "nexus/version.hpp"

#include <iostream>
#include <string>

namespace {

int failures = 0;

void expect(bool condition, const char* message) {
    if (!condition) {
        std::cerr << "FAIL " << message << '\n';
        ++failures;
    }
}

}  // namespace

int main() {
    using namespace nexus;

    expect(engine_version() == NEXUS_VERSION, "version");
    expect(square_from_string("a1") == Square::A1, "a1");
    expect(square_index(Square::H1) == 7, "h1 index");
    expect(square_index(Square::A8) == 56, "a8 index");
    expect(square_index(Square::H8) == 63, "h8 index");
    expect(file_of(Square::H8) == 7 && rank_of(Square::H8) == 7, "h8 coordinates");
    expect(square_from_string("i1") == Square::None, "reject file");
    expect(square_from_string("a9") == Square::None, "reject rank");
    expect(square_from_string("a") == Square::None, "reject short");
    expect(square_from_string("a1x") == Square::None, "reject long");

    for (int rank = 0; rank < 8; ++rank) {
        for (int file = 0; file < 8; ++file) {
            const Square square = make_square(file, rank);
            const std::string name = square_to_string(square);
            expect(name.size() == 2, "name length");
            expect(square_from_string(name) == square, "round trip");
            expect(file_of(square) == file && rank_of(square) == rank, "coordinates");
        }
    }

    expect(other(Color::White) == Color::Black, "other white");
    expect(other(Color::Black) == Color::White, "other black");
    expect((Piece{PieceType::Pawn, Color::White}).exists(), "pawn exists");
    expect(!(Piece{PieceType::None, Color::Black}).exists(), "none is empty");

    expect(bit(Square::A1) == Bitboard{1}, "bit a1");
    expect(bit(Square::B1) == Bitboard{2}, "bit b1");
    expect(bit(Square::H8) == (Bitboard{1} << 63), "bit h8");
    expect(popcount(kEmptyBoard) == 0, "popcount empty");
    expect(popcount(bit(Square::A1) | bit(Square::H8)) == 2, "popcount two");

    Bitboard files = kEmptyBoard;
    for (int file = 0; file < 8; ++file) {
        const Bitboard mask = file_mask(file);
        expect(popcount(mask) == 8, "file population");
        expect((files & mask) == 0, "files disjoint");
        files |= mask;
    }
    expect(files == kFullBoard, "files cover the board");

    Bitboard ranks = kEmptyBoard;
    for (int rank = 0; rank < 8; ++rank) {
        const Bitboard mask = rank_mask(rank);
        expect(popcount(mask) == 8, "rank population");
        expect((ranks & mask) == 0, "ranks disjoint");
        ranks |= mask;
    }
    expect(ranks == kFullBoard, "ranks cover the board");
    expect((file_mask(0) & rank_mask(0)) == bit(Square::A1), "a1 intersection");
    expect((file_mask(7) & rank_mask(7)) == bit(Square::H8), "h8 intersection");

    // Knight attack tests
    expect(popcount(knight_attack(Square::B1)) == 3, "knight b1 edge");
    expect(popcount(knight_attack(Square::E4)) == 8, "knight e4 center");
    expect(knight_attack(Square::A1) == (bit(Square::B3) | bit(Square::C2)), "knight a1 exact");
    expect(knight_attack(Square::H8) == (bit(Square::F7) | bit(Square::G6)), "knight h8 exact");

    // King attack tests
    expect(popcount(king_attack(Square::A1)) == 3, "king a1 corner");
    expect(popcount(king_attack(Square::E4)) == 8, "king e4 center");
    expect(king_attack(Square::A1) == (bit(Square::A2) | bit(Square::B1) | bit(Square::B2)), "king a1 exact");
    expect(king_attack(Square::H8) == (bit(Square::H7) | bit(Square::G8) | bit(Square::G7)), "king h8 exact");

    // Rook attack tests (empty board)
    expect(popcount(rook_attack(Square::A1, kEmptyBoard)) == 14, "rook a1 empty");
    expect(popcount(rook_attack(Square::E4, kEmptyBoard)) == 14, "rook e4 empty");
    expect((rook_attack(Square::A1, kEmptyBoard) & file_mask(0)) != 0, "rook a1 has file");
    expect((rook_attack(Square::A1, kEmptyBoard) & rank_mask(0)) != 0, "rook a1 has rank");

    // Rook attack with blocker
    Bitboard blocker = bit(Square::A3);
    Bitboard rook_blocked = rook_attack(Square::A1, blocker);
    expect(popcount(rook_blocked) == 9, "rook a1 blocked at a3");
    expect(rook_blocked & bit(Square::A2), "rook a2 before blocker");
    expect(rook_blocked & bit(Square::A3), "rook a3 is blocker");
    expect(!(rook_blocked & bit(Square::A4)), "rook a4 beyond blocker");
    expect(popcount(rook_blocked & rank_mask(0)) == 7, "rook a1 east moves");

    // Bishop attack tests (empty board)
    expect(popcount(bishop_attack(Square::A1, kEmptyBoard)) == 7, "bishop a1 empty");
    expect(popcount(bishop_attack(Square::E4, kEmptyBoard)) == 13, "bishop e4 empty");
    expect(!(bishop_attack(Square::A1, kEmptyBoard) & file_mask(0)), "bishop a1 no file");
    expect(!(bishop_attack(Square::A1, kEmptyBoard) & rank_mask(0)), "bishop a1 no rank");

    // Bishop attack with blocker
    blocker = bit(Square::C3);
    Bitboard bishop_blocked = bishop_attack(Square::A1, blocker);
    expect(popcount(bishop_blocked) == 2, "bishop a1 blocked at c3");
    expect(bishop_blocked & bit(Square::B2), "bishop b2 before blocker");
    expect(bishop_blocked & bit(Square::C3), "bishop c3 is blocker");
    expect(!(bishop_blocked & bit(Square::D4)), "bishop d4 beyond blocker");

    // Queen attack tests
    expect(popcount(queen_attack(Square::E4, kEmptyBoard)) == 27, "queen e4 empty");
    expect(queen_attack(Square::E4, kEmptyBoard) == (rook_attack(Square::E4, kEmptyBoard) | bishop_attack(Square::E4, kEmptyBoard)), "queen = rook + bishop");

    // Move encoding tests
    Move e2e4 = make_move(Square::E2, Square::E4);
    expect(from_square(e2e4) == Square::E2, "e2e4 from");
    expect(to_square(e2e4) == Square::E4, "e2e4 to");
    expect(!is_promotion(e2e4), "e2e4 not promotion");
    expect(!is_special(e2e4), "e2e4 not special");
    expect(move_to_string(e2e4) == "e2e4", "e2e4 string");

    Move a7a8q = make_promotion_move(Square::A7, Square::A8, PieceType::Queen);
    expect(from_square(a7a8q) == Square::A7, "a7a8q from");
    expect(to_square(a7a8q) == Square::A8, "a7a8q to");
    expect(is_promotion(a7a8q), "a7a8q is promotion");
    expect(promotion_piece(a7a8q) == PieceType::Queen, "a7a8q queen promo");
    expect(move_to_string(a7a8q) == "a7a8q", "a7a8q string");

    Move promotion_knight = make_promotion_move(Square::G7, Square::G8, PieceType::Knight);
    expect(promotion_piece(promotion_knight) == PieceType::Knight, "g7g8n knight promo");
    expect(move_to_string(promotion_knight) == "g7g8n", "g7g8n string");

    Move promotion_bishop = make_promotion_move(Square::D7, Square::D8, PieceType::Bishop);
    expect(promotion_piece(promotion_bishop) == PieceType::Bishop, "d7d8b bishop promo");
    expect(move_to_string(promotion_bishop) == "d7d8b", "d7d8b string");

    Move promotion_rook = make_promotion_move(Square::B7, Square::B8, PieceType::Rook);
    expect(promotion_piece(promotion_rook) == PieceType::Rook, "b7b8r rook promo");
    expect(move_to_string(promotion_rook) == "b7b8r", "b7b8r string");

    Move castling = make_special_move(Square::E1, Square::G1);
    expect(from_square(castling) == Square::E1, "castling from");
    expect(to_square(castling) == Square::G1, "castling to");
    expect(is_special(castling), "castling is special");
    expect(!is_promotion(castling), "castling not promotion");

    Move en_passant = make_special_move(Square::E5, Square::D6);
    expect(is_special(en_passant), "en passant is special");
    expect(from_square(en_passant) == Square::E5, "en passant from");
    expect(to_square(en_passant) == Square::D6, "en passant to");

    expect(kNoMove == 0, "no move is zero");
    expect(move_to_string(kNoMove) == "0000", "no move string");

    // Round-trip test
    Move original = make_move(Square::C3, Square::C5);
    Move round_trip = make_move(from_square(original), to_square(original));
    expect(original == round_trip, "move round trip");

    // Position tests
    Position start = start_position();
    expect(start.side_to_move == Color::White, "start position white to move");
    expect(start.en_passant == Square::None, "start position no en passant");
    expect(start.halfmove_clock == 0, "start position halfmove 0");
    expect(start.fullmove_number == 1, "start position fullmove 1");
    expect(has_castling(start.castling, Castling::WhiteKing), "start white king castle");
    expect(has_castling(start.castling, Castling::WhiteQueen), "start white queen castle");
    expect(has_castling(start.castling, Castling::BlackKing), "start black king castle");
    expect(has_castling(start.castling, Castling::BlackQueen), "start black queen castle");

    // Check piece counts
    expect(popcount(start.white_pawns) == 8, "8 white pawns");
    expect(popcount(start.white_knights) == 2, "2 white knights");
    expect(popcount(start.white_bishops) == 2, "2 white bishops");
    expect(popcount(start.white_rooks) == 2, "2 white rooks");
    expect(popcount(start.white_queens) == 1, "1 white queen");
    expect(popcount(start.white_kings) == 1, "1 white king");
    expect(popcount(start.black_pawns) == 8, "8 black pawns");
    expect(popcount(start.black_knights) == 2, "2 black knights");
    expect(popcount(start.black_bishops) == 2, "2 black bishops");
    expect(popcount(start.black_rooks) == 2, "2 black rooks");
    expect(popcount(start.black_queens) == 1, "1 black queen");
    expect(popcount(start.black_kings) == 1, "1 black king");

    // Check combined bitboards
    expect(popcount(start.white_pieces) == 16, "16 white pieces");
    expect(popcount(start.black_pieces) == 16, "16 black pieces");
    expect(popcount(start.all_pieces) == 32, "32 total pieces");

    // Check specific piece positions
    expect(start.white_pawns & bit(Square::E2), "white pawn on e2");
    expect(start.white_knights & bit(Square::G1), "white knight on g1");
    expect(start.white_bishops & bit(Square::C1), "white bishop on c1");
    expect(start.white_rooks & bit(Square::A1), "white rook on a1");
    expect(start.white_queens & bit(Square::D1), "white queen on d1");
    expect(start.white_kings & bit(Square::E1), "white king on e1");

    expect(start.black_pawns & bit(Square::E7), "black pawn on e7");
    expect(start.black_knights & bit(Square::G8), "black knight on g8");
    expect(start.black_bishops & bit(Square::C8), "black bishop on c8");
    expect(start.black_rooks & bit(Square::A8), "black rook on a8");
    expect(start.black_queens & bit(Square::D8), "black queen on d8");
    expect(start.black_kings & bit(Square::E8), "black king on e8");

    // Test piece bitboard accessor
    expect(start.piece_bitboard(Color::White, PieceType::Pawn) == start.white_pawns, "white pawn accessor");
    expect(start.piece_bitboard(Color::Black, PieceType::King) == start.black_kings, "black king accessor");

    // Test color bitboard accessor
    expect(start.color_bitboard(Color::White) == start.white_pieces, "white color accessor");
    expect(start.color_bitboard(Color::Black) == start.black_pieces, "black color accessor");

    // Test set and remove piece
    Position pos;
    pos.clear();
    expect(pos.all_pieces == 0, "cleared position empty");

    pos.set_piece(Square::E4, Color::White, PieceType::Pawn);
    expect(pos.white_pawns & bit(Square::E4), "set white pawn on e4");
    expect(pos.all_pieces & bit(Square::E4), "e4 in all pieces");
    expect(popcount(pos.white_pawns) == 1, "one white pawn");

    pos.remove_piece(Square::E4, Color::White, PieceType::Pawn);
    expect(!(pos.white_pawns & bit(Square::E4)), "removed white pawn from e4");
    expect(!(pos.all_pieces & bit(Square::E4)), "e4 not in all pieces");
    expect(popcount(pos.white_pawns) == 0, "no white pawns");

    // Test castling manipulation
    Position test_pos = start_position();
    test_pos.castling = Castling::WhiteKing | Castling::BlackQueen;
    expect(has_castling(test_pos.castling, Castling::WhiteKing), "has white king");
    expect(!has_castling(test_pos.castling, Castling::WhiteQueen), "no white queen");
    expect(!has_castling(test_pos.castling, Castling::BlackKing), "no black king");
    expect(has_castling(test_pos.castling, Castling::BlackQueen), "has black queen");

    // FEN parsing tests
    Position start_fen = parse_fen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1");
    expect(start_fen.white_pawns == start.white_pawns, "fen white pawns");
    expect(start_fen.white_kings == start.white_kings, "fen white kings");
    expect(start_fen.black_pawns == start.black_pawns, "fen black pawns");
    expect(start_fen.black_kings == start.black_kings, "fen black kings");
    expect(start_fen.side_to_move == Color::White, "fen side to move");
    expect(start_fen.castling == start.castling, "fen castling");
    expect(start_fen.en_passant == Square::None, "fen no en passant");
    expect(start_fen.halfmove_clock == 0, "fen halfmove 0");
    expect(start_fen.fullmove_number == 1, "fen fullmove 1");

    // FEN after e4
    Position after_e4 = parse_fen("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1");
    expect(after_e4.side_to_move == Color::Black, "e4 black to move");
    expect(after_e4.white_pawns & bit(Square::E4), "e4 white pawn on e4");
    expect(!(after_e4.white_pawns & bit(Square::E2)), "e4 no pawn on e2");
    expect(after_e4.en_passant == Square::E3, "e4 en passant e3");
    expect(after_e4.halfmove_clock == 0, "e4 halfmove 0");
    expect(after_e4.fullmove_number == 1, "e4 fullmove 1");

    // FEN with no castling
    Position no_castling = parse_fen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1");
    expect(no_castling.castling == Castling::None, "no castling rights");

    // FEN with partial castling
    Position partial_castling = parse_fen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQ - 0 1");
    expect(has_castling(partial_castling.castling, Castling::WhiteKing), "partial white king");
    expect(has_castling(partial_castling.castling, Castling::WhiteQueen), "partial white queen");
    expect(!has_castling(partial_castling.castling, Castling::BlackKing), "partial no black king");
    expect(!has_castling(partial_castling.castling, Castling::BlackQueen), "partial no black queen");

    // FEN with clocks
    Position with_clocks = parse_fen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 10 5");
    expect(with_clocks.halfmove_clock == 10, "halfmove 10");
    expect(with_clocks.fullmove_number == 5, "fullmove 5");

    // FEN writing tests
    std::string start_fen_out = to_fen(start_fen);
    Position start_round_trip = parse_fen(start_fen_out);
    expect(start_round_trip.white_pawns == start_fen.white_pawns, "fen round trip white pawns");
    expect(start_round_trip.side_to_move == start_fen.side_to_move, "fen round trip side to move");
    expect(start_round_trip.castling == start_fen.castling, "fen round trip castling");
    expect(start_round_trip.en_passant == start_fen.en_passant, "fen round trip en passant");
    expect(start_round_trip.halfmove_clock == start_fen.halfmove_clock, "fen round trip halfmove");
    expect(start_round_trip.fullmove_number == start_fen.fullmove_number, "fen round trip fullmove");

    // FEN writing for e4 position
    std::string e4_fen_out = to_fen(after_e4);
    Position e4_round_trip = parse_fen(e4_fen_out);
    expect(e4_round_trip.white_pawns == after_e4.white_pawns, "e4 round trip white pawns");
    expect(e4_round_trip.side_to_move == after_e4.side_to_move, "e4 round trip side to move");
    expect(e4_round_trip.en_passant == after_e4.en_passant, "e4 round trip en passant");

    // FEN writing for no castling
    std::string no_castling_fen = to_fen(no_castling);
    Position no_castling_round = parse_fen(no_castling_fen);
    expect(no_castling_round.castling == Castling::None, "no castling round trip");

    // FEN writing for partial castling
    std::string partial_fen = to_fen(partial_castling);
    Position partial_round = parse_fen(partial_fen);
    expect(partial_round.castling == partial_castling.castling, "partial castling round trip");

    // FEN writing for clocks
    std::string clocks_fen = to_fen(with_clocks);
    Position clocks_round = parse_fen(clocks_fen);
    expect(clocks_round.halfmove_clock == with_clocks.halfmove_clock, "clocks round trip halfmove");
    expect(clocks_round.fullmove_number == with_clocks.fullmove_number, "clocks round trip fullmove");

    // Write start position and verify it matches standard FEN
    std::string start_written = to_fen(start_position());
    expect(start_written == "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", "start position FEN");

    // Make/unmove tests
    Position make_test_pos = start_position();
    UndoInfo undo;
    Move make_e2e4 = make_move(Square::E2, Square::E4);
    make_move(make_test_pos, make_e2e4, undo);

    expect(make_test_pos.side_to_move == Color::Black, "after e4 black to move");
    expect(make_test_pos.white_pawns & bit(Square::E4), "pawn on e4");
    expect(!(make_test_pos.white_pawns & bit(Square::E2)), "no pawn on e2");
    expect(make_test_pos.en_passant == Square::E3, "en passant e3");
    expect(make_test_pos.halfmove_clock == 0, "halfmove reset on pawn move");
    expect(make_test_pos.fullmove_number == 1, "fullmove still 1");

    // Unmake e4
    unmake_move(make_test_pos, make_e2e4, undo);
    expect(make_test_pos.side_to_move == Color::White, "unmake white to move");
    expect(make_test_pos.white_pawns & bit(Square::E2), "pawn back on e2");
    expect(!(make_test_pos.white_pawns & bit(Square::E4)), "no pawn on e4");
    expect(make_test_pos.en_passant == Square::None, "en passant cleared");
    expect(make_test_pos.halfmove_clock == 0, "halfmove restored");
    expect(make_test_pos.fullmove_number == 1, "fullmove restored");
    expect(make_test_pos.white_pawns == start.white_pawns, "white pawns restored");
    expect(make_test_pos.black_pawns == start.black_pawns, "black pawns restored");

    // Test capture
    Position capture_pos = parse_fen("rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2");
    Move exd5 = make_move(Square::E4, Square::D5);
    make_move(capture_pos, exd5, undo);

    expect(capture_pos.white_pawns & bit(Square::D5), "white pawn on d5");
    expect(!(capture_pos.white_pawns & bit(Square::E4)), "no pawn on e4");
    expect(!(capture_pos.black_pawns & bit(Square::D5)), "black pawn captured");
    expect(undo.captured_piece.exists(), "capture recorded");
    expect(undo.captured_piece.type == PieceType::Pawn, "captured pawn");
    expect(undo.captured_piece.color == Color::Black, "captured black");

    // Unmake capture
    unmake_move(capture_pos, exd5, undo);
    expect(capture_pos.white_pawns & bit(Square::E4), "pawn back on e4");
    expect(!(capture_pos.white_pawns & bit(Square::D5)), "no pawn on d5");
    expect(capture_pos.black_pawns & bit(Square::D5), "black pawn restored");

    // Test castling (white kingside)
    Position castle_pos = start_position();
    Move castle_move = make_special_move(Square::E1, Square::G1);
    make_move(castle_pos, castle_move, undo);
    expect(castle_pos.white_kings & bit(Square::G1), "king on g1");
    expect(castle_pos.white_rooks & bit(Square::F1), "rook on f1");
    expect(!(castle_pos.white_rooks & bit(Square::H1)), "no rook on h1");
    expect(castle_pos.castling == (Castling::BlackKing | Castling::BlackQueen), "white castling lost");

    // Unmake castling
    unmake_move(castle_pos, castle_move, undo);
    expect(castle_pos.white_kings & bit(Square::E1), "king back on e1");
    expect(castle_pos.white_rooks & bit(Square::H1), "rook back on h1");
    expect(!(castle_pos.white_rooks & bit(Square::F1)), "no rook on f1");
    expect(castle_pos.castling == start.castling, "castling rights restored");

    // Test promotion
    Position promo_pos = parse_fen("8/2P5/8/8/8/8/8/8 w - - 0 1");
    Move promo_move = make_promotion_move(Square::C7, Square::C8, PieceType::Queen);
    make_move(promo_pos, promo_move, undo);
    expect(promo_pos.white_queens & bit(Square::C8), "queen on c8");
    expect(!(promo_pos.white_pawns & bit(Square::C7)), "no pawn on c7");
    expect(undo.was_promotion, "promotion recorded");
    expect(undo.promotion_piece == PieceType::Queen, "promotion to queen");

    // Unmake promotion
    unmake_move(promo_pos, promo_move, undo);
    expect(promo_pos.white_pawns & bit(Square::C7), "pawn back on c7");
    expect(!(promo_pos.white_queens & bit(Square::C8)), "no queen on c8");

    // Test en passant capture setup and execution
    Position ep_pos = parse_fen("rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2");
    Move ep_capture = make_special_move(Square::E5, Square::D6);
    make_move(ep_pos, ep_capture, undo);
    expect(ep_pos.white_pawns & bit(Square::D6), "ep white pawn on d6");
    expect(!(ep_pos.white_pawns & bit(Square::E5)), "ep no white pawn on e5");
    expect(!(ep_pos.black_pawns & bit(Square::D5)), "ep black pawn captured on d5");
    expect(undo.was_en_passant, "ep flag recorded");
    unmake_move(ep_pos, ep_capture, undo);
    expect(ep_pos.white_pawns & bit(Square::E5), "ep unmake white pawn on e5");
    expect(ep_pos.black_pawns & bit(Square::D5), "ep unmake black pawn on d5");
    expect(!(ep_pos.white_pawns & bit(Square::D6)), "ep unmake no pawn on d6");
    expect(ep_pos.en_passant == Square::D6, "ep unmake ep square restored");

    // Test multiple move sequence
    Position seq_pos = start_position();
    UndoInfo u1, u2, u3;
    Move m1 = make_move(Square::E2, Square::E4);
    make_move(seq_pos, m1, u1);
    Move m2 = make_move(Square::E7, Square::E5);
    make_move(seq_pos, m2, u2);
    Move m3 = make_move(Square::G1, Square::F3);
    make_move(seq_pos, m3, u3);

    // Unmake in reverse order
    unmake_move(seq_pos, m3, u3);
    unmake_move(seq_pos, m2, u2);
    unmake_move(seq_pos, m1, u1);

    expect(seq_pos.white_pawns == start.white_pawns, "sequence white pawns restored");
    expect(seq_pos.black_pawns == start.black_pawns, "sequence black pawns restored");
    expect(seq_pos.white_knights == start.white_knights, "sequence white knights restored");
    expect(seq_pos.side_to_move == Color::White, "sequence side to move restored");
    expect(seq_pos.zobrist_key == start.zobrist_key, "sequence zobrist restored");

    // Zobrist incremental vs recompute tests
    Position zpos = start_position();
    expect(zpos.zobrist_key == compute_zobrist(zpos), "zobrist start");
    UndoInfo zu1, zu2, zu3;
    Move zm1 = make_move(Square::E2, Square::E4);
    make_move(zpos, zm1, zu1);
    expect(zpos.zobrist_key == compute_zobrist(zpos), "zobrist after e4");
    Move zm2 = make_move(Square::D7, Square::D5);
    make_move(zpos, zm2, zu2);
    expect(zpos.zobrist_key == compute_zobrist(zpos), "zobrist after d5");
    Move zm3 = make_move(Square::E4, Square::D5);
    make_move(zpos, zm3, zu3);
    expect(zpos.zobrist_key == compute_zobrist(zpos), "zobrist after exd5");
    unmake_move(zpos, zm3, zu3);
    expect(zpos.zobrist_key == compute_zobrist(zpos), "zobrist unmake exd5");
    unmake_move(zpos, zm2, zu2);
    expect(zpos.zobrist_key == compute_zobrist(zpos), "zobrist unmake d5");
    unmake_move(zpos, zm1, zu1);
    expect(zpos.zobrist_key == start.zobrist_key, "zobrist back to start");

    if (failures != 0) {
        std::cerr << failures << " failure(s)\n";
        return 1;
    }
    std::cout << "representation ok\n";
    return 0;
}
