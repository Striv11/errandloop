// Benchmark: 200 random stops, default solver. Run: npm run bench
import { distanceMatrix, rng, solve } from "../src/solver";

const N = 200;
const rand = rng(42);
const pts = Array.from({ length: N }, () => ({
  lat: 12.9 + rand() * 0.2,
  lng: 77.5 + rand() * 0.2,
}));
const m = distanceMatrix(pts);

const t0 = performance.now();
const fast = solve(m, { closed: true, seed: 1 });
const ms = performance.now() - t0;

// Reference: best of a much longer run (best known by this solver, not the true optimum).
const ref = solve(m, { closed: true, seed: 7, restarts: 150 });
const best = Math.min(ref.length, fast.length);
const gap = ((fast.length - best) / best) * 100;

console.log(`stops=${N} time=${ms.toFixed(0)}ms length=${fast.length.toFixed(0)}m`);
console.log(`reference(150 restarts)=${ref.length.toFixed(0)}m gap=${gap.toFixed(2)}%`);
if (ms >= 1000) throw new Error("default solve took >= 1s");
