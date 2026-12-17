$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
$env:Path = "C:\msys64\ucrt64\bin;C:\Program Files\CMake\bin;C:\Users\Administrator\AppData\Local\Microsoft\WinGet\Links;" + $env:Path

cmake --preset windows-gcc-release
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
cmake --build --preset windows-gcc-release
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

& (Join-Path $Root "build\nexus.exe")
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
