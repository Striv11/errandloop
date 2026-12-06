# errandloop

> Drop your errands on a map and get the shortest route through them, solved entirely in your browser.

**Live demo:** https://striv11.github.io/errandloop/ (planned: deployed by `pages.yml`; day 1 ships a placeholder page and the tested solver)

![CI](https://github.com/Striv11/errandloop/actions/workflows/ci.yml/badge.svg)

## Problem

Doing five to fifty errands in a day is a travelling-salesman problem. Map apps order stops by hand or send your list to a server. Most people just zig-zag across town.

## Motivation

Build the optimiser from scratch and make it product-grade: a nearest-neighbour start, 2-opt and or-opt local search, and seeded random restarts, checked against an exact Held-Karp solver. Everything runs client-side. Only public OpenStreetMap tiles are fetched, and your stops never leave the device.

## Architecture

```
 map click / import ──► stops[] ──► haversine matrix ──► solve() ──► order[]
                                          │                 │
                                   (Web Worker)  NN → 2-opt → or-opt (+ restarts)
 order[] ──► route line, ETAs, GPX export, shareable URL hash
```

Invariants: the start stop never moves; every stop appears exactly once; local search never lengthens a route; results are deterministic for a given seed.

Code layout: `src/solver/` (geo, tour, improve, index, schedule and constrained for dwell/time windows, plus protocol/client/worker for off-thread solving), `src/io/` (lat,lng/CSV/GPX import, GPX export, share-link encoding), `src/ui/` (theme preference/palettes and keyboard shortcut mapping), `src/map/` (Web-Mercator projection and tile math, canvas map view, stop list), `tests/`.

## Setup

```
npm ci
bash check.sh      # format, lint, typecheck, tests
npm run dev        # dev server
npm run build      # static build in dist/
npm run bench      # 200-stop solver benchmark (must stay under 1 s)
```

Requires Node 22+.

## Demo

Run `npm run dev`, click the map to drop stops, drag to pan, scroll or double-click to zoom. The route re-solves in a Web Worker after every edit (first stop is the fixed start; toggle closed/open), paste `lat,lng,name` lines or open a GPX/CSV file to add stops, download the route as GPX, or copy a share link (`#plan=...` in the URL restores stops, windows and settings; nothing is uploaded). `npm test` shows the solver matching the exact optimum.

Error states: unreadable or oversized (>1 MB) imports are reported instead of added, bad lines are listed with line numbers, an unreadable share link is ignored with a message, and if map tiles cannot load a notice says stops and routing still work. An in-page "How it works" section explains the flow.

Keyboard shortcuts (ignored while typing in a field): `A` add a stop at the map centre, `Delete` remove the last stop, `S` re-solve, `T` cycle theme (system, light, dark; remembered locally), `?` toggle help.

## Design decisions & trade-offs

- Haversine distances, not road distances: no network calls and instant results, at the cost of ignoring one-way streets.
- 2-opt plus or-opt with restarts rather than a full Lin-Kernighan: simple, testable, and within a few percent of optimal at errand scale.
- Time windows are a soft constraint: cost is distance plus a large per-minute lateness penalty, so an infeasible plan still yields the least-late route (flagged in the UI). Waiting for a window to open is free, so the solver minimises distance, not total duration. Because windows make costs non-local, constrained search re-simulates the whole schedule per candidate move (O(n) each), which is fine at errand scale.
- Open and closed routes share one code path; open routes just don't pay for the way back.

## Roadmap

- [x] Solver core with exact-optimum tests (day 1)
- [x] Slippy map and stop entry (day 2)
- [x] Web Worker solving (day 3)
- [x] Dwell times and time windows (day 4)
- [x] Import, GPX export, share links (day 5)
- [~] Design system and shortcuts done; screenshots and error-state polish pending (day 6)
- [~] Benchmark done (200 stops in ~0.1-0.2 s, about 1.8% above a 150-restart reference); Playwright E2E and Pages link pending (day 7)

## License

MIT. See [LICENSE](LICENSE).
