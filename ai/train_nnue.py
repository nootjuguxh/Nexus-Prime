"""Train and export the V6 (768 -> 256) x 2 -> 1 NNUE.

Positions are encoded per minibatch so a 500K JSONL set fits in 8 GB RAM.
This does not enable UseNNUE and does not replace ai/models/nexus_nnue.bin.
"""

from __future__ import annotations

import argparse
import json
import struct
from pathlib import Path

import chess
import numpy as np
import torch
from torch import nn
from torch.utils.data import DataLoader, Dataset

ROOT = Path(__file__).resolve().parents[1]
FEATURES = 768
HIDDEN = 256
SCALE = 64
CLIP = 127


def encode_perspectives(board: chess.Board) -> tuple[np.ndarray, np.ndarray]:
    white = np.zeros(FEATURES, dtype=np.float32)
    black = np.zeros(FEATURES, dtype=np.float32)
    for square, piece in board.piece_map().items():
        white_plane = piece.piece_type - 1
        if piece.color == chess.BLACK:
            white_plane += 6
        white[white_plane * 64 + square] = 1.0

        black_plane = piece.piece_type - 1
        if piece.color == chess.WHITE:
            black_plane += 6
        black[black_plane * 64 + (square ^ 56)] = 1.0
    return white, black


class V6NNUE(nn.Module):
    def __init__(self) -> None:
        super().__init__()
        self.feature = nn.Linear(FEATURES, HIDDEN)
        self.output = nn.Linear(HIDDEN * 2, 1)

    def forward(self, white: torch.Tensor, black: torch.Tensor, stm: torch.Tensor) -> torch.Tensor:
        acc_w = torch.clamp(self.feature(white), 0, CLIP)
        acc_b = torch.clamp(self.feature(black), 0, CLIP)
        us = torch.where(stm[:, None] == 0, acc_w, acc_b)
        them = torch.where(stm[:, None] == 0, acc_b, acc_w)
        return self.output(torch.cat((us, them), dim=1)).squeeze(-1)


class FenDataset(Dataset):
    def __init__(self, rows: list[tuple[str, float]]) -> None:
        self.rows = rows

    def __len__(self) -> int:
        return len(self.rows)

    def __getitem__(self, index: int) -> tuple[torch.Tensor, torch.Tensor, torch.Tensor, torch.Tensor]:
        fen, label = self.rows[index]
        board = chess.Board(fen)
        white, black = encode_perspectives(board)
        stm = 0 if board.turn == chess.WHITE else 1
        return (
            torch.from_numpy(white),
            torch.from_numpy(black),
            torch.tensor(stm, dtype=torch.int64),
            torch.tensor(label, dtype=torch.float32),
        )


def load_rows(paths: list[Path], quiet_only: bool) -> tuple[list[tuple[str, float]], list[tuple[str, float]]]:
    train: list[tuple[str, float]] = []
    heldout: list[tuple[str, float]] = []
    for path in paths:
        with path.open(encoding="utf-8") as handle:
            for line in handle:
                if not line.strip():
                    continue
                row = json.loads(line)
                if quiet_only and not row.get("quiet", True):
                    continue
                item = (row["fen"], float(row["sf"]))
                if row.get("split") == "heldout":
                    heldout.append(item)
                else:
                    train.append(item)
    if not train:
        train = heldout
        heldout = []
    return train, heldout


def export_quantized(model: V6NNUE, path: Path) -> None:
    def q(tensor: torch.Tensor) -> np.ndarray:
        values = np.rint(tensor.detach().numpy() * SCALE)
        return np.clip(values, -32768, 32767).astype("<i2")

    path.parent.mkdir(parents=True, exist_ok=True)
    ft_weight = q(model.feature.weight)  # [HIDDEN, FEATURES]
    ft_weight = np.ascontiguousarray(ft_weight.T)  # [FEATURES, HIDDEN]
    ft_bias = q(model.feature.bias)
    out_weight = q(model.output.weight).reshape(-1)
    out_bias = q(model.output.bias)
    with path.open("wb") as handle:
        handle.write(struct.pack("<8s4i", b"NXNNUE02", FEATURES, HIDDEN, SCALE, 2))
        handle.write(ft_weight.tobytes())
        handle.write(ft_bias.tobytes())
        handle.write(out_weight.tobytes())
        handle.write(out_bias.tobytes())


def load_quantized(path: Path) -> tuple[np.ndarray, np.ndarray, np.ndarray, int]:
    with path.open("rb") as handle:
        magic, features, hidden, scale, version = struct.unpack("<8s4i", handle.read(24))
        if magic != b"NXNNUE02" or features != FEATURES or hidden != HIDDEN or scale != SCALE or version != 2:
            raise ValueError(f"unexpected NNUE header in {path}")
        ft_weight = np.frombuffer(handle.read(FEATURES * HIDDEN * 2), dtype="<i2").reshape(FEATURES, HIDDEN)
        ft_bias = np.frombuffer(handle.read(HIDDEN * 2), dtype="<i2")
        out_weight = np.frombuffer(handle.read(HIDDEN * 2 * 2), dtype="<i2")
        out_bias = int(np.frombuffer(handle.read(2), dtype="<i2")[0])
    return ft_weight, ft_bias, out_weight, out_bias


def quantized_evaluate(
    fen: str,
    ft_weight: np.ndarray,
    ft_bias: np.ndarray,
    out_weight: np.ndarray,
    out_bias: int,
) -> int:
    board = chess.Board(fen)
    white, black = encode_perspectives(board)
    acc_w = ft_bias.astype(np.int32) + white.astype(np.int32) @ ft_weight.astype(np.int32)
    acc_b = ft_bias.astype(np.int32) + black.astype(np.int32) @ ft_weight.astype(np.int32)
    acc_w = np.clip(acc_w, 0, CLIP)
    acc_b = np.clip(acc_b, 0, CLIP)
    us, them = (acc_w, acc_b) if board.turn == chess.WHITE else (acc_b, acc_w)
    output = int(out_bias) * SCALE
    output += int(np.dot(out_weight[:HIDDEN].astype(np.int32), us))
    output += int(np.dot(out_weight[HIDDEN:].astype(np.int32), them))
    return int(output / (SCALE * SCALE))


def heldout_quantized_mae(path: Path, rows: list[tuple[str, float]]) -> tuple[float, float]:
    if not rows:
        return 0.0, 0.0
    ft_weight, ft_bias, out_weight, out_bias = load_quantized(path)
    errors = []
    signed = []
    for fen, label in rows:
        pred = quantized_evaluate(fen, ft_weight, ft_bias, out_weight, out_bias)
        errors.append(abs(pred - label))
        signed.append(pred - label)
    return float(np.mean(errors)), float(np.mean(signed))


def evaluate_loader(model: V6NNUE, loader: DataLoader, loss_fn: nn.Module) -> float:
    model.eval()
    total = 0.0
    seen = 0
    with torch.no_grad():
        for white, black, stm, labels in loader:
            loss = loss_fn(model(white, black, stm), labels)
            total += float(loss) * labels.size(0)
            seen += int(labels.size(0))
    return total / max(seen, 1)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dataset", type=Path, required=True, action="append")
    parser.add_argument("--out", type=Path, default=ROOT / "ai" / "models" / "nexus_nnue_v6.bin")
    parser.add_argument("--epochs", type=int, default=8)
    parser.add_argument("--batch-size", type=int, default=256)
    parser.add_argument("--lr", type=float, default=0.001)
    parser.add_argument("--min-lr-ratio", type=float, default=1.0)
    parser.add_argument("--seed", type=int, default=20261219)
    parser.add_argument("--quiet-only", action="store_true")
    args = parser.parse_args()

    torch.manual_seed(args.seed)
    train_rows, held_rows = load_rows(args.dataset, args.quiet_only)
    train_loader = DataLoader(
        FenDataset(train_rows),
        batch_size=args.batch_size,
        shuffle=True,
        num_workers=0,
    )
    held_loader = DataLoader(
        FenDataset(held_rows),
        batch_size=args.batch_size,
        shuffle=False,
        num_workers=0,
    ) if held_rows else None

    model = V6NNUE()
    optimizer = torch.optim.Adam(model.parameters(), lr=args.lr)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(
        optimizer, T_max=max(args.epochs, 1), eta_min=args.lr * args.min_lr_ratio
    )
    loss_fn = nn.L1Loss()
    for epoch in range(args.epochs):
        model.train()
        total = 0.0
        seen = 0
        for white, black, stm, labels in train_loader:
            optimizer.zero_grad()
            loss = loss_fn(model(white, black, stm), labels)
            loss.backward()
            optimizer.step()
            total += float(loss.detach()) * labels.size(0)
            seen += int(labels.size(0))
        message = f"epoch {epoch + 1} train_l1={total / max(seen, 1):.2f}"
        if held_loader is not None:
            message += f" heldout_l1={evaluate_loader(model, held_loader, loss_fn):.2f}"
        print(message, flush=True)
        scheduler.step()

    export_quantized(model, args.out)
    mae, bias = heldout_quantized_mae(args.out, held_rows)
    print(
        f"wrote {args.out} train={len(train_rows)} heldout={len(held_rows)} "
        f"quant_mae={mae:.2f} quant_bias={bias:.2f}",
        flush=True,
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
