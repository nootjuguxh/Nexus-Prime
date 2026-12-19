#include "chess/eval.hpp"
#include "chess/movegen.hpp"
#include "chess/position.hpp"
#include "chess/uci.hpp"
#include "nexus/version.hpp"

#include <chrono>
#include <iostream>
#include <string>
#include <string_view>

namespace {

void print_breakdown(const nexus::EvalBreakdown& b) {
    std::cout << b.material << '\t'
              << b.pst << '\t'
              << b.mobility << '\t'
              << b.pawn_structure << '\t'
              << b.king_safety << '\t'
              << b.king_attack << '\t'
              << b.bishop_pair << '\t'
              << b.rook_files << '\t'
              << b.coordination << '\t'
              << b.threats << '\t'
              << b.space << '\t'
              << b.endgame << '\t'
              << b.tempo << '\t'
              << b.total() << '\n';
}

}  // namespace

int main(int argc, char* argv[]) {
    if (argc > 1 && std::string_view(argv[1]) == "--uci") {
        nexus::uci_loop();
        return 0;
    }

    if (argc > 2 && std::string_view(argv[1]) == "--eval") {
        const nexus::Position pos = nexus::parse_fen(argv[2]);
        print_breakdown(nexus::evaluate_detailed(pos));
        return 0;
    }

    if (argc > 1 && std::string_view(argv[1]) == "--eval-batch") {
        std::string line;
        while (std::getline(std::cin, line)) {
            if (line.empty()) continue;
            const nexus::Position pos = nexus::parse_fen(line);
            print_breakdown(nexus::evaluate_detailed(pos));
        }
        return 0;
    }

    if (argc > 2 && std::string_view(argv[1]) == "--perft") {
        const int depth = std::stoi(argv[2]);
        const char* fen = argc > 3
            ? argv[3]
            : "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
        nexus::Position pos = nexus::parse_fen(fen);
        if (argc > 4 && std::string_view(argv[4]) == "divide") {
            nexus::MoveList legal;
            nexus::generate_legal_moves(pos, legal);
            std::uint64_t total = 0;
            for (nexus::Move m : legal) {
                nexus::UndoInfo undo;
                nexus::make_move(pos, m, undo);
                const std::uint64_t count = nexus::perft(pos, depth - 1);
                nexus::unmake_move(pos, m, undo);
                total += count;
                std::cout << nexus::move_to_string(m) << ' ' << count << '\n';
            }
            std::cout << "total " << total << '\n';
            return 0;
        }
        const auto start = std::chrono::steady_clock::now();
        const std::uint64_t nodes = nexus::perft(pos, depth);
        const auto elapsed = std::chrono::duration_cast<std::chrono::microseconds>(
            std::chrono::steady_clock::now() - start).count();
        std::cout << "perft depth " << depth << " nodes " << nodes
                  << " time_us " << elapsed;
        if (elapsed > 0) {
            std::cout << " nps " << (nodes * 1000000ULL / static_cast<std::uint64_t>(elapsed));
        }
        std::cout << '\n';
        return 0;
    }

    if (argc > 2 && std::string_view(argv[1]) == "--eval-bench") {
        const int iterations = std::stoi(argv[2]);
        const char* fen = argc > 3
            ? argv[3]
            : "r1bq1rk1/pp2bppp/2n1pn2/3p4/3P4/2N1PN2/PP3PPP/R1BQKB1R w KQ - 0 1";
        const nexus::Position pos = nexus::parse_fen(fen);
        volatile int sink = 0;
        const auto start = std::chrono::steady_clock::now();
        for (int i = 0; i < iterations; ++i) {
            sink = sink + nexus::evaluate(pos);
        }
        const auto elapsed = std::chrono::duration_cast<std::chrono::microseconds>(
            std::chrono::steady_clock::now() - start).count();
        std::cout << "eval iterations " << iterations << " time_us " << elapsed;
        if (elapsed > 0) {
            std::cout << " nps " << (static_cast<std::uint64_t>(iterations) * 1000000ULL /
                                     static_cast<std::uint64_t>(elapsed));
        }
        std::cout << '\n';
        return 0;
    }

    std::cout << nexus::engine_name() << ' ' << nexus::engine_version() << '\n';
    std::cout << "status: uci-ready\n";
    std::cout << "search: available\n";
    return 0;
}
