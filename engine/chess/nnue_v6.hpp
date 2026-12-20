#pragma once

#include "chess/move.hpp"
#include "chess/position.hpp"

#include <algorithm>
#include <array>
#include <cstdint>
#include <fstream>
#include <string>
#include <utility>
#include <vector>

namespace nexus {

/// V6 NNUE: two perspective accumulators, (768 -> 256) x 2 -> 1.
/// File magic NXNNUE02. Search integration and default enablement wait
/// until a trained net wins SPRT. The V5 768x32 loader stays in nnue.hpp.
class IncrementalNNUE {
public:
    static constexpr int kFeatures = 768;
    static constexpr int kHidden = 256;
    static constexpr int kScale = 64;
    static constexpr int kClip = 127;

    bool load(const std::string& path) {
        loaded_ = false;
        std::ifstream input(path, std::ios::binary);
        if (!input) return false;

        std::array<char, 8> magic{};
        input.read(magic.data(), static_cast<std::streamsize>(magic.size()));
        constexpr std::array<char, 8> expected{'N', 'X', 'N', 'N', 'U', 'E', '0', '2'};
        if (!input || magic != expected) return false;

        int features = 0, hidden = 0, scale = 0, version = 0;
        input.read(reinterpret_cast<char*>(&features), sizeof(features));
        input.read(reinterpret_cast<char*>(&hidden), sizeof(hidden));
        input.read(reinterpret_cast<char*>(&scale), sizeof(scale));
        input.read(reinterpret_cast<char*>(&version), sizeof(version));
        if (!input || features != kFeatures || hidden != kHidden ||
            scale != kScale || version != 2) {
            return false;
        }

        ft_weight_.assign(static_cast<std::size_t>(kFeatures * kHidden), 0);
        ft_bias_.assign(kHidden, 0);
        out_weight_.assign(static_cast<std::size_t>(kHidden * 2), 0);
        out_bias_ = 0;
        input.read(reinterpret_cast<char*>(ft_weight_.data()),
                   static_cast<std::streamsize>(ft_weight_.size() * sizeof(std::int16_t)));
        input.read(reinterpret_cast<char*>(ft_bias_.data()),
                   static_cast<std::streamsize>(ft_bias_.size() * sizeof(std::int16_t)));
        input.read(reinterpret_cast<char*>(out_weight_.data()),
                   static_cast<std::streamsize>(out_weight_.size() * sizeof(std::int16_t)));
        input.read(reinterpret_cast<char*>(&out_bias_), sizeof(out_bias_));
        if (!input || input.peek() != std::char_traits<char>::eof()) return false;

        loaded_ = true;
        dirty_ = true;
        accumulator_key_ = 0;
        return true;
    }

    bool loaded() const noexcept { return loaded_; }

    void refresh(const Position& pos) noexcept {
        for (int perspective = 0; perspective < 2; ++perspective) {
            for (int i = 0; i < kHidden; ++i) {
                accumulator_[perspective][i] = ft_bias_[static_cast<std::size_t>(i)];
            }
        }
        for (int sq = 0; sq < 64; ++sq) {
            const Piece piece = pos.piece_at(static_cast<Square>(sq));
            if (piece.type == PieceType::None) continue;
            add_piece(piece, static_cast<Square>(sq));
        }
        dirty_ = false;
        accumulator_key_ = pos.zobrist_key;
    }

    void add_piece(Piece piece, Square sq) noexcept {
        update_feature(piece, sq, 1);
    }

    void remove_piece(Piece piece, Square sq) noexcept {
        update_feature(piece, sq, -1);
    }

    /// Apply piece deltas after `make_move`. `pos` is the position after the move.
    void apply_move(const Position& pos, Move move, const UndoInfo& undo) noexcept {
        if (!loaded_) return;
        if (dirty_ || accumulator_key_ != undo.zobrist_key) {
            refresh(pos);
            return;
        }

        const Square from = from_square(move);
        const Square to = to_square(move);
        const Piece dest_piece = pos.piece_at(to);
        const Color us = dest_piece.color;
        const PieceType source_type = undo.was_promotion ? PieceType::Pawn : dest_piece.type;

        remove_piece(Piece{source_type, us}, from);
        if (undo.captured_piece.exists()) {
            const Square captured_sq = undo.was_en_passant ? ep_capture_square(us, to) : to;
            remove_piece(undo.captured_piece, captured_sq);
        }
        add_piece(dest_piece, to);
        if (undo.was_castling) move_castling_rook(to, false);
        accumulator_key_ = pos.zobrist_key;
    }

    /// Reverse piece deltas after `unmake_move`. `pos` is the restored position.
    void undo_move(const Position& pos, Move move, const UndoInfo& undo) noexcept {
        if (!loaded_) return;
        if (dirty_) {
            refresh(pos);
            return;
        }

        const Square from = from_square(move);
        const Square to = to_square(move);
        const Piece source_piece = pos.piece_at(from);
        const Color us = source_piece.color;
        const PieceType dest_type = undo.was_promotion ? undo.promotion_piece : source_piece.type;

        remove_piece(Piece{dest_type, us}, to);
        add_piece(source_piece, from);
        if (undo.captured_piece.exists()) {
            const Square captured_sq = undo.was_en_passant ? ep_capture_square(us, to) : to;
            add_piece(undo.captured_piece, captured_sq);
        }
        if (undo.was_castling) move_castling_rook(to, true);
        accumulator_key_ = pos.zobrist_key;
    }

    /// Null moves change side to move only. Piece accumulators stay valid.
    void apply_null(const Position& pos) noexcept {
        if (!loaded_) return;
        if (dirty_) {
            refresh(pos);
            return;
        }
        accumulator_key_ = pos.zobrist_key;
    }

    int evaluate(const Position& pos) noexcept {
        if (!loaded_) return 0;
        if (dirty_ || accumulator_key_ != pos.zobrist_key) refresh(pos);

        const int us = static_cast<int>(pos.side_to_move);
        const int them = us ^ 1;
        std::int64_t output = static_cast<std::int64_t>(out_bias_) * kScale;
        for (int i = 0; i < kHidden; ++i) {
            output += static_cast<std::int64_t>(out_weight_[static_cast<std::size_t>(i)]) *
                      clipped(accumulator_[us][i]);
            output += static_cast<std::int64_t>(out_weight_[static_cast<std::size_t>(kHidden + i)]) *
                      clipped(accumulator_[them][i]);
        }
        return static_cast<int>(output / (kScale * kScale));
    }

    const std::array<std::int32_t, kHidden>& accumulator(Color perspective) const noexcept {
        return accumulator_[static_cast<int>(perspective)];
    }

private:
    static int feature_index(Color perspective, Piece piece, Square sq) noexcept {
        int plane = static_cast<int>(piece.type);
        if (piece.color != perspective) plane += 6;
        int square = static_cast<int>(sq);
        if (perspective == Color::Black) square ^= 56;
        return plane * 64 + square;
    }

    static std::int32_t clipped(std::int32_t value) noexcept {
        return std::clamp(value, 0, kClip);
    }

    void update_feature(Piece piece, Square sq, int sign) noexcept {
        for (int perspective = 0; perspective < 2; ++perspective) {
            const int feature = feature_index(static_cast<Color>(perspective), piece, sq);
            const std::int16_t* column =
                ft_weight_.data() + static_cast<std::size_t>(feature * kHidden);
            for (int i = 0; i < kHidden; ++i) {
                accumulator_[perspective][i] += sign * column[i];
            }
        }
    }

    static Square ep_capture_square(Color us, Square to) noexcept {
        return us == Color::White
            ? make_square(file_of(to), rank_of(to) - 1)
            : make_square(file_of(to), rank_of(to) + 1);
    }

    void move_castling_rook(Square king_to, bool reverse) noexcept {
        Color color = Color::White;
        Square rook_from = Square::H1;
        Square rook_to = Square::F1;
        if (king_to == Square::G1) {
            color = Color::White;
            rook_from = Square::H1;
            rook_to = Square::F1;
        } else if (king_to == Square::C1) {
            color = Color::White;
            rook_from = Square::A1;
            rook_to = Square::D1;
        } else if (king_to == Square::G8) {
            color = Color::Black;
            rook_from = Square::H8;
            rook_to = Square::F8;
        } else if (king_to == Square::C8) {
            color = Color::Black;
            rook_from = Square::A8;
            rook_to = Square::D8;
        } else {
            return;
        }
        if (reverse) std::swap(rook_from, rook_to);
        remove_piece(Piece{PieceType::Rook, color}, rook_from);
        add_piece(Piece{PieceType::Rook, color}, rook_to);
    }

    bool loaded_ = false;
    bool dirty_ = true;
    std::uint64_t accumulator_key_ = 0;
    std::vector<std::int16_t> ft_weight_;
    std::vector<std::int16_t> ft_bias_;
    std::vector<std::int16_t> out_weight_;
    std::int16_t out_bias_ = 0;
    std::array<std::array<std::int32_t, kHidden>, 2> accumulator_{};
};

}  // namespace nexus
