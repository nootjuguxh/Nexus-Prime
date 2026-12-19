#include "chess/movegen.hpp"
#include "chess/position.hpp"
#include "chess/types.hpp"

#include <cstdint>
#include <iostream>
#include <vector>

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

    const auto tactical_generation_matches_full_legal_moves = [](Position pos) {
        MoveList legal;
        MoveList tactical;
        generate_legal_moves(pos, legal);
        generate_legal_tactical_moves(pos, tactical);
        int expected_count = 0;
        for (Move move : legal) {
            if (is_tactical_move(pos, move)) ++expected_count;
        }
        if (tactical.size() != expected_count) return false;
        for (Move move : tactical) {
            bool found = false;
            for (Move legal_move : legal) {
                if (move == legal_move && is_tactical_move(pos, legal_move)) {
                    found = true;
                    break;
                }
            }
            if (!found) return false;
        }
        return true;
    };

    const auto incremental_eval_matches_recompute = [](const Position& pos) {
        Position recomputed = pos;
        recomputed.recompute_bitboards();
        return recomputed.material_score == pos.material_score &&
               recomputed.pst_score == pos.pst_score &&
               recomputed.non_pawn_material == pos.non_pawn_material;
    };

    // 1. Startpos perft
    Position start = start_position();
    expect(perft(start, 1) == 20ULL, "startpos perft 1");
    expect(perft(start, 2) == 400ULL, "startpos perft 2");
    expect(perft(start, 3) == 8902ULL, "startpos perft 3");
    expect(perft(start, 4) == 197281ULL, "startpos perft 4");
    expect(start.zobrist_key == compute_zobrist(start), "startpos zobrist preserved after perft");
    expect(incremental_eval_matches_recompute(start), "startpos incremental eval preserved after perft");

    // 2. Kiwipete perft (castling, promotions, captures, pins)
    Position kiwipete = parse_fen("r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1");
    expect(perft(kiwipete, 1) == 48ULL, "kiwipete perft 1");
    expect(perft(kiwipete, 2) == 2039ULL, "kiwipete perft 2");
    expect(perft(kiwipete, 3) == 97862ULL, "kiwipete perft 3");
    expect(incremental_eval_matches_recompute(kiwipete), "kiwipete incremental eval preserved after perft");
    expect(tactical_generation_matches_full_legal_moves(start), "tactical startpos moves match full legal generation");
    expect(tactical_generation_matches_full_legal_moves(kiwipete), "tactical Kiwipete moves preserve pins and captures");
    expect(tactical_generation_matches_full_legal_moves(
        parse_fen("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1")),
        "tactical generation includes en passant");
    expect(tactical_generation_matches_full_legal_moves(
        parse_fen("4k3/P7/8/8/8/8/8/4K3 w - - 0 1")),
        "tactical generation includes quiet promotions");
    expect(tactical_generation_matches_full_legal_moves(
        parse_fen("1r2k3/P7/8/8/8/8/8/4K3 w - - 0 1")),
        "tactical generation includes capture promotions");

    // 3. Position 3 (en passant & pins)
    Position pos3 = parse_fen("8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1");
    expect(perft(pos3, 1) == 14ULL, "pos3 perft 1");
    expect(perft(pos3, 2) == 191ULL, "pos3 perft 2");
    expect(perft(pos3, 3) == 2812ULL, "pos3 perft 3");
    expect(perft(pos3, 4) == 43238ULL, "pos3 perft 4");
    expect(perft(pos3, 5) == 674624ULL, "pos3 perft 5 (en passant check evasion)");

    // En passant captures a checking pawn while the landing square is not on
    // the check ray; the moved pawn must be validated by simulation.
    Position ep_evasion = parse_fen("8/8/3p4/1Pp3kr/1K3R2/8/4P1P1/8 w - c6 0 3");
    MoveList ep_moves;
    generate_legal_moves(ep_evasion, ep_moves);
    bool has_ep_evasion = false;
    for (Move m : ep_moves) {
        if (move_to_string(m) == "b5c6") has_ep_evasion = true;
    }
    expect(has_ep_evasion, "en passant capture of checker is legal");

    // 4. Position 4 (promotions & castling)
    Position pos4 = parse_fen("r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1");
    expect(perft(pos4, 1) == 6ULL, "pos4 perft 1");
    expect(perft(pos4, 2) == 264ULL, "pos4 perft 2");
    expect(perft(pos4, 3) == 9467ULL, "pos4 perft 3");
    expect(incremental_eval_matches_recompute(pos4), "pos4 incremental eval preserved after promotions and captures");

    // 5. Check, checkmate, stalemate
    Position mate_pos = parse_fen("rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3");
    expect(in_check(mate_pos), "fool's mate in check");
    expect(is_checkmate(mate_pos), "fool's mate is checkmate");
    expect(!is_stalemate(mate_pos), "fool's mate not stalemate");

    Position stale_pos = parse_fen("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1");
    expect(!in_check(stale_pos), "stalemate not in check");
    expect(!is_checkmate(stale_pos), "stalemate not checkmate");
    expect(is_stalemate(stale_pos), "stalemate detected");

    // 6. Fifty-move rule and threefold repetition
    Position fifty_pos = parse_fen("8/8/8/8/8/8/4K3/4k3 w - - 100 60");
    expect(is_fifty_move_draw(fifty_pos), "fifty move draw at 100");
    Position forty_nine = parse_fen("8/8/8/8/8/8/4K3/4k3 w - - 99 60");
    expect(!is_fifty_move_draw(forty_nine), "not fifty move draw at 99");

    std::vector<std::uint64_t> hist = {111ULL, 222ULL, 111ULL, 333ULL, 111ULL};
    expect(is_threefold_repetition(111ULL, hist), "threefold repetition detected");
    expect(!is_threefold_repetition(222ULL, hist), "near-repetition not threefold");

    if (failures != 0) {
        std::cerr << failures << " failure(s)\n";
        return 1;
    }
    std::cout << "movegen ok\n";
    return 0;
}
