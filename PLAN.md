# Plan

Seven-day arc. Every milestone has acceptance criteria that can be checked by a test or a command.

| Day | Milestone                           | Acceptance criteria                                                                                                                                                                                       | Status |
| --- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 1   | Scaffold + solver core              | `bash check.sh` passes; haversine matrix, nearest neighbour, 2-opt, or-opt, seeded restarts; solver within 5% of Held-Karp optimum on 20 random 9-stop instances (open and closed); deterministic by seed | [x]    |
| 2   | Map UI and stop entry               | Leaflet-free slippy-map renderer draws OSM tiles with pan/zoom; click adds a stop; stops list with remove/reorder; empty state explains first step; unit tests for Web-Mercator projection and tile math  | [x]    |
| 3   | Live solving in a Web Worker        | Solve runs off the main thread; route line and numbered stops update on every edit; loading state; closed/open toggle and fixed start stop; test: worker result equals direct `solve` for same seed       | [x]    |
| 4   | Constraints: time windows and dwell | Per-stop dwell minutes and optional opening window; solver penalises lateness; ETA per stop with walking/driving speed setting; tests that a window forces the expected order                             | [x]    |
| 5   | Search, import, share               | Address-free import via pasted "lat,lng" lines or GPX/CSV; shareable URL hash that restores the plan; export GPX; round-trip tests                                                                        | [x]    |
| 6   | Polish and design system            | Light/dark theme, type scale, keyboard shortcuts (A add, Del remove, S solve, ?), phone layout, error states, landing section, screenshots in README (still missing)                                      | [~]    |
| 7   | E2E, benchmark, release             | Playwright flows (add stops, solve, toggle open route, share URL) green in CI; benchmark: 200 stops solved in < 1 s with gap vs best-known logged; Pages live link in README                              | [~]    |

## Stretch

- Or-2opt with neighbour lists for 1000+ stops
- Real road distances via a bundled offline routing graph
