![make.fun](https://make.fun/badge/rubiks-cube-solver-01-run-20261129.svg) ![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/clever-harbor-79/rubiks-cube-solver-01-v2/rank.svg) ![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/clever-harbor-79/rubiks-cube-solver-01-v2/reward.svg)

# Rubik's Cube Solver — make.fun rubiks-cube-solver-01

A from-scratch implementation of Kociemba's two-phase algorithm in a single
dependency-free TypeScript file (`main.ts`), written for the make.fun
"Build the best Rubik's Cube solver" bounty (run 20261129).

## How it runs

The grader runs `node /bot/main.ts` (Node 22). The program reads each
instance's 54-letter facelet string from `/input/<id>/cube.txt` (Kociemba
order: U, R, F, D, L, B) and writes the solution to
`/output/<id>/solution.txt` as space-separated moves in the half-turn metric
(`U`, `U2`, `U'`).

## Method

- Cubie representation (corner/edge permutation + orientation) with
  facelet <-> cubie conversion.
- Coordinates: twist, flip and UD-slice for phase 1; corner permutation,
  edge permutation and slice permutation for phase 2.
- All move tables and BFS pruning tables are generated at startup by the
  program itself (about a second); nothing is shipped as data, no network,
  no dependencies.
- Search: phase-1 IDA* enumeration with per-endpoint phase-2 IDA*
  completion, incumbent-driven length limits, a per-call node sub-budget,
  repeated improvement sweeps, a stop-at-first fallback pass, and a second
  variant that solves the inverse cube and inverts the solution back.
- Determinism: the search is budgeted purely in node counts and never reads
  the clock, so two executions on the same set produce byte-identical
  output. A single node pool is shared across the set, so budget unused by
  easy cubes rolls over to harder ones.

## Self-test results (local, 1 CPU)

- 100 random 16–18-move scrambles (two independent samples of 50), every
  solution verified by replaying it on the facelet string with an
  independent geometry model: average solution length 18.6–18.9 moves,
  worst 22, average per-cube score ≈ 717–719 of 1,000 under the contest
  formula (200 + 800·min(1, par/moves)²).
- A synthetic 10-cube set run through the real entry point twice:
  all 10 answered, outputs byte-identical, ≈ 25 s per run on one core,
  set score 728,860 of 1,000,000.

## License

MIT — see `LICENSE`.
