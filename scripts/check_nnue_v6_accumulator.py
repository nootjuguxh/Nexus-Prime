"""Check V6 feature encoding and document the incremental accumulator contract.

Does not load a trained net. Safe to run while a match is in progress.
"""

from __future__ import annotations

import chess

FEATURES = 768


def feature_index(perspective: chess.Color, piece: chess.Piece, square: int) -> int:
    plane = piece.piece_type - 1
    if piece.color != perspective:
        plane += 6
    if perspective == chess.BLACK:
        square ^= 56
    return plane * 64 + square


def active_features(board: chess.Board, perspective: chess.Color) -> set[int]:
    return {
        feature_index(perspective, piece, square)
        for square, piece in board.piece_map().items()
    }


def main() -> int:
    start = chess.Board()
    white = active_features(start, chess.WHITE)
    black = active_features(start, chess.BLACK)
    if len(white) != 32 or len(black) != 32:
        raise SystemExit("start position should activate 32 features per perspective")
    if max(white | black) >= FEATURES:
        raise SystemExit("feature index out of range")

    start.push_uci("e2e4")
    after = active_features(start, chess.WHITE)
    if after == white:
        raise SystemExit("e2e4 should change White-perspective features")
    print("nnue v6 feature encoding ok")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
