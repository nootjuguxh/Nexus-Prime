#pragma once

#include "chess/eval.hpp"
#include "chess/move.hpp"
#include "chess/movegen.hpp"
#include "chess/nnue.hpp"
#include "chess/nnue_v6.hpp"
#include "chess/position.hpp"
#include "chess/types.hpp"

#include <algorithm>
#include <array>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <fstream>
#include <limits>
#include <string>
#include <string_view>
#include <vector>

namespace nexus {

struct SearchLimits {
    int max_depth = 6;
    int movetime_ms = 0;       // 0 = no time limit
    std::uint64_t max_nodes = 0;  // 0 = no node limit
};

struct SearchStats {
    int depth = 0;
    std::uint64_t nodes = 0;
    std::uint64_t nps = 0;
    std::uint64_t singular_extensions = 0;
    int score = 0;
    Move best_move = kNoMove;
    std::vector<Move> pv;
    bool stopped = false;
};

enum class TTFlag : std::uint8_t { None = 0, Exact, Lower, Upper };

struct TTEntry {
    std::uint64_t key = 0;
    int16_t score = 0;
    uint8_t depth = 0;
    TTFlag flag = TTFlag::None;
    Move best_move = kNoMove;
};

class TranspositionTable {
public:
    explicit TranspositionTable(std::size_t entries = 1 << 16) : table_(entries) {}
    void resize(std::size_t entries) noexcept {
        if (entries < 1024) entries = 1024;
        std::size_t power_of_two = 1;
        while (power_of_two < entries && power_of_two <= (std::numeric_limits<std::size_t>::max() >> 1)) {
            power_of_two <<= 1;
        }
        table_.assign(power_of_two, TTEntry{});
    }

    void clear() noexcept {
        std::fill(table_.begin(), table_.end(), TTEntry{});
    }

    const TTEntry* probe(std::uint64_t key) const noexcept {
        const TTEntry& entry = table_[key & (table_.size() - 1)];
        return (entry.flag != TTFlag::None && entry.key == key) ? &entry : nullptr;
    }

    void store(std::uint64_t key, int depth, int score, TTFlag flag, Move best_move) noexcept {
        TTEntry& entry = table_[key & (table_.size() - 1)];
        const bool same_key = entry.key == key;
        if (entry.flag == TTFlag::None || same_key || depth >= entry.depth) {
            entry.key = key;
            entry.depth = static_cast<uint8_t>(depth);
            entry.score = static_cast<int16_t>(score);
            entry.flag = flag;
            if (best_move != kNoMove) {
                entry.best_move = best_move;
            } else if (!same_key) {
                entry.best_move = kNoMove;
            }
        }
    }

private:
    std::vector<TTEntry> table_;
};

class SearchEngine {
public:
    static constexpr int kMaxPly = 64;

    SearchEngine() = default;

    bool load_nnue(const std::string& path) {
        use_nnue_ = false;
        nnue_v6_active_ = false;
        std::ifstream input(path, std::ios::binary);
        std::array<char, 8> magic{};
        input.read(magic.data(), static_cast<std::streamsize>(magic.size()));
        constexpr std::array<char, 8> v6_magic{'N', 'X', 'N', 'N', 'U', 'E', '0', '2'};
        const bool loaded = (input && magic == v6_magic) ? nnue_v6_.load(path) : nnue_.load(path);
        nnue_v6_active_ = loaded && magic == v6_magic;
        if (!loaded) {
            clear();
            return false;
        }
        clear();
        return true;
    }

    bool set_use_nnue(bool enabled) noexcept {
        if (enabled && !nnue_loaded()) {
            return false;
        }
        if (use_nnue_ != enabled) {
            use_nnue_ = enabled;
            clear();
        }
        return true;
    }

    /// NNUE share in hybrid evaluation: 100 = pure NNUE, 0 = pure HCE.
    bool set_nnue_weight(int weight) noexcept {
        if (weight < 0 || weight > 100) {
            return false;
        }
        if (nnue_weight_ != weight) {
            nnue_weight_ = weight;
            clear();
        }
        return true;
    }

    bool set_search_option(std::string_view name, bool enabled) noexcept {
        bool* option = nullptr;
        if (name == "UsePVS") option = &use_pvs_;
        else if (name == "UseNullMove") option = &use_null_move_;
        else if (name == "UseLMR") option = &use_lmr_;
        else if (name == "UseEvalCache") option = &use_eval_cache_;
        else if (name == "UseMVVLVA") option = &use_mvv_lva_;
        else if (name == "UseSingularExtensions") option = &use_singular_extensions_;
        else if (name == "UseSEE") option = &use_see_;
        else if (name == "UseLMP") option = &use_lmp_;
        else if (name == "UseFutility") option = &use_futility_;
        if (option == nullptr) return false;
        if (*option != enabled) {
            *option = enabled;
            clear();
        }
        return true;
    }

    bool set_tt_size(std::size_t entries) noexcept {
        if (entries < 1024 || entries > (1ULL << 20)) return false;
        tt_.resize(entries);
        clear();
        return true;
    }

    /// Static Exchange Evaluation of `m` from the side-to-move's perspective.
    static int see(const Position& pos, Move m) noexcept {
        return static_exchange_evaluation(pos, m);
    }

    void age_history() noexcept {
        for (auto& side : history_) {
            for (auto& from_arr : side) {
                for (int& value : from_arr) {
                    value /= 2;
                }
            }
        }
    }

    void clear() noexcept {
        tt_.clear();
        eval_tt_.fill(EvalEntry{});
        for (auto& ply_killers : killers_) {
            ply_killers = {kNoMove, kNoMove};
        }
        for (auto& side : history_) {
            for (auto& from_arr : side) {
                from_arr.fill(0);
            }
        }
        for (auto& side : counter_) {
            for (auto& from_arr : side) {
                from_arr.fill(kNoMove);
            }
        }
        move_stack_.fill(kNoMove);
        key_stack_.fill(0);
    }

    SearchStats search(Position& pos, const SearchLimits& limits) {
        stats_ = SearchStats{};
        limits_ = limits;
        stopped_ = false;
        move_stack_[0] = kNoMove;
        start_time_ = std::chrono::steady_clock::now();
        age_history();
        v6_nnue_refresh(pos);

        MoveList root_legal;
        generate_legal_moves(pos, root_legal);
        if (root_legal.empty()) {
            stats_.score = in_check(pos) ? -kMateScore : 0;
            return stats_;
        }

        stats_.best_move = root_legal[0];
        constexpr int kInf = kMateScore + 1;
        int prev_score = 0;

        for (int depth = 1; depth <= limits.max_depth; ++depth) {
            int score = 0;

            if (depth >= 3 && std::abs(prev_score) < kMateThreshold) {
                // Aspiration search: widen the window until the score is inside it.
                int delta = 25;
                int alpha = prev_score - delta;
                int beta = prev_score + delta;
                while (true) {
                    score = negamax(pos, depth, alpha, beta, 0);
                    if (stopped_) break;
                    if (score <= alpha) {
                        beta = (alpha + beta) / 2;
                        alpha = std::max(-kInf, score - delta);
                    } else if (score >= beta) {
                        beta = std::min(kInf, score + delta);
                    } else {
                        break;
                    }
                    delta += delta / 2 + 5;
                    if (delta > 400) {
                        // Pathological fail-high/fail-low chain: fall back to a full window.
                        score = negamax(pos, depth, -kInf, kInf, 0);
                        break;
                    }
                }
            } else {
                score = negamax(pos, depth, -kInf, kInf, 0);
            }

            if (stopped_) {
                break;
            }

            prev_score = score;
            stats_.depth = depth;
            stats_.score = score;
            if (pv_len_[0] > 0) {
                stats_.best_move = pv_table_[0][0];
                stats_.pv.assign(pv_table_[0].begin(), pv_table_[0].begin() + pv_len_[0]);
            }
        }

        const auto elapsed = std::chrono::duration_cast<std::chrono::milliseconds>(
            std::chrono::steady_clock::now() - start_time_).count();
        stats_.nps = (elapsed > 0) ? (stats_.nodes * 1000ULL / static_cast<std::uint64_t>(elapsed)) : stats_.nodes;
        stats_.stopped = stopped_;
        return stats_;
    }

private:
    TranspositionTable tt_{1 << 16};
    QuantizedNNUE nnue_{};
    IncrementalNNUE nnue_v6_{};
    bool nnue_v6_active_ = false;
    bool use_nnue_ = false;
    int nnue_weight_ = 100;

    bool nnue_loaded() const noexcept {
        return nnue_v6_active_ ? nnue_v6_.loaded() : nnue_.loaded();
    }

    int nnue_evaluate(const Position& pos) noexcept {
        return nnue_v6_active_ ? nnue_v6_.evaluate(pos) : nnue_.evaluate(pos);
    }

    void v6_nnue_refresh(const Position& pos) noexcept {
        if (use_nnue_ && nnue_v6_active_) nnue_v6_.refresh(pos);
    }

    void v6_nnue_apply_move(const Position& pos, Move move, const UndoInfo& undo) noexcept {
        if (use_nnue_ && nnue_v6_active_) nnue_v6_.apply_move(pos, move, undo);
    }

    void v6_nnue_undo_move(const Position& pos, Move move, const UndoInfo& undo) noexcept {
        if (use_nnue_ && nnue_v6_active_) nnue_v6_.undo_move(pos, move, undo);
    }

    void v6_nnue_apply_null(const Position& pos) noexcept {
        if (use_nnue_ && nnue_v6_active_) nnue_v6_.apply_null(pos);
    }
    struct EvalEntry {
        std::uint64_t key = 0;
        int score = 0;
    };
    std::array<EvalEntry, 1 << 15> eval_tt_{};
    std::array<std::array<Move, 2>, kMaxPly> killers_{};
    std::array<std::array<std::array<int, 64>, 64>, 2> history_{};
    std::array<std::array<std::array<Move, 64>, 64>, 2> counter_{};
    std::array<Move, kMaxPly + 2> move_stack_{};
    std::array<std::uint64_t, kMaxPly + 2> key_stack_{};
    std::array<std::array<Move, kMaxPly + 1>, kMaxPly + 1> pv_table_{};
    std::array<int, kMaxPly + 1> pv_len_{};

    SearchStats stats_{};
    SearchLimits limits_{};
    bool stopped_ = false;
    bool use_pvs_ = true;
    bool use_null_move_ = true;
    bool use_lmr_ = true;
    bool use_eval_cache_ = true;
    bool use_mvv_lva_ = true;
    bool use_singular_extensions_ = false;
    bool use_see_ = true;
    bool use_lmp_ = true;
    bool use_futility_ = true;
    std::chrono::steady_clock::time_point start_time_{};

    /// Late-move-reduction table indexed by [depth][move_index]. Precomputing
    /// avoids two std::log calls for every reduced quiet move.
    static const std::array<std::array<std::uint8_t, 256>, 65>& lmr_table() noexcept {
        static const auto table = [] {
            std::array<std::array<std::uint8_t, 256>, 65> t{};
            for (int depth = 0; depth < 65; ++depth) {
                for (int index = 0; index < 256; ++index) {
                    if (depth < 3 || index < 3) continue;
                    const double r = 0.75 + std::log(static_cast<double>(depth)) *
                        std::log(static_cast<double>(index)) / 2.25;
                    const int reduction = static_cast<int>(r);
                    t[depth][index] = static_cast<std::uint8_t>(
                        std::clamp(reduction, 0, 64));
                }
            }
            return t;
        }();
        return table;
    }

    bool check_limits() noexcept {
        if (stopped_) return true;
        if (limits_.max_nodes > 0 && stats_.nodes >= limits_.max_nodes) {
            stopped_ = true;
            return true;
        }
        if (limits_.movetime_ms > 0 && (stats_.nodes & 1023) == 0) {
            const auto elapsed = std::chrono::duration_cast<std::chrono::milliseconds>(
                std::chrono::steady_clock::now() - start_time_).count();
            if (elapsed >= limits_.movetime_ms) {
                stopped_ = true;
                return true;
            }
        }
        return false;
    }

    int static_evaluate(const Position& pos) noexcept {
        if (!use_nnue_) {
            return evaluate(pos);
        }
        const int nnue_score = nnue_evaluate(pos);
        if (nnue_weight_ >= 100) {
            return nnue_score;
        }
        const int hce_score = evaluate(pos);
        if (nnue_weight_ <= 0) {
            return hce_score;
        }
        return (hce_score * (100 - nnue_weight_) + nnue_score * nnue_weight_) / 100;
    }

    int fast_evaluate(const Position& pos) noexcept {
        if (!use_eval_cache_) {
            return static_evaluate(pos);
        }
        EvalEntry& entry = eval_tt_[pos.zobrist_key & (eval_tt_.size() - 1)];
        if (entry.key == pos.zobrist_key) {
            return entry.score;
        }
        const int score = static_evaluate(pos);
        entry = {pos.zobrist_key, score};
        return score;
    }

    static bool is_capture(const Position& pos, Move m) noexcept {
        return (pos.all_pieces & bit(to_square(m))) != 0 ||
               (is_special(m) && to_square(m) == pos.en_passant && pos.en_passant != Square::None);
    }

    static int score_to_tt(int score, int ply) noexcept {
        if (score >= kMateThreshold) return score + ply;
        if (score <= -kMateThreshold) return score - ply;
        return score;
    }

    static int score_from_tt(int score, int ply) noexcept {
        if (score >= kMateThreshold) return score - ply;
        if (score <= -kMateThreshold) return score + ply;
        return score;
    }

    bool is_repetition(const Position& pos, int ply) const noexcept {
        const int earliest = std::max(0, ply - pos.halfmove_clock);
        for (int i = ply - 2; i >= earliest; i -= 2) {
            if (key_stack_[i] == key_stack_[ply]) return true;
        }
        return false;
    }

    static Piece piece_on(const Position& pos, Square sq) noexcept {
        return pos.piece_at(sq);
    }

    static PieceType captured_type(const Position& pos, Move m) noexcept {
        const Square to = to_square(m);
        if (is_special(m) && !is_promotion(m) && to == pos.en_passant) {
            return PieceType::Pawn;
        }
        return piece_on(pos, to).type;
    }

    static Bitboard pawn_attackers_to(Square target, Bitboard pawns, Color side) noexcept {
        const int f = file_of(target);
        const int r = rank_of(target);
        const int pawn_rank = (side == Color::White) ? (r - 1) : (r + 1);
        if (pawn_rank < 0 || pawn_rank >= 8) return 0;
        Bitboard result = 0;
        if (f > 0) result |= bit(make_square(f - 1, pawn_rank));
        if (f < 7) result |= bit(make_square(f + 1, pawn_rank));
        return result & pawns;
    }

    /// Return the least valuable piece type of `side` that attacks `target`,
    /// given `occupied`, and write its square to `from_out`.
    static PieceType least_valuable_attacker(
        const Position& pos, Square target, Bitboard occupied, Color side, Square& from_out) noexcept {
        Bitboard attackers = pawn_attackers_to(
            target, pos.piece_bitboard(side, PieceType::Pawn) & occupied, side);
        if (attackers != 0) {
            from_out = static_cast<Square>(std::countr_zero(attackers));
            return PieceType::Pawn;
        }
        attackers = knight_attack(target) & pos.piece_bitboard(side, PieceType::Knight) & occupied;
        if (attackers != 0) {
            from_out = static_cast<Square>(std::countr_zero(attackers));
            return PieceType::Knight;
        }
        attackers = bishop_attack(target, occupied) &
                    pos.piece_bitboard(side, PieceType::Bishop) & occupied;
        if (attackers != 0) {
            from_out = static_cast<Square>(std::countr_zero(attackers));
            return PieceType::Bishop;
        }
        attackers = rook_attack(target, occupied) &
                    pos.piece_bitboard(side, PieceType::Rook) & occupied;
        if (attackers != 0) {
            from_out = static_cast<Square>(std::countr_zero(attackers));
            return PieceType::Rook;
        }
        attackers = queen_attack(target, occupied) &
                    pos.piece_bitboard(side, PieceType::Queen) & occupied;
        if (attackers != 0) {
            from_out = static_cast<Square>(std::countr_zero(attackers));
            return PieceType::Queen;
        }
        attackers = king_attack(target) & pos.piece_bitboard(side, PieceType::King) & occupied;
        if (attackers != 0) {
            from_out = static_cast<Square>(std::countr_zero(attackers));
            return PieceType::King;
        }
        return PieceType::None;
    }

    /// Static Exchange Evaluation of `m`, in centipawns from the moving side's view.
    static int static_exchange_evaluation(const Position& pos, Move m) noexcept {
        const Square from = from_square(m);
        const Square to = to_square(m);
        const Color us = pos.side_to_move;
        const bool promotion = is_promotion(m);
        const bool en_passant = is_special(m) && !promotion &&
                                to == pos.en_passant && pos.en_passant != Square::None;

        const Piece captured = piece_on(pos, to);
        int captured_value = captured.exists() ? piece_value(captured.type) : 0;
        if (en_passant) captured_value = piece_value(PieceType::Pawn);

        const Piece moving = piece_on(pos, from);
        const PieceType on_target = promotion ? promotion_piece(m) : moving.type;

        int gain[33] = {};
        gain[0] = captured_value;
        if (promotion) {
            gain[0] += piece_value(promotion_piece(m)) - piece_value(PieceType::Pawn);
        }

        Bitboard occupied = pos.all_pieces & ~bit(from);
        if (en_passant) {
            const Square captured_sq = (us == Color::White)
                ? make_square(file_of(to), rank_of(to) - 1)
                : make_square(file_of(to), rank_of(to) + 1);
            occupied &= ~bit(captured_sq);
        }

        int depth = 0;
        Color side = other(us);
        int target_value = piece_value(on_target);
        while (depth < 32) {
            Square attacker_sq = Square::None;
            const PieceType attacker =
                least_valuable_attacker(pos, to, occupied, side, attacker_sq);
            if (attacker == PieceType::None) break;
            ++depth;
            gain[depth] = target_value - gain[depth - 1];
            target_value = piece_value(attacker);
            occupied &= ~bit(attacker_sq);
            side = other(side);
        }

        while (depth > 0) {
            gain[depth - 1] = -std::max(-gain[depth - 1], gain[depth]);
            --depth;
        }
        return gain[0];
    }

    static constexpr int kNoSee = 1000000000;

    int score_move(
        const Position& pos,
        Move m,
        Move tt_move,
        int ply,
        int* see_out = nullptr
    ) const noexcept {
        if (see_out != nullptr) *see_out = kNoSee;
        if (m == tt_move) return 1000000;
        if (is_promotion(m)) return 900000 + piece_value(promotion_piece(m));
        if (is_capture(pos, m)) {
            const PieceType captured = captured_type(pos, m);
            const PieceType attacker = piece_on(pos, from_square(m)).type;
            const int simple = 10 * piece_value(captured) - piece_value(attacker);
            if (use_see_) {
                const int see = static_exchange_evaluation(pos, m);
                if (see_out != nullptr) *see_out = see;
                if (see >= 0) return 800000 + std::min(see, 1000);
                return -200000 + std::max(see, -1000);
            }
            if (!use_mvv_lva_ && !use_see_) return 800000 + piece_value(PieceType::Queen);
            return 800000 + simple;
        }
        if (ply < kMaxPly) {
            if (m == killers_[ply][0]) return 700000;
            if (m == killers_[ply][1]) return 690000;
        }
        if (ply > 0) {
            const Move previous = move_stack_[ply - 1];
            if (previous != kNoMove) {
                const Move counter = counter_[static_cast<int>(pos.side_to_move)]
                                             [square_index(from_square(previous))]
                                             [square_index(to_square(previous))];
                if (m == counter) return 680000;
            }
        }
        return history_[static_cast<int>(pos.side_to_move)]
                       [square_index(from_square(m))]
                       [square_index(to_square(m))];
    }

    template <bool TrackSee = false>
    void order_moves(
        const Position& pos,
        MoveList& list,
        Move tt_move,
        int ply,
        std::array<int, 256>* see_out = nullptr
    ) const noexcept {
        std::array<int, 256> scores;
        for (int i = 0; i < list.size(); ++i) {
            if constexpr (TrackSee) {
                int see = kNoSee;
                scores[i] = score_move(pos, list[i], tt_move, ply, &see);
                (*see_out)[i] = see;
            } else {
                scores[i] = score_move(pos, list[i], tt_move, ply);
            }
        }
        for (int i = 1; i < list.size(); ++i) {
            const Move m = list[i];
            const int s = scores[i];
            int see = 0;
            if constexpr (TrackSee) see = (*see_out)[i];
            int j = i - 1;
            while (j >= 0 && scores[j] < s) {
                list.moves[j + 1] = list.moves[j];
                scores[j + 1] = scores[j];
                if constexpr (TrackSee) (*see_out)[j + 1] = (*see_out)[j];
                --j;
            }
            list.moves[j + 1] = m;
            scores[j + 1] = s;
            if constexpr (TrackSee) (*see_out)[j + 1] = see;
        }
    }

    int quiescence(Position& pos, int alpha, int beta, int ply, Bitboard checkers) noexcept {
        ++stats_.nodes;
        if (check_limits()) return 0;

        if (ply >= kMaxPly) return fast_evaluate(pos);

        const bool checked = checkers != 0;
        int stand_pat = 0;
        if (!checked) {
            stand_pat = fast_evaluate(pos);
            if (stand_pat >= beta) return beta;
            if (stand_pat > alpha) alpha = stand_pat;
        }
        const detail::LegalContext ctx = detail::make_legal_context(pos, checkers);
        MoveList legal;
        if (checked) {
            generate_legal_moves(pos, legal, ctx);
        } else {
            generate_legal_tactical_moves(pos, legal, ctx);
        }
        if (legal.empty() && checked) {
            return -kMateScore + ply;
        }
        if (legal.empty()) return alpha;
        std::array<int, 256> see_scores;
        order_moves<true>(pos, legal, kNoMove, ply, &see_scores);

        UndoInfo undo;
        for (int move_index = 0; move_index < legal.size(); ++move_index) {
            const Move m = legal[move_index];
            if (!checked && !is_promotion(m)) {
                const PieceType captured = captured_type(pos, m);
                const int captured_value = piece_value(captured);
                if (stand_pat + captured_value + 200 <= alpha) continue;
                if (use_see_) {
                    const int see = see_scores[move_index];
                    if (see < 0 && stand_pat + see + 150 <= alpha) continue;
                }
            }
            make_move(pos, m, undo);
            v6_nnue_apply_move(pos, m, undo);
            const int score = -quiescence(
                pos, -beta, -alpha, ply + 1, detail::compute_checkers(pos));
            unmake_move(pos, m, undo);
            v6_nnue_undo_move(pos, m, undo);
            if (stopped_) return 0;
            if (score >= beta) return beta;
            if (score > alpha) alpha = score;
        }
        return alpha;
    }

    int quiescence(Position& pos, int alpha, int beta, int ply) noexcept {
        return quiescence(pos, alpha, beta, ply, detail::compute_checkers(pos));
    }

    int negamax(
        Position& pos,
        int depth,
        int alpha,
        int beta,
        int ply,
        Move excluded_move = kNoMove,
        bool previous_was_null = false
    ) {
        if (ply < kMaxPly) {
            pv_len_[ply] = 0;
        }
        if (check_limits()) return 0;

        if (ply < kMaxPly) {
            key_stack_[ply] = pos.zobrist_key;
        }
        if (ply > 0 && is_repetition(pos, ply)) {
            return 0;
        }

        const Bitboard checkers = detail::compute_checkers(pos);
        const bool checked = checkers != 0;
        if (checked && depth >= 1 && ply < kMaxPly - 2) {
            ++depth;  // check extension
        }

        if (depth <= 0 || ply >= kMaxPly) {
            return quiescence(pos, alpha, beta, ply, checkers);
        }

        ++stats_.nodes;

        if (!checked && is_fifty_move_draw(pos)) {
            return 0;
        }

        const int orig_alpha = alpha;
        Move tt_move = kNoMove;
        int tt_score = 0;
        int tt_depth = -1;
        TTFlag tt_flag = TTFlag::None;
        if (const TTEntry* entry = tt_.probe(pos.zobrist_key)) {
            tt_move = entry->best_move;
            tt_depth = entry->depth;
            tt_flag = entry->flag;
            tt_score = score_from_tt(entry->score, ply);
            if (excluded_move == kNoMove && entry->depth >= depth && ply > 0) {
                if (entry->flag == TTFlag::Exact) return tt_score;
                if (entry->flag == TTFlag::Lower && tt_score >= beta) return tt_score;
                if (entry->flag == TTFlag::Upper && tt_score <= alpha) return tt_score;
            }
        }

        // Internal iterative deepening: obtain a useful TT move when none is available.
        if (excluded_move == kNoMove && tt_move == kNoMove && depth >= 5 &&
            ply > 0 && beta - alpha > 1 && !checked) {
            negamax(pos, depth - 2, alpha, beta, ply, kNoMove, previous_was_null);
            if (stopped_) return 0;
            if (const TTEntry* iid_entry = tt_.probe(pos.zobrist_key)) {
                tt_move = iid_entry->best_move;
            }
        }

        int static_eval = 0;
        bool has_static_eval = false;
        const auto get_static_eval = [&]() noexcept {
            if (!has_static_eval) {
                static_eval = fast_evaluate(pos);
                has_static_eval = true;
            }
            return static_eval;
        };

        // Reverse futility pruning: a static score far above beta is very likely a cutoff.
        if (use_futility_ && !checked && excluded_move == kNoMove &&
            depth <= 3 && std::abs(beta) < kMateThreshold) {
            const Color us = pos.side_to_move;
            const Bitboard non_pawns =
                pos.piece_bitboard(us, PieceType::Knight) |
                pos.piece_bitboard(us, PieceType::Bishop) |
                pos.piece_bitboard(us, PieceType::Rook) |
                pos.piece_bitboard(us, PieceType::Queen);
            if (non_pawns != 0) {
                const int eval = get_static_eval();
                if (eval - 120 * depth >= beta) return eval;
            }
        }

        // Razoring: at shallow non-PV nodes a very low static score is unlikely to recover.
        if (use_futility_ && !checked && excluded_move == kNoMove &&
            depth <= 2 && beta - alpha == 1 && std::abs(beta) < kMateThreshold) {
            const int eval = get_static_eval();
            if (eval + 200 * depth < alpha) {
                return quiescence(pos, alpha, beta, ply, checkers);
            }
        }

        const detail::LegalContext legal_ctx = detail::make_legal_context(pos, checkers);
        MoveList legal;
        generate_legal_moves(pos, legal, legal_ctx);
        if (legal.empty()) {
            return checked ? (-kMateScore + ply) : 0;
        }
        if (is_fifty_move_draw(pos)) {
            return 0;
        }

        if (excluded_move != kNoMove) {
            MoveList alternatives;
            for (Move move : legal) {
                if (move != excluded_move) alternatives.push_back(move);
            }
            if (alternatives.empty()) return -kMateScore + ply;
            legal = alternatives;
        }

        bool extend_tt_move = false;
        if (
            use_singular_extensions_ &&
            excluded_move == kNoMove &&
            ply > 0 &&
            depth >= 6 &&
            !checked &&
            tt_move != kNoMove &&
            tt_depth >= depth - 2 &&
            (tt_flag == TTFlag::Exact || tt_flag == TTFlag::Lower) &&
            std::abs(tt_score) < kMateThreshold
        ) {
            bool tt_move_is_legal = false;
            for (Move move : legal) {
                if (move == tt_move) {
                    tt_move_is_legal = true;
                    break;
                }
            }
            if (tt_move_is_legal) {
                const int singular_beta = tt_score - 2 * depth;
                const int alternative_score = negamax(
                    pos,
                    depth / 2,
                    singular_beta - 1,
                    singular_beta,
                    ply,
                    tt_move,
                    previous_was_null
                );
                if (stopped_) return 0;
                extend_tt_move = alternative_score < singular_beta;
                if (extend_tt_move) ++stats_.singular_extensions;
            }
        }

        if (
            excluded_move == kNoMove &&
            use_null_move_ &&
            !checked &&
            !previous_was_null &&
            depth >= 3 &&
            ply > 0 &&
            beta < kMateThreshold
        ) {
            const Color us = pos.side_to_move;
            const Bitboard non_pawns =
                pos.piece_bitboard(us, PieceType::Knight) |
                pos.piece_bitboard(us, PieceType::Bishop) |
                pos.piece_bitboard(us, PieceType::Rook) |
                pos.piece_bitboard(us, PieceType::Queen);
            const Bitboard heavy = pos.piece_bitboard(us, PieceType::Rook) |
                                   pos.piece_bitboard(us, PieceType::Queen);
            if ((heavy != 0 || std::popcount(non_pawns) >= 2) &&
                get_static_eval() >= beta) {
                UndoInfo null_undo;
                make_null_move(pos, null_undo);
                v6_nnue_apply_null(pos);
                const int reduction = std::max(2, std::min(3 + depth / 6, depth - 1));
                const int null_score = -negamax(
                    pos, depth - 1 - reduction, -beta, -beta + 1, ply + 1,
                    kNoMove, true);
                unmake_null_move(pos, null_undo);
                v6_nnue_apply_null(pos);
                if (stopped_) return 0;
                if (null_score >= beta) return null_score;
            }
        }

        order_moves(pos, legal, tt_move, ply);

        int futility_eval = 0;
        const bool use_quiet_futility =
            use_futility_ && !checked && excluded_move == kNoMove && depth <= 2 &&
            beta - alpha == 1;
        if (use_quiet_futility) futility_eval = get_static_eval();

        Move best_move = legal[0];
        int best_score = -kMateScore - 1;
        UndoInfo undo;

        int move_index = 0;
        const int lmp_limit = (depth == 1) ? 10 : ((depth == 2) ? 16 : 24);
        for (Move m : legal) {
            const bool quiet = !is_capture(pos, m) && !is_promotion(m);
            if (use_lmp_ && quiet && !checked && excluded_move == kNoMove &&
                depth <= 3 && beta - alpha == 1 && move_index >= lmp_limit &&
                best_score > -kMateThreshold) {
                ++move_index;
                continue;
            }
            if (use_quiet_futility && quiet && move_index >= 1 &&
                best_score > -kMateThreshold && std::abs(alpha) < kMateThreshold &&
                futility_eval + 120 * depth <= alpha) {
                ++move_index;
                continue;
            }
            const int child_depth = depth - 1 + (extend_tt_move && m == tt_move ? 1 : 0);

            make_move(pos, m, undo);
            v6_nnue_apply_move(pos, m, undo);
            move_stack_[ply] = m;
            int score;
            if (move_index == 0) {
                score = -negamax(pos, child_depth, -beta, -alpha, ply + 1);
            } else {
                int reduction = 0;
                if (use_lmr_ && quiet && depth >= 3 && move_index >= 3 &&
                    !checked && !in_check(pos)) {
                    const int d = std::min(depth, 64);
                    const int idx = std::min(move_index, 255);
                    reduction = lmr_table()[d][idx];
                    const int max_reduction = std::max(0, child_depth - 2);
                    reduction = std::min(reduction, max_reduction);
                }
                if (use_pvs_ || reduction > 0) {
                    score = -negamax(pos, child_depth - reduction, -alpha - 1, -alpha, ply + 1);
                    if (score > alpha) {
                        score = -negamax(pos, child_depth, -beta, -alpha, ply + 1);
                    }
                } else {
                    score = -negamax(pos, child_depth, -beta, -alpha, ply + 1);
                }
            }
            unmake_move(pos, m, undo);
            v6_nnue_undo_move(pos, m, undo);
            ++move_index;

            if (stopped_) return 0;

            if (quiet && score <= alpha) {
                int& history = history_[static_cast<int>(pos.side_to_move)]
                                       [square_index(from_square(m))]
                                       [square_index(to_square(m))];
                history = std::clamp(history - depth * depth, -16384, 16384);
            }

            if (score > best_score) {
                best_score = score;
                best_move = m;
                if (score > alpha) {
                    alpha = score;
                    if (ply < kMaxPly) {
                        pv_table_[ply][0] = m;
                        const int child_len = (ply + 1 <= kMaxPly) ? pv_len_[ply + 1] : 0;
                        for (int i = 0; i < child_len; ++i) {
                            pv_table_[ply][i + 1] = pv_table_[ply + 1][i];
                        }
                        pv_len_[ply] = child_len + 1;
                    }
                }
            }

            if (alpha >= beta) {
                if (quiet && ply < kMaxPly) {
                    if (killers_[ply][0] != m) {
                        killers_[ply][1] = killers_[ply][0];
                        killers_[ply][0] = m;
                    }
                    int& history = history_[static_cast<int>(pos.side_to_move)]
                                           [square_index(from_square(m))]
                                           [square_index(to_square(m))];
                    history = std::clamp(history + depth * depth, -16384, 16384);
                    if (ply > 0) {
                        const Move previous = move_stack_[ply - 1];
                        if (previous != kNoMove) {
                            counter_[static_cast<int>(pos.side_to_move)]
                                    [square_index(from_square(previous))]
                                    [square_index(to_square(previous))] = m;
                        }
                    }
                }
                break;
            }
        }

        TTFlag flag = TTFlag::Exact;
        if (best_score <= orig_alpha) flag = TTFlag::Upper;
        else if (best_score >= beta) flag = TTFlag::Lower;
        if (excluded_move == kNoMove) {
            tt_.store(pos.zobrist_key, depth, score_to_tt(best_score, ply), flag, best_move);
        }

        return best_score;
    }
};

}  // namespace nexus
