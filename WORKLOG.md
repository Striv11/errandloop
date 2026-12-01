# Work log

Newest entries at the bottom. Each entry records what actually changed, what was learned, and what comes next.

## 2026-11-30 (day 1)

- Picked the "route-optimizing errand planner" from the Consumer apps backlog (TypeScript, new domain versus recent projects).
- Scaffolded Vite + TypeScript + Vitest + ESLint + Prettier; `check.sh` runs format check, lint, typecheck and tests.
- Built the solver core: haversine matrix, nearest neighbour, 2-opt, or-opt (1-3 stop chains, optionally reversed), seeded restarts, and a Held-Karp exact solver for verification.
- Learned: typescript-eslint does not yet accept TypeScript 7 as a peer, so TypeScript is pinned to 6.0.
- Tests: solver within 5% of exact optimum on 20 random 9-stop instances, open and closed.
- Next: a slippy-map renderer with OSM tiles and click-to-add stops.

## 2026-11-30 (day 2)

- Built a Leaflet-free slippy map: pure Web-Mercator projection and tile math (`src/map/projection.ts`), a canvas renderer with OSM tiles, drag-pan, wheel/double-click zoom around the cursor and click-to-add (`src/map/view.ts`), and an immutable `StopList` with stable ids and reorder/remove (`src/map/stops.ts`).
- UI: stops list with up/down/remove buttons, empty-state hint, responsive layout.
- Tests: projection round-trip, zoom-anchor invariance, antimeridian tile wrapping, fractional-zoom coverage, stop list ops (14 new tests).
- Learned: fractional zoom is easiest by drawing integer-zoom tiles scaled by 2^(z - round z).
- Not verified: the canvas/pointer code (view.ts) has no automated test or browser check; only the pure math is tested. Playwright arrives on day 7.
- Next: day 3, run `solve` in a Web Worker and draw the route with a closed/open toggle.

## 2026-12-01 (day 3)

- Solving now runs in a Web Worker: `protocol.ts` holds the pure `handleSolve` request handler, `worker.ts` is a thin message shim, `client.ts` is a latest-wins `SolverClient` (superseded requests resolve to `null`, worker errors reject).
- UI: route re-solves after every edit, closed/open checkbox, first stop is the fixed start, status line shows "Solving…" / total distance / errors; stops are numbered in visiting order on the map.
- Tests (9 new): `handleSolve` equals direct `solve` for the same seed (open and closed), start fixed, empty/single/invalid input, client latest-wins, error and dispose paths via a fake worker.
- Learned: keeping the handler pure makes the worker testable in Node without a browser; only the 3-line shim is untested.
- Not verified: the real `Worker` and canvas rendering in a browser (`vite build` bundles the worker fine). Playwright comes on day 7.
- Next: day 4, dwell times, time windows and ETAs.

## 2026-12-02 (day 4)

- Added constraints: `schedule.ts` simulates a visiting order (travel at walking/driving speed, wait for opening, dwell, lateness past closing) and `constrained.ts` runs 2-opt/or-opt/restarts on distance + lateness penalty by re-simulating each candidate.
- The worker protocol takes optional `constraints` and returns a `schedule`; the UI always sends them and shows per-stop dwell/opens/closes inputs, an ETA line per stop (wait or late flagged), a walk/drive selector, a leave-at time and a finish time.
- Tests (13 new): schedule arithmetic, windows forcing order (closing and opening cases), determinism, within 5% of a brute-force optimum on 15 random 7-stop constrained instances, protocol validation, `StopList.update`, time parsing.
- Learned: the delta-evaluation tricks from plain 2-opt do not survive time windows; waiting is free in this cost, so the solver does not minimise total duration (documented trade-off).
- Not verified: the new UI inputs in a real browser (no E2E until day 7); `vite build` succeeds.
- Next: day 5, import (lat,lng/GPX/CSV), GPX export, shareable URL hash.
