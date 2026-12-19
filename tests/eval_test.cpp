#include "chess/eval.hpp"
#include "chess/position.hpp"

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

    const Position start = start_position();
    const EvalBreakdown start_eval = evaluate_detailed(start);
    expect(evaluate(start) == 40, "startpos eval is tempo and bias only");
    expect(start_eval.material == 0, "startpos material is balanced");
    expect(start_eval.pst == 0, "startpos pst is balanced");
    expect(start_eval.pawn_structure == 0, "startpos pawn structure is balanced");
    expect(start_eval.king_safety == 0, "startpos king safety is balanced");
    expect(start_eval.king_attack == 0, "startpos has no king attack");
    expect(start_eval.mobility == 0, "startpos mobility is balanced");
    expect(start_eval.threats == 0, "startpos threats are balanced");

    const Position queen_up = parse_fen("4k3/8/8/8/8/8/8/3QK3 w - - 0 1");
    const EvalBreakdown queen_eval = evaluate_detailed(queen_up);
    expect(queen_eval.material == 900, "queen is worth 900 material");
    expect(evaluate(queen_up) > 900, "extra queen is clearly winning");

    const Position passed_low = parse_fen("4k3/8/8/8/3P4/8/8/4K3 w - - 0 1");
    const Position passed_high = parse_fen("4k3/8/3P4/8/8/8/8/4K3 w - - 0 1");
    expect(evaluate_detailed(passed_low).pawn_structure > 0, "passed pawn is rewarded");
    expect(evaluate_detailed(passed_high).pawn_structure >
               evaluate_detailed(passed_low).pawn_structure,
           "more advanced passed pawn is worth more");

    const Position bishop_pair = parse_fen("4k3/8/8/8/8/8/8/2B1KB2 w - - 0 1");
    expect(evaluate_detailed(bishop_pair).bishop_pair == 30, "bishop pair is rewarded");

    const Position open_rook = parse_fen("4k3/8/8/8/8/8/8/R3K3 w - - 0 1");
    const Position blocked_rook = parse_fen("4k3/8/8/8/8/8/P7/R3K3 w - - 0 1");
    expect(evaluate_detailed(open_rook).rook_files >
               evaluate_detailed(blocked_rook).rook_files,
           "open rook file is worth more than a blocked file");

    const Position safe_king = parse_fen("1r3qk1/5ppp/8/8/8/8/5PPP/6KR w - - 0 1");
    const Position exposed_king = parse_fen("1r3qk1/5ppp/8/8/8/4PPP1/5K2/6QR w - - 0 1");
    expect(evaluate_detailed(exposed_king).king_safety <
               evaluate_detailed(safe_king).king_safety - 20,
           "king off the back rank is less safe than a castled king");

    const Position queen_checking = parse_fen("7k/8/8/8/3Q4/8/8/4K3 w - - 0 1");
    const Position queen_checking_black = parse_fen("7k/8/8/8/3Q4/8/8/4K3 b - - 0 1");
    expect(evaluate_detailed(queen_checking).king_attack > 0,
           "queen aimed at an exposed king scores a king attack");
    expect(evaluate_detailed(queen_checking_black).king_attack < 0,
           "king attack is scored from the side to move's perspective");

    const Position knight_forks_rook = parse_fen("3r3k/8/2N5/8/8/8/8/4K3 w - - 0 1");
    expect(evaluate_detailed(knight_forks_rook).threats > 0,
           "knight attacking an undefended rook is a threat");

    const Position central_queen = parse_fen("4k3/8/8/8/3Q4/8/8/4K3 w - - 0 1");
    const Position corner_queen = parse_fen("4k3/8/8/8/8/8/8/Q3K3 w - - 0 1");
    expect(evaluate_detailed(central_queen).mobility >
               evaluate_detailed(corner_queen).mobility,
           "central queen has more mobility than a corner queen");

    const Position game3_critical =
        parse_fen("1n3rk1/1p3ppp/8/1p1Pp3/8/Q3PPP1/PP3K2/R4B1q b - - 1 20");
    const EvalBreakdown game3 = evaluate_detailed(game3_critical);
    expect(game3.king_safety > 0, "game 3 critical position: Black has safer king");
    expect(game3.king_attack > 0, "game 3 critical position: Black has the attack");
    expect(evaluate(game3_critical) > 0,
           "game 3 critical position no longer favours White statically");

    if (failures == 0) {
        std::cout << "eval tests passed\n";
        return 0;
    }
    std::cerr << failures << " eval test(s) failed\n";
    return 1;
}
