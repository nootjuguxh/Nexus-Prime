# NEXUS V5 Vision

## Goal

Build a faster, stronger and better-understood NEXUS engine in an independent
`NEXUS-V5` tree. V5 starts from the proven V4 behavior rather than a speculative
rewrite, then optimizes the measured bottlenecks and records every change.

## Constraints

- Do not modify or overwrite `NEXUS-0.3.0-STABLE`, `NEXUS-0.4.0-dev`,
  `Nexus Engine` or any backup archives.
- Reuse V4 source, tests, scripts, NNUE assets and tooling where it is already
  correct; do not copy the whole old tree blindly.
- Keep V5 independently buildable and testable.
- Target the reference laptop: Intel Core i5-8265U, 8 GB RAM, CPU only.
- No unverified Elo claims and no unsupported speed claims.
- Ask before destructive actions, large downloads or expensive experiments.

## Success criteria

1. Deterministic perft results on the standard suite, including edge-case
   en-passant legality.
2. All V4 unit tests carried forward and passing.
3. Clearly higher search throughput and depth at fixed time than the V4 binary.
4. A documented performance log, decision log, known issues and roadmap.
5. Optional NNUE path preserved and tested without becoming a default build
   dependency.

## Guiding principles

- **Measure before and after.** Every optimization gets before/after data.
- **Preserve correctness first.** Speed changes must survive perft and tests.
- **Prefer simple hot-path wins.** O(1) lookups, precomputed tables and fewer
  allocations beat micro-tuning a slow design.
- **Document honestly.** Benchmark noise, rejected experiments and open bugs
  are recorded rather than hidden.
