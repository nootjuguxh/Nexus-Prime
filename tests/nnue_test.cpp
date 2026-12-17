#include "chess/nnue.hpp"
#include "chess/search.hpp"

#include <cmath>
#include <fstream>
#include <iostream>
#include <string>

int main() {
    nexus::QuantizedNNUE nnue;
        if (!nnue.load("../ai/models/nexus_nnue.bin") &&
            !nnue.load("ai/models/nexus_nnue.bin")) {
        std::cerr << "failed to load quantized NNUE model\n";
        return 1;
    }

        std::ifstream cases("ai/models/quantized_test_positions.tsv");
        if (!cases) {
            std::cerr << "failed to load quantized NNUE test positions\n";
            return 1;
        }

        std::string line;
        int rows = 0;
        while (std::getline(cases, line)) {
            const auto separator = line.find('\t');
            if (separator == std::string::npos) {
                std::cerr << "invalid quantized NNUE test row\n";
                return 1;
            }
            const int expected = std::stoi(line.substr(0, separator));
            const nexus::Position pos = nexus::parse_fen(line.substr(separator + 1));
            const int actual = nnue.evaluate(pos);
            if (actual != expected) {
                std::cerr << "quantized NNUE mismatch: expected " << expected
                          << " got " << actual << '\n';
                return 1;
            }
            ++rows;
        }
        if (rows < 4) {
            std::cerr << "insufficient quantized NNUE test positions\n";
            return 1;
        }

        nexus::SearchEngine engine;
        if (!engine.load_nnue("ai/models/nexus_nnue.bin") || !engine.set_use_nnue(true)) {
            std::cerr << "failed to enable NNUE in search\n";
            return 1;
        }
        nexus::Position start = nexus::start_position();
        const auto stats = engine.search(start, {.max_depth = 1});
        if (stats.best_move == nexus::kNoMove || stats.nodes == 0) {
            std::cerr << "NNUE search did not return a move\n";
            return 1;
    }
        std::cout << "nnue ok positions=" << rows << '\n';
    return 0;
}
