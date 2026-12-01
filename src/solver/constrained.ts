import type { Matrix } from "./geo";
import { rng } from "./index";
import { nearestNeighbor, tourLength } from "./tour";
import { schedule, type Schedule, type ScheduleOptions, type StopSpec } from "./schedule";

export interface ConstrainedOptions extends ScheduleOptions {
  start?: number;
  restarts?: number;
  seed?: number;
  /** Metres of cost per minute of lateness; large so windows dominate distance. */
  latePenalty?: number;
}

export interface ConstrainedSolution {
  order: number[];
  /** Pure travel distance in metres. */
  length: number;
  /** Distance plus lateness penalty; what the search minimises. */
  cost: number;
  schedule: Schedule;
}

const EPS = 1e-9;

/**
 * Local search on distance + lateness. Time windows make the cost non-local (a move
 * shifts every later arrival), so each candidate is re-simulated in full: O(n) per move,
 * fine at errand scale. Position 0 (the start) never moves.
 */
export function solveScheduled(
  m: Matrix,
  specs: readonly StopSpec[],
  opts: ConstrainedOptions,
): ConstrainedSolution {
  const start = opts.start ?? 0;
  const penalty = opts.latePenalty ?? 100_000;
  const cost = (o: readonly number[]) =>
    tourLength(m, o, opts) + penalty * schedule(m, o, specs, opts).totalLate;

  const descend = (order: number[]): number[] => {
    let cur = cost(order);
    let improved = true;
    while (improved) {
      improved = false;
      const n = order.length;
      // 2-opt: reverse order[i..j]
      for (let i = 1; i < n - 1; i++) {
        for (let j = i + 1; j < n; j++) {
          const cand = [
            ...order.slice(0, i),
            ...order.slice(i, j + 1).reverse(),
            ...order.slice(j + 1),
          ];
          const c = cost(cand);
          if (c < cur - EPS) {
            order = cand;
            cur = c;
            improved = true;
          }
        }
      }
      // or-opt: move a chain of 1-3 stops elsewhere (either direction)
      for (let len = 1; len <= 3; len++) {
        for (let i = 1; i + len <= n; i++) {
          const seg = order.slice(i, i + len);
          const rest = [...order.slice(0, i), ...order.slice(i + len)];
          for (let p = 1; p <= rest.length; p++) {
            if (p === i) continue;
            for (const s of [seg, [...seg].reverse()]) {
              const cand = [...rest.slice(0, p), ...s, ...rest.slice(p)];
              const c = cost(cand);
              if (c < cur - EPS) {
                order = cand;
                cur = c;
                improved = true;
              }
            }
          }
          if (improved) break;
        }
        if (improved) break;
      }
    }
    return order;
  };

  const rand = rng(opts.seed ?? 1);
  let best = descend(nearestNeighbor(m, start));
  let bestCost = cost(best);
  for (let r = 0; r < (opts.restarts ?? 8); r++) {
    const others = Array.from({ length: m.n }, (_, i) => i).filter((i) => i !== start);
    for (let i = others.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [others[i], others[j]] = [others[j]!, others[i]!];
    }
    const cand = descend([start, ...others]);
    const c = cost(cand);
    if (c < bestCost - EPS) {
      best = cand;
      bestCost = c;
    }
  }
  return {
    order: best,
    length: tourLength(m, best, opts),
    cost: bestCost,
    schedule: schedule(m, best, specs, opts),
  };
}
