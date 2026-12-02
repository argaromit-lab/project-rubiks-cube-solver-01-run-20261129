# Small-Table HTM Rubik's Cube Solver

Deterministic Node.js 22 solver for make.fun's `rubiks-cube-solver-01-run-20261129` 3×3×3 Rubik's Cube bounty. It builds its own move and pruning tables at runtime, then searches in the half-turn metric with two-phase coordinates and a fixed per-cube node budget.

## Run

The competition runner starts `node /bot/main.ts`, reads each `/input/iNNN/cube.txt`, and writes `/output/iNNN/solution.txt`. For a local run:

```powershell
$env:MAKEFUN_INPUT_DIR = 'G:\kits\rubiks-cube-solver-01-run-20261129-kit\practice\input'
$env:MAKEFUN_OUTPUT_DIR = '.\out'
node .\main.ts
```

The search budget is based on node counts rather than elapsed time so repeated runs produce identical output.
