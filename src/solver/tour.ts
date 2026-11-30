import { dist, type Matrix } from "./geo";

export interface RouteOptions {
  /** Return to the start after the last stop. */
  closed: boolean;
}

/** Length of a visiting order. Open routes do not pay for the way back. */
export function tourLength(
  m: Matrix,
  order: readonly number[],
  opts: RouteOptions,
): number {
  let total = 0;
  for (let i = 0; i + 1 < order.length; i++) total += dist(m, order[i]!, order[i + 1]!);
  if (opts.closed && order.length > 2)
    total += dist(m, order[order.length - 1]!, order[0]!);
  return total;
}

/** Greedy construction: always walk to the closest unvisited stop. Starts at `start`. */
export function nearestNeighbor(m: Matrix, start = 0): number[] {
  const visited = new Uint8Array(m.n);
  const order = [start];
  visited[start] = 1;
  let cur = start;
  for (let step = 1; step < m.n; step++) {
    let best = -1;
    let bestD = Infinity;
    for (let j = 0; j < m.n; j++) {
      if (visited[j]) continue;
      const v = dist(m, cur, j);
      if (v < bestD) {
        bestD = v;
        best = j;
      }
    }
    visited[best] = 1;
    order.push(best);
    cur = best;
  }
  return order;
}

/** Exact optimum by Held-Karp dynamic programming; only for small n (<= 15). */
export function heldKarp(
  m: Matrix,
  opts: RouteOptions,
): { order: number[]; length: number } {
  const n = m.n;
  if (n > 15) throw new Error("heldKarp is limited to 15 stops");
  if (n <= 2) {
    const order = Array.from({ length: n }, (_, i) => i);
    return { order, length: tourLength(m, order, opts) };
  }
  // Subsets over stops 1..n-1; stop 0 is the fixed start.
  const k = n - 1;
  const full = (1 << k) - 1;
  const cost = new Float64Array((1 << k) * k).fill(Infinity);
  const prev = new Int8Array((1 << k) * k).fill(-1);
  for (let j = 0; j < k; j++) cost[(1 << j) * k + j] = dist(m, 0, j + 1);
  for (let mask = 1; mask <= full; mask++) {
    for (let j = 0; j < k; j++) {
      if (!(mask & (1 << j))) continue;
      const base = cost[mask * k + j]!;
      if (base === Infinity) continue;
      for (let t = 0; t < k; t++) {
        if (mask & (1 << t)) continue;
        const nm = mask | (1 << t);
        const c = base + dist(m, j + 1, t + 1);
        if (c < cost[nm * k + t]!) {
          cost[nm * k + t] = c;
          prev[nm * k + t] = j;
        }
      }
    }
  }
  let bestEnd = 0;
  let bestCost = Infinity;
  for (let j = 0; j < k; j++) {
    const c = cost[full * k + j]! + (opts.closed ? dist(m, j + 1, 0) : 0);
    if (c < bestCost) {
      bestCost = c;
      bestEnd = j;
    }
  }
  const order: number[] = [];
  let mask = full;
  let j = bestEnd;
  while (j !== -1) {
    order.push(j + 1);
    const p = prev[mask * k + j]!;
    mask &= ~(1 << j);
    j = p;
  }
  order.push(0);
  order.reverse();
  return { order, length: bestCost };
}
