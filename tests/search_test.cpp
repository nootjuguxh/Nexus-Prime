#include "chess/eval.hpp"
#include "chess/move.hpp"
#include "chess/movegen.hpp"
#include "chess/position.hpp"
#include "chess/search.hpp"

#include <iostream>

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

    // 1. Start position evaluation is symmetric apart from the tempo and bias terms
    Position start = start_position();
    expect(evaluate(start) == 40, "startpos eval is tempo and bias only");

    Position king_pawn_endgame = parse_fen("k7/8/8/8/8/8/3PPP2/4K3 w - - 0 1");
    expect(
        evaluate_detailed(king_pawn_endgame).king_safety == 0,
        "king shelter is not scored without enemy heavy pieces");
    Position rook_endgame = parse_fen("k6r/8/8/8/8/8/3PPP2/4K3 w - - 0 1");
    expect(
        evaluate_detailed(rook_endgame).king_safety == 36,
        "king shelter remains valued against an enemy rook");
    expect(evaluate_detailed(start).king_attack == 0, "startpos has no king attack");
    expect(
        evaluate_detailed(parse_fen("7k/8/8/8/3Q4/8/8/4K3 w - - 0 1")).king_attack > 0,
        "queen aimed at an exposed king scores a king attack");
    expect(
        evaluate_detailed(parse_fen("7k/8/8/8/3Q4/8/8/4K3 b - - 0 1")).king_attack < 0,
        "king attack is scored from the side to move's perspective");

    // 2. Mate-in-1 tactical test (White to move, Qh5-f7# or Qxf7#)
    Position mate1 = parse_fen("r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4");
    SearchEngine engine;
    SearchStats s1 = engine.search(mate1, SearchLimits{.max_depth = 2});
    expect(s1.best_move == make_move(Square::H5, Square::F7), "scholar mate found");
    expect(s1.score > kMateThreshold, "mate score detected");
    expect(s1.nodes > 0, "nodes > 0");
    expect(!s1.pv.empty(), "pv non-empty");

    engine.clear();
    SearchStats q_mate = engine.search(mate1, SearchLimits{.max_depth = 1});
    expect(q_mate.best_move == make_move(Square::H5, Square::F7), "quiescence sees mate after a checking move");
    expect(q_mate.score > kMateThreshold, "quiescence resolves checkmate");

    // 3. Quiescence resolves hanging queen (White rook a1 can capture undefended black queen on a5)
    Position qpos = parse_fen("4k3/8/8/q7/8/8/8/R3K3 w - - 0 1");
    SearchStats sq = engine.search(qpos, SearchLimits{.max_depth = 1});
    expect(sq.best_move == make_move(Square::A1, Square::A5), "captures hanging queen");
    expect(sq.score > 450, "winning material score");

    // 4. Fifty-move draws must bypass stale TT cutoffs
    Position normal_clock = parse_fen("4k3/8/8/8/8/8/4PPP1/4K3 w - - 0 1");
    SearchStats normal_search = engine.search(normal_clock, SearchLimits{.max_depth = 4});
    expect(normal_search.score != 0, "normal position has a non-zero score");
    Position fifty_clock = parse_fen("4k3/8/8/8/8/8/4PPP1/4K3 w - - 100 60");
    SearchStats fifty_search = engine.search(fifty_clock, SearchLimits{.max_depth = 4});
    expect(fifty_search.score == 0, "fifty-move draw bypasses stale TT cutoffs");

    // 5. Timed search respects clock and returns a legal move
    engine.clear();
    SearchStats st = engine.search(start, SearchLimits{.max_depth = 20, .movetime_ms = 50});
    expect(st.best_move != kNoMove, "timed search returned a move");
    expect(st.depth >= 1, "timed search completed at least depth 1");
    expect(st.nodes > 0, "timed search visited nodes");

    MoveList legal;
    generate_legal_moves(start, legal);
    bool is_legal = false;
    for (Move m : legal) {
        if (m == st.best_move) {
            is_legal = true;
            break;
        }
    }
    expect(is_legal, "timed search move is legal");

    engine.clear();
    SearchStats first_hist = engine.search(start, SearchLimits{.max_depth = 4});
    SearchStats aged_hist = engine.search(start, SearchLimits{.max_depth = 4});
    expect(first_hist.best_move != kNoMove, "first history-aging search returned a move");
    expect(aged_hist.best_move != kNoMove, "aged history search returned a move");
    bool aged_legal = false;
    for (Move m : legal) {
        if (m == aged_hist.best_move) {
            aged_legal = true;
            break;
        }
    }
    expect(aged_legal, "aged history search move is legal");

    engine.clear();
    SearchStats node_limited = engine.search(
        start, SearchLimits{.max_depth = 64, .max_nodes = 80'000});
    expect(node_limited.best_move != kNoMove, "node-limited search returned a move");
    expect(node_limited.depth > 6, "node-limited search iterated past depth 6");
    expect(node_limited.nodes >= 80'000, "node-limited search reached the node budget");
    bool node_move_legal = false;
    for (Move m : legal) {
        if (m == node_limited.best_move) {
            node_move_legal = true;
            break;
        }
    }
    expect(node_move_legal, "node-limited search move is legal");

    Position null_position = parse_fen(
        "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1");
    const std::string original_fen = to_fen(null_position);
    const std::uint64_t original_hash = null_position.zobrist_key;
    UndoInfo null_undo;
    make_null_move(null_position, null_undo);
    expect(null_position.side_to_move == Color::White, "null move toggles side");
    expect(null_position.en_passant == Square::None, "null move clears en-passant");
    expect(null_position.zobrist_key == compute_zobrist(null_position), "null move hash is consistent");
    unmake_null_move(null_position, null_undo);
    expect(to_fen(null_position) == original_fen, "null move restores position");
    expect(null_position.zobrist_key == original_hash, "null move restores hash");

    // 5. Static Exchange Evaluation
    {
        Position free_queen = parse_fen("4k3/8/8/q7/8/8/8/R3K3 w - - 0 1");
        expect(
            SearchEngine::see(free_queen, make_move(Square::A1, Square::A5)) == 900,
            "SEE values an undefended queen capture");

        Position losing_exchange = parse_fen("4k3/8/3p4/4p3/8/8/8/4R1K1 w - - 0 1");
        expect(
            SearchEngine::see(losing_exchange, make_move(Square::E1, Square::E5)) == -400,
            "SEE detects a losing rook-for-pawn exchange");

        Position even_trade = parse_fen("4k3/8/8/r3r3/8/8/8/4R1K1 w - - 0 1");
        expect(
            SearchEngine::see(even_trade, make_move(Square::E1, Square::E5)) == 0,
            "SEE rates a rook-for-rook trade as even");
    }

    SearchEngine singular_engine;
    expect(
        singular_engine.set_search_option("UseSingularExtensions", true),
        "singular-extension option is available");
    Position singular_position = parse_fen(
        "2br2k1/1p2b1pp/2n1pn2/1p2N3/r2P4/P3BN2/1P2PPPP/2R1KB1R w K - 4 16");
    const std::string singular_fen = to_fen(singular_position);
    const std::uint64_t singular_hash = singular_position.zobrist_key;
    const SearchStats singular_stats = singular_engine.search(
        singular_position,
        SearchLimits{.max_depth = 20, .max_nodes = 50'000});
    MoveList singular_legal;
    generate_legal_moves(singular_position, singular_legal);
    bool singular_bestmove_is_legal = false;
    for (Move move : singular_legal) {
        if (move == singular_stats.best_move) {
            singular_bestmove_is_legal = true;
            break;
        }
    }
    expect(singular_stats.singular_extensions > 0, "singular extension candidate is exercised");
    expect(singular_bestmove_is_legal, "singular extension search returns a legal move");
    expect(to_fen(singular_position) == singular_fen, "singular verification restores position");
    expect(
        singular_position.zobrist_key == singular_hash,
        "singular verification restores position hash");

    if (failures != 0) {
        std::cerr << failures << " failure(s)\n";
        return 1;
    }
    std::cout << "search ok\n";
    return 0;
}
