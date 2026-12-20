#include "chess/nnue.hpp"
#include "chess/nnue_v6.hpp"
#include "chess/search.hpp"

#include <cmath>
#include <cstdint>
#include <cstdio>
#include <fstream>
#include <iostream>
#include <string>
#include <vector>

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
        const std::string v6_path = "nnue_v6_synth.bin";
        {
            std::ofstream out(v6_path, std::ios::binary);
            const char magic[8] = {'N', 'X', 'N', 'N', 'U', 'E', '0', '2'};
            const int features = 768;
            const int hidden = 256;
            const int scale = 64;
            const int version = 2;
            out.write(magic, 8);
            out.write(reinterpret_cast<const char*>(&features), sizeof(features));
            out.write(reinterpret_cast<const char*>(&hidden), sizeof(hidden));
            out.write(reinterpret_cast<const char*>(&scale), sizeof(scale));
            out.write(reinterpret_cast<const char*>(&version), sizeof(version));
            std::vector<std::int16_t> ft_weight(768 * 256, 0);
            std::vector<std::int16_t> ft_bias(256, 64);
            std::vector<std::int16_t> out_weight(512, 1);
            const std::int16_t out_bias = 0;
            // Give every feature a distinct first-column weight so quiet,
            // capture, en passant, promotion, and castling updates change
            // the accumulator.
            for (int feature = 0; feature < 768; ++feature) {
                ft_weight[static_cast<std::size_t>(feature * 256)] =
                    static_cast<std::int16_t>((feature % 17) + 1);
            }
            out.write(reinterpret_cast<const char*>(ft_weight.data()),
                      static_cast<std::streamsize>(ft_weight.size() * sizeof(std::int16_t)));
            out.write(reinterpret_cast<const char*>(ft_bias.data()),
                      static_cast<std::streamsize>(ft_bias.size() * sizeof(std::int16_t)));
            out.write(reinterpret_cast<const char*>(out_weight.data()),
                      static_cast<std::streamsize>(out_weight.size() * sizeof(std::int16_t)));
            out.write(reinterpret_cast<const char*>(&out_bias), sizeof(out_bias));
        }

        nexus::IncrementalNNUE v6;
        if (!v6.load(v6_path)) {
            std::cerr << "failed to load synthetic V6 NNUE\n";
            return 1;
        }
        nexus::QuantizedNNUE reject_v5;
        if (reject_v5.load(v6_path)) {
            std::cerr << "V5 loader accepted a V6 net\n";
            return 1;
        }

        nexus::Position start_v6 = nexus::start_position();
        v6.refresh(start_v6);
        const auto start_white = v6.accumulator(nexus::Color::White);
        const auto start_black = v6.accumulator(nexus::Color::Black);
        const int start_eval = v6.evaluate(start_v6);

        nexus::UndoInfo undo;
        const nexus::Move e2e4 = nexus::make_move(nexus::Square::E2, nexus::Square::E4);
        nexus::make_move(start_v6, e2e4, undo);
        v6.remove_piece(nexus::Piece{nexus::PieceType::Pawn, nexus::Color::White}, nexus::Square::E2);
        v6.add_piece(nexus::Piece{nexus::PieceType::Pawn, nexus::Color::White}, nexus::Square::E4);

        nexus::IncrementalNNUE refreshed;
        if (!refreshed.load(v6_path)) {
            std::cerr << "failed to reload synthetic V6 NNUE\n";
            return 1;
        }
        refreshed.refresh(start_v6);
        if (v6.accumulator(nexus::Color::White) != refreshed.accumulator(nexus::Color::White) ||
            v6.accumulator(nexus::Color::Black) != refreshed.accumulator(nexus::Color::Black)) {
            std::cerr << "V6 incremental accumulator diverged from refresh after e2e4\n";
            return 1;
        }
        if (v6.evaluate(start_v6) != refreshed.evaluate(start_v6)) {
            std::cerr << "V6 incremental evaluate diverged from refresh after e2e4\n";
            return 1;
        }
        if (start_white == v6.accumulator(nexus::Color::White) &&
            start_black == v6.accumulator(nexus::Color::Black) &&
            start_eval == v6.evaluate(start_v6)) {
            std::cerr << "V6 e2e4 left the accumulator unchanged\n";
            return 1;
        }

        // Sequential evaluate() must refresh when the position changes.
        // The previous path reused the first accumulator after dirty_ cleared.
        nexus::IncrementalNNUE sequential;
        if (!sequential.load(v6_path)) {
            std::cerr << "failed to load synthetic V6 NNUE for sequential eval\n";
            return 1;
        }
        nexus::Position sequential_pos = nexus::start_position();
        sequential.evaluate(sequential_pos);
        nexus::UndoInfo sequential_undo;
        nexus::make_move(sequential_pos, e2e4, sequential_undo);
        sequential.evaluate(sequential_pos);
        nexus::IncrementalNNUE sequential_refresh;
        if (!sequential_refresh.load(v6_path)) {
            std::cerr << "failed to reload synthetic V6 NNUE for sequential eval\n";
            return 1;
        }
        sequential_refresh.refresh(sequential_pos);
        if (sequential.accumulator(nexus::Color::White) !=
                sequential_refresh.accumulator(nexus::Color::White) ||
            sequential.accumulator(nexus::Color::Black) !=
                sequential_refresh.accumulator(nexus::Color::Black) ||
            sequential.evaluate(sequential_pos) != sequential_refresh.evaluate(sequential_pos)) {
            std::cerr << "V6 sequential evaluate reused a stale accumulator after e2e4\n";
            return 1;
        }

        const auto check_apply_undo = [&](const char* fen, nexus::Move move, const char* label) {
            nexus::IncrementalNNUE net;
            if (!net.load(v6_path)) {
                std::cerr << "failed to load synthetic V6 NNUE for " << label << '\n';
                return false;
            }
            nexus::Position pos = nexus::parse_fen(fen);
            net.refresh(pos);
            const auto before_white = net.accumulator(nexus::Color::White);
            const auto before_black = net.accumulator(nexus::Color::Black);
            nexus::UndoInfo move_undo;
            nexus::make_move(pos, move, move_undo);
            net.apply_move(pos, move, move_undo);

            nexus::IncrementalNNUE expected;
            if (!expected.load(v6_path)) {
                std::cerr << "failed to reload synthetic V6 NNUE for " << label << '\n';
                return false;
            }
            expected.refresh(pos);
            if (net.accumulator(nexus::Color::White) != expected.accumulator(nexus::Color::White) ||
                net.accumulator(nexus::Color::Black) != expected.accumulator(nexus::Color::Black) ||
                net.evaluate(pos) != expected.evaluate(pos)) {
                std::cerr << "V6 apply_move diverged from refresh after " << label << '\n';
                return false;
            }

            nexus::unmake_move(pos, move, move_undo);
            net.undo_move(pos, move, move_undo);
            if (net.accumulator(nexus::Color::White) != before_white ||
                net.accumulator(nexus::Color::Black) != before_black) {
                std::cerr << "V6 undo_move did not restore the accumulator after " << label << '\n';
                return false;
            }
            return true;
        };

        if (!check_apply_undo(
                "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
                nexus::make_move(nexus::Square::E2, nexus::Square::E4),
                "e2e4") ||
            !check_apply_undo(
                "rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2",
                nexus::make_move(nexus::Square::E4, nexus::Square::D5),
                "e4d5") ||
            !check_apply_undo(
                "rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3",
                nexus::make_special_move(nexus::Square::E5, nexus::Square::F6),
                "e5f6") ||
            !check_apply_undo(
                "8/P6k/8/8/8/8/8/K7 w - - 0 1",
                nexus::make_promotion_move(
                    nexus::Square::A7, nexus::Square::A8, nexus::PieceType::Queen),
                "a7a8q") ||
            !check_apply_undo(
                "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1",
                nexus::make_special_move(nexus::Square::E1, nexus::Square::G1),
                "e1g1")) {
            return 1;
        }

        nexus::SearchEngine v6_engine;
        if (!v6_engine.load_nnue(v6_path) || !v6_engine.set_use_nnue(true)) {
            std::cerr << "failed to enable V6 NNUE in search\n";
            return 1;
        }
        if (v6_engine.set_nnue_weight(-1) || v6_engine.set_nnue_weight(101)) {
            std::cerr << "V6 NNUE accepted out-of-range weight\n";
            return 1;
        }
        for (const int weight : {0, 30, 50, 100}) {
            if (!v6_engine.set_nnue_weight(weight)) {
                std::cerr << "V6 NNUE rejected valid weight " << weight << '\n';
                return 1;
            }
            nexus::Position v6_search_pos = nexus::start_position();
            const auto v6_stats = v6_engine.search(v6_search_pos, {.max_depth = 3});
            if (v6_stats.best_move == nexus::kNoMove || v6_stats.nodes == 0) {
                std::cerr << "V6 NNUE hybrid search did not return a move at weight "
                          << weight << '\n';
                return 1;
            }
        }

        std::remove(v6_path.c_str());
        std::cout << "nnue ok positions=" << rows << " v6=1\n";
    return 0;
}
