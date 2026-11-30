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
