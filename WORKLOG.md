# Work log

Newest entries at the bottom. Each entry records what actually changed, what was learned, and what comes next.

## 2026-11-30 (day 1)

- Picked the "route-optimizing errand planner" from the Consumer apps backlog (TypeScript, new domain versus recent projects).
- Scaffolded Vite + TypeScript + Vitest + ESLint + Prettier; `check.sh` runs format check, lint, typecheck and tests.
- Built the solver core: haversine matrix, nearest neighbour, 2-opt, or-opt (1-3 stop chains, optionally reversed), seeded restarts, and a Held-Karp exact solver for verification.
- Learned: typescript-eslint does not yet accept TypeScript 7 as a peer, so TypeScript is pinned to 6.0.
- Tests: solver within 5% of exact optimum on 20 random 9-stop instances, open and closed.
- Next: a slippy-map renderer with OSM tiles and click-to-add stops.
