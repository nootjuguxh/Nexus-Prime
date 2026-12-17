#include "chess/eval.hpp"
#include "chess/position.hpp"
#include "chess/uci.hpp"
#include "nexus/version.hpp"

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

    std::cout << nexus::engine_name() << ' ' << nexus::engine_version() << '\n';
    std::cout << "status: uci-ready\n";
    std::cout << "search: available\n";
    return 0;
}
