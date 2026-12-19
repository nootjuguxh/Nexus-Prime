# NEXUS V6 Phase 1 setup

Date: 2026-12-19  
Branch: `v6-dev` from tag `v5.0.0`  
Working tree: `C:\Users\Administrator\Desktop\NEXUS\NEXUS-V5`

This note records the V6 toolchain, download sources, and SHA-256 hashes.
Downloaded binaries, tablebases, opening books, and the Python virtual
environment stay out of git.

## Baseline verification

- `VERSION` bumped to `6.0.0-dev`.
- Release rebuild with the `windows-gcc-release` preset succeeded.
- CTest: **7/7 passed**.
- Standard perft: **6/6 exact node counts**.
- Engine identity after the version bump: `NEXUS 6.0.0-dev`.
- Current development binary SHA-256:
  `42fbbbd9e9eb19b5d8d6031e151a7c082964db558ce47e67eb871ab55bf4b51e`

The frozen V5 release binary hash remains
`31b8ce1a851337f0cde73d7ec53003cc9a432148cc0e5a730029bd46676fa198`.
That original `build/nexus.exe` was overwritten by the V6 version-bump rebuild.
A worktree rebuild of tag `v5.0.0` is stored at
`build/opponents/nexus-v5.0.0.exe` and reports `NEXUS 5.0.0`. Its SHA-256 is
`754fa4febfc154f7acc74a6e0156910b0483c69571cd00363f9eaf2a30a637bc`.
GCC rebuilds are not bit-identical, so later SPRT matches must quote this
rebuilt hash rather than the historical V5 hash.

## Local tools directory

`NEXUS-V5\tools` was previously a junction into frozen `NEXUS-0.4.0-dev\tools`.
The junction was removed and replaced with a real V6 `tools\` directory.
The frozen 0.4 tree was not modified. `stockfish\` remains a read-only junction
to the already installed Stockfish 19 binary.

## Installed assets

| Asset | Version / source | Path | SHA-256 |
| --- | --- | --- | --- |
| fastchess Windows zip | v1.8.3-alpha, `fastchess-windows-x86-64.zip` | `data/_downloads/fastchess-windows-x86-64.zip` | `e4c66cceec4122d0638022da55e6841487a1dd9a4819685893749dbd7c645033` |
| fastchess.exe | alpha 1.8.3, compiled 20261107-d7b47e8 | `tools/fastchess/fastchess.exe` | `a7aa6762058e1f699809e9f3d1a35b609e90dbb2c3dde32d99099d641780eb9b` |
| Ordo Windows zip | 1.2.6 | `data/_downloads/ordo-1.2.6-win.zip` | `44dcb6b103e13a39f701baabab12fc503dd5a7c34873face503a9d18b92b2b29` |
| ordo-win64.exe | 1.2.6 | `tools/rating/ordo/ordo-1.2.6-win/ordo-win64.exe` | `219be7081e63653c403ac4a0d8c0eecbab31116f4f67028d9d817b8290c9c6eb` |
| BayesElo zip | fsmosca 0057.1.2 | `data/_downloads/bayeselo.zip` | `e8297ae54279d61f9e6afe2ed9c175f2dbe7b6428922573bb5248bb41d73179e` |
| bayeselo.exe | 0057.1.2 | `tools/rating/bayeselo/bayeselo.exe` | `dd9c0ca0d29913756c628be2e29102872c0c865ced0daae15c2898305e6c7d97` |
| 8moves_v3.pgn.zip | official-stockfish/books | `data/_downloads/8moves_v3.pgn.zip` | `7e1e9dd118b4bb97d8a8b5b8a790c86e21f8509d59a27d2883767d94477be02e` |
| 8moves_v3.pgn | extracted | `benchmarks/openings/8moves_v3.pgn` | `5835239f88cc2c7511b177c32392a69f3ede21819cf0616f80a7f907cd21d17e` |
| UHO_Lichess_4852_v1.epd.zip | official-stockfish/books | `data/_downloads/UHO_Lichess_4852_v1.epd.zip` | `4e298f11e8acfa106babe02968f2e61582145e7874c59284690b20b9650e0e07` |
| UHO_Lichess_4852_v1.epd | extracted, 174,889,110 bytes | `benchmarks/openings/UHO_Lichess_4852_v1.epd` | `7a7f6470615a69c6cf23d565417701d38732876f480af90d67b42abade35644a` |
| Stockfish 19 | already installed, read through junction | `stockfish/native/stockfish.exe` | `45bc8e4969147db9c2eb533810637994619bff0eacc81ccfd9854394901bcbd0` |
| Fathom | basil00/Fathom `611b29583ea358cb3e5322ce6c598d79e296f8db` | `third_party/Fathom/` | source clone |
| Bullet | jw1912/bullet `d8a6bee2654fa47c2ac826a5562d72287d703016` | `third_party/bullet/` | optional GPU trainer reference |

UHO EPD hash matches the OpenBench published SHA-256.

## Syzygy 3-4 man

Downloaded from `https://tablebase.lichess.ovh/tables/standard/` into
`data/syzygy/`. Only 3-man and 4-man WDL/DTZ files were fetched: **70 files,
4,346,080 bytes**. Five-man tables were not downloaded.

## Python environment

Created with Windows Python 3.12.8 at `.venv`.

Install commands:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install torch --index-url https://download.pytorch.org/whl/cpu
.\.venv\Scripts\python.exe -m pip install numpy python-chess scipy pandas matplotlib tqdm
```

Installed versions:

- torch 2.16.0+cpu (`cuda` unavailable)
- numpy 2.5.5
- python-chess 1.11.2
- scipy 1.18.1
- pandas 3.1.2
- matplotlib 3.11.2
- tqdm 4.70.2

## Not done in this setup

- GitHub remote is still unset, so `v6-dev` has not been pushed.
- 5-man Syzygy tables (~1 GB) were not downloaded.
- No Elo claim is made from this setup work.
