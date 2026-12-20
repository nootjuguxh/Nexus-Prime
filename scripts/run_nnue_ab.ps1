# Prepared NNUE vs handcrafted A/B. Do not start while another fastchess
# match is using the laptop. EvalFile must be set before UseNNUE.
param(
  [string]$EvalFile = "ai/models/nexus_nnue_v6.bin",
  [int]$Rounds = 25,
  [string]$Pgn = "experiments\nnue_ab\nnue-vs-hce-v6.pgn",
  [int]$NNUEWeight = 100
)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$fc = Join-Path $root "tools\fastchess\fastchess.exe"
$engine = Join-Path $root "build\nexus.exe"
$book = Join-Path $root "benchmarks\openings\8moves_v3.pgn"
$pgn = Join-Path $root $Pgn
New-Item -ItemType Directory -Force -Path (Split-Path $pgn) | Out-Null

& $fc `
  -engine cmd=$engine name=NEXUS-NNUE args=--uci dir=$root option.EvalFile=$EvalFile option.UseNNUE=true option.NNUEWeight=$NNUEWeight `
  -engine cmd=$engine name=NEXUS-HCE args=--uci dir=$root option.UseNNUE=false `
  -each st=0.2 timemargin=50 `
  -rounds $Rounds -games 2 -repeat `
  -concurrency 2 `
  -openings file=$book format=pgn order=random `
  -pgnout file=$pgn `
  -report penta=true `
  -ratinginterval 10
