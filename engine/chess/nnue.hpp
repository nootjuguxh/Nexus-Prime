#pragma once

#include "chess/position.hpp"

#include <array>
#include <algorithm>
#include <cstdint>
#include <fstream>
#include <limits>
#include <string>
#include <utility>
#include <vector>

namespace nexus {

class QuantizedNNUE {
public:
    bool load(const std::string& path) {
        loaded_ = false;
        std::ifstream input(path, std::ios::binary);
        if (!input) return false;

        std::array<char, 8> magic{};
        input.read(magic.data(), static_cast<std::streamsize>(magic.size()));
        constexpr std::array<char, 8> expected_magic = {'N', 'X', 'N', 'N', 'U', 'E', '0', '1'};
        if (!input || magic != expected_magic) return false;

        int features = 0, hidden = 0, scale = 0, version = 0;
        input.read(reinterpret_cast<char*>(&features), sizeof(features));
        input.read(reinterpret_cast<char*>(&hidden), sizeof(hidden));
        input.read(reinterpret_cast<char*>(&scale), sizeof(scale));
        input.read(reinterpret_cast<char*>(&version), sizeof(version));
        if (!input || features != 768 || hidden != 32 || scale != 128 || version != 1) return false;

        std::vector<std::int16_t> hidden_weight(768 * 32);
        std::vector<std::int16_t> hidden_bias(32);
        std::vector<std::int16_t> output_weight(32);
        std::vector<std::int16_t> output_bias(1);
        input.read(reinterpret_cast<char*>(hidden_weight.data()),
                   static_cast<std::streamsize>(hidden_weight.size() * sizeof(std::int16_t)));
        input.read(reinterpret_cast<char*>(hidden_bias.data()),
                   static_cast<std::streamsize>(hidden_bias.size() * sizeof(std::int16_t)));
        input.read(reinterpret_cast<char*>(output_weight.data()),
                   static_cast<std::streamsize>(output_weight.size() * sizeof(std::int16_t)));
        input.read(reinterpret_cast<char*>(output_bias.data()), sizeof(std::int16_t));
        if (!input || input.peek() != std::char_traits<char>::eof()) return false;

        hidden_weight_ = std::move(hidden_weight);
        hidden_bias_ = std::move(hidden_bias);
        output_weight_ = std::move(output_weight);
        output_bias_ = std::move(output_bias);
        loaded_ = true;
        return loaded_;
    }

    bool loaded() const noexcept { return loaded_; }

    int evaluate(const Position& pos) const noexcept {
        if (!loaded_) return 0;

        std::array<std::int32_t, 32> hidden{};
        for (int i = 0; i < 32; ++i) {
            hidden[i] = hidden_bias_[i];
        }

        for (int piece_plane = 0; piece_plane < 12; ++piece_plane) {
            PieceType type;
            Color color;
            if (piece_plane < 6) {
                type = static_cast<PieceType>(piece_plane);
                color = pos.side_to_move;
            } else {
                type = static_cast<PieceType>(piece_plane - 6);
                color = other(pos.side_to_move);
            }
            Bitboard pieces = pos.piece_bitboard(color, type);
            while (pieces) {
                int square = std::countr_zero(pieces);
                pieces &= pieces - 1;
                if (pos.side_to_move == Color::Black) square = square ^ 56;
                const int feature = piece_plane * 64 + square;
                for (int i = 0; i < 32; ++i) {
                    hidden[i] += hidden_weight_[i * 768 + feature];
                }
            }
        }

        std::int64_t output = static_cast<std::int64_t>(output_bias_[0]) * 128;
        for (int i = 0; i < 32; ++i) {
            const std::int32_t activation = hidden[i] > 0 ? hidden[i] : 0;
            output += static_cast<std::int64_t>(output_weight_[i]) * activation;
        }
        const std::int64_t score = output / (128 * 128);
        return static_cast<int>(std::clamp(
            score, static_cast<std::int64_t>(std::numeric_limits<int>::min()),
            static_cast<std::int64_t>(std::numeric_limits<int>::max())));
    }

private:
    bool loaded_ = false;
    std::vector<std::int16_t> hidden_weight_;
    std::vector<std::int16_t> hidden_bias_;
    std::vector<std::int16_t> output_weight_;
    std::vector<std::int16_t> output_bias_;
};

}  // namespace nexus
