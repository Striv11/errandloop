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

## 2026-12-03 (day 5)

- Added `src/io/`: `importer.ts` (pasted `lat,lng[,label]` lines with comma/semicolon/space separators, CSV with header and quoted names, GPX dispatch; bad lines are reported with line numbers, good ones kept), `gpx.ts` (GPX 1.1 `<rte>` export, regex-based `wpt`/`rtept` parser with XML escaping), `share.ts` (base64url JSON `#plan=` hash with strict validation, so malformed or hostile hashes return `null`).
- UI: paste box, file picker, "Download GPX" (in visiting order, closing back to the start for closed routes), "Copy share link", and restore from the hash on load.
- Tests (8 new): GPX round-trip with special characters, track points ignored, CSV header reordering, error reporting, share round-trip with unicode and optional windows, rejection of bad hashes.
- Learned: the first CSV test caught labels swallowing the remaining columns once a header was present; free-text label joining only applies to headerless lines. A regex GPX parser avoids needing DOMParser, so it is testable in Node.
- Not verified: file picker, download and clipboard in a real browser (E2E on day 7). Dwell/windows are not in GPX; they travel only via share links.
- Next: day 6, light/dark theme, keyboard shortcuts, phone layout polish, screenshots.

## 2026-12-04 (day 6, part 1)

- Added a design system in `index.html`: CSS variables for light/dark, a small type scale, focus rings, larger touch targets on phones. Theme preference (system/light/dark) is stored in localStorage and follows `prefers-color-scheme`; the canvas map gets its own dark palette and dimmed tiles (`src/ui/theme.ts`).
- Added keyboard shortcuts (A, Delete, S, T, ?) as a pure `shortcutAction` mapper that ignores form controls and modifier keys, plus an in-page help panel.
- Tests (8 new): theme parsing/cycling/resolution, palette completeness, shortcut mapping, typing and modifier guards.
- Not verified: the UI in a real browser; no screenshots yet, so day 6 is marked partial (`[~]`).
- Next: finish day 6 (error states, landing section, screenshots), then day 7 Playwright E2E and benchmark.

## 2026-12-05 (day 6, part 2)

- Error states: imports over 1 MB are rejected with one clear message (`MAX_IMPORT_CHARS`), file read failures are reported, and `MapView.onTileError` drives a one-time notice when OSM tiles cannot load (the solver is offline-capable, so stops and routes keep working).
- Added a collapsible "How it works" landing section to the sidebar; documented in README.
- Tests (2 new): oversized input guard, near-limit input still parsed.
- Not verified: the new notice and About section in a real browser. Screenshots are still missing (tiles need the network and I added no capture tooling), so day 6 stays `[~]`.
- Next: capture README screenshots, then day 7: Playwright E2E, 200-stop benchmark, Pages link.

## 2026-12-06 (day 7, part 1)

- Found by benchmarking: `orOpt` rebuilt and re-costed whole routes for every candidate move, so one 200-stop solve took ~3 s (the day 7 target is under 1 s). Rewrote it with O(1) delta evaluation and no per-candidate allocation; same move set, now ~0.1 s. Removed the unused `routeCost`.
- Added `bench/bench.ts` (`npm run bench`): 200 seeded stops, fails if the default solve takes 1 s or more, and logs the gap to a 150-restart reference. Latest: ~226 ms, gap 1.81% to that reference (best known by this solver, not a proven optimum).
- Test: 200-stop solve under 1 s, valid permutation, beats nearest neighbour. Existing optimum tests still pass.
- Learned: restarts rarely improved on the greedy start at this size (identical lengths for 0-2 restarts), so the default restarts may be worth tuning.
- Not done: Playwright E2E, CI run, Pages link, README screenshots. Day 7 stays `[~]`.
- Next: Playwright flows (needs browser download), Pages deployment, screenshots.
