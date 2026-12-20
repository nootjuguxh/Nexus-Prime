#pragma once

#include "chess/move.hpp"
#include "chess/movegen.hpp"
#include "chess/position.hpp"
#include "chess/search.hpp"
#include "nexus/version.hpp"

#include <algorithm>
#include <cstdlib>
#include <iostream>
#include <sstream>
#include <string>
#include <string_view>

namespace nexus {

/// Format a search score as a UCI score token value ("cp N" or "mate N").
inline std::string format_uci_score(int score) {
    if (std::abs(score) >= kMateThreshold) {
        const int plies = kMateScore - std::abs(score);
        int moves = (plies + 1) / 2;
        if (score < 0) moves = -moves;
        return "mate " + std::to_string(moves);
    }
    return "cp " + std::to_string(score);
}

/// Find a legal move matching a UCI string (e.g. "e2e4", "e7e8q").
inline Move parse_uci_move(Position& pos, std::string_view uci_str) noexcept {
    MoveList legal;
    generate_legal_moves(pos, legal);
    for (Move m : legal) {
        if (move_to_string(m) == uci_str) {
            return m;
        }
    }
    return kNoMove;
}

/// Run the Universal Chess Interface (UCI) command loop on stdin/stdout.
inline void uci_loop() {
    Position pos = start_position();
    SearchEngine engine;
    int move_overhead_ms = 30;
    std::string line;

    while (std::getline(std::cin, line)) {
        std::istringstream iss(line);
        std::string cmd;
        if (!(iss >> cmd)) continue;

        if (cmd == "uci") {
            std::cout << "id name " << engine_name() << ' ' << engine_version() << '\n';
            std::cout << "id author NEXUS\n";
            std::cout << "option name UseNNUE type check default false\n";
            std::cout << "option name NNUEWeight type spin default 100 min 0 max 100\n";
            std::cout << "option name EvalFile type string default ai/models/nexus_nnue.bin\n";
            std::cout << "option name UsePVS type check default true\n";
            std::cout << "option name UseNullMove type check default true\n";
            std::cout << "option name UseLMR type check default true\n";
            std::cout << "option name UseEvalCache type check default true\n";
            std::cout << "option name UseMVVLVA type check default true\n";
            std::cout << "option name UseSingularExtensions type check default false\n";
            std::cout << "option name UseSEE type check default true\n";
            std::cout << "option name UseLMP type check default true\n";
            std::cout << "option name UseFutility type check default true\n";
            std::cout << "option name Move Overhead type spin default 30 min 0 max 5000\n";
            std::cout << "option name Hash type spin default 65536 min 1024 max 1048576\n";
            std::cout << "uciok\n" << std::flush;
        } else if (cmd == "setoption") {
            std::string label;
            if (!(iss >> label) || label != "name") continue;
            std::string token, name;
            while (iss >> token) {
                if (token == "value") break;
                if (!name.empty()) name += ' ';
                name += token;
            }
            std::string value;
            std::getline(iss, value);
            const auto first = value.find_first_not_of(" \t");
            if (first == std::string::npos) {
                value.clear();
            } else {
                value.erase(0, first);
            }

            if (name == "UsePVS" || name == "UseNullMove" || name == "UseLMR" ||
                name == "UseEvalCache" || name == "UseMVVLVA" ||
                name == "UseSingularExtensions" || name == "UseSEE" ||
                name == "UseLMP" || name == "UseFutility") {
                const bool enabled = value == "true" || value == "1";
                if (!engine.set_search_option(name, enabled)) {
                    std::cout << "info string unknown search option: " << name << '\n' << std::flush;
                }
            } else if (name == "UseNNUE") {
                const bool enabled = value == "true" || value == "1";
                if (!engine.set_use_nnue(enabled)) {
                    std::cout << "info string NNUE model must be loaded before enabling\n" << std::flush;
                }
            } else if (name == "NNUEWeight") {
                try {
                    if (!engine.set_nnue_weight(std::stoi(value))) {
                        std::cout << "info string invalid NNUEWeight\n" << std::flush;
                    }
                } catch (...) {
                    std::cout << "info string invalid NNUEWeight\n" << std::flush;
                }
            } else if (name == "Move Overhead") {
                try {
                    move_overhead_ms = std::clamp(std::stoi(value), 0, 5000);
                } catch (...) {
                    std::cout << "info string invalid Move Overhead\n" << std::flush;
                }
            } else if (name == "Hash") {
                try {
                    const std::size_t entries = static_cast<std::size_t>(std::stoull(value));
                    if (!engine.set_tt_size(entries)) {
                        std::cout << "info string invalid Hash size\n" << std::flush;
                    }
                } catch (...) {
                    std::cout << "info string invalid Hash size\n" << std::flush;
                }
            } else if (name == "EvalFile") {
                if (!value.empty()) {
                    if (!engine.load_nnue(value)) {
                        std::cout << "info string unable to load NNUE file: " << value << '\n' << std::flush;
                    }
                }
            }
        } else if (cmd == "isready") {
            std::cout << "readyok\n" << std::flush;
        } else if (cmd == "ucinewgame") {
            engine.clear();
            pos = start_position();
        } else if (cmd == "position") {
            std::string sub;
            iss >> sub;
            bool moves_pending = false;
            if (sub == "startpos") {
                pos = start_position();
            } else if (sub == "fen") {
                std::string fen, part;
                int fields = 0;
                while (fields < 6 && (iss >> part)) {
                    if (part == "moves") {
                        moves_pending = true;
                        break;
                    }
                    if (fields > 0) fen += ' ';
                    fen += part;
                    ++fields;
                }
                pos = parse_fen(fen);
            }
            std::string token;
            if (moves_pending || (iss >> token && token == "moves")) {
                UndoInfo undo;
                while (iss >> token) {
                    Move m = parse_uci_move(pos, token);
                    if (m != kNoMove) {
                        make_move(pos, m, undo);
                    }
                }
            }
        } else if (cmd == "go") {
            SearchLimits limits;
            limits.max_depth = 6;
            bool depth_set = false;
            int wtime = 0, btime = 0, winc = 0, binc = 0, movetime = 0, movestogo = 0;
            std::string tok;
            while (iss >> tok) {
                if (tok == "depth") {
                    iss >> limits.max_depth;
                    depth_set = true;
                }
                else if (tok == "movetime") iss >> movetime;
                else if (tok == "wtime") iss >> wtime;
                else if (tok == "btime") iss >> btime;
                else if (tok == "winc") iss >> winc;
                else if (tok == "binc") iss >> binc;
                else if (tok == "movestogo") iss >> movestogo;
                else if (tok == "nodes") iss >> limits.max_nodes;
                else if (tok == "infinite") limits.max_depth = 20;
            }
            if (movetime > 0) {
                // `movetime` is already the per-move budget, so spend it fully.
                limits.movetime_ms = std::max(1, movetime);
                limits.max_depth = 64;
            } else if (wtime > 0 || btime > 0) {
                const int our_time = (pos.side_to_move == Color::White) ? wtime : btime;
                const int our_inc = (pos.side_to_move == Color::White) ? winc : binc;
                const int overhead = std::min(move_overhead_ms, std::max(0, our_time / 4));
                const int usable = std::max(1, our_time - overhead);
                const int moves_to_go = movestogo > 0 ? movestogo : 30;
                int allocation = usable / moves_to_go + our_inc / 2;
                allocation = std::max(1, std::min(allocation, usable / 2));
                limits.movetime_ms = std::max(1, std::min(usable, allocation * 2));
                limits.max_depth = 64;
            } else if (limits.max_nodes > 0 && !depth_set) {
                // Node-limited searches must be free to iterate past the bare-go depth cap.
                limits.max_depth = 64;
            }

            const SearchStats stats = engine.search(pos, limits);
            std::cout << "info depth " << stats.depth
                      << " score " << format_uci_score(stats.score)
                      << " nodes " << stats.nodes
                      << " nps " << stats.nps;
            if (!stats.pv.empty()) {
                std::cout << " pv";
                for (Move m : stats.pv) {
                    std::cout << ' ' << move_to_string(m);
                }
            }
            std::cout << '\n';
            std::cout << "info string singular_extensions "
                      << stats.singular_extensions << '\n';
            std::cout << "bestmove " << move_to_string(stats.best_move) << '\n' << std::flush;
        } else if (cmd == "stop") {
            // Synchronous search already completes or respects limits.
        } else if (cmd == "quit") {
            break;
        }
    }
}

}  // namespace nexus
