import type { Matrix } from "./geo";
import { orOpt, twoOpt } from "./improve";
import { nearestNeighbor, tourLength, type RouteOptions } from "./tour";

export * from "./geo";
export * from "./tour";
export { twoOpt, orOpt } from "./improve";

export interface SolveOptions extends RouteOptions {
  /** Index of the stop the route starts from (default 0). */
  start?: number;
  /** Extra randomized restarts on top of the greedy start. */
  restarts?: number;
  /** Seed for the restarts, so results are reproducible. */
  seed?: number;
}

export interface Solution {
  order: number[];
  length: number;
}

/** Small deterministic PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function localSearch(m: Matrix, order: number[], opts: RouteOptions): number[] {
  let prev = Infinity;
  let len = tourLength(m, order, opts);
  while (len < prev - 1e-9) {
    prev = len;
    twoOpt(m, order, opts);
    orOpt(m, order, opts);
    len = tourLength(m, order, opts);
  }
  return order;
}

/** Nearest-neighbour start, then 2-opt + or-opt, plus seeded random restarts; keeps the best. */
export function solve(m: Matrix, opts: SolveOptions): Solution {
  const start = opts.start ?? 0;
  const rand = rng(opts.seed ?? 1);
  let best = localSearch(m, nearestNeighbor(m, start), opts);
  let bestLen = tourLength(m, best, opts);
  for (let r = 0; r < (opts.restarts ?? 8); r++) {
    const others = Array.from({ length: m.n }, (_, i) => i).filter((i) => i !== start);
    for (let i = others.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [others[i], others[j]] = [others[j]!, others[i]!];
    }
    const cand = localSearch(m, [start, ...others], opts);
    const len = tourLength(m, cand, opts);
    if (len < bestLen - 1e-9) {
      best = cand;
      bestLen = len;
    }
  }
  return { order: best, length: bestLen };
}
