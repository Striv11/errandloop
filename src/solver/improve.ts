import { dist, type Matrix } from "./geo";
import type { RouteOptions } from "./tour";

const EPS = 1e-9;

/**
 * Cost of the edge between positions a and b of `p`; a position outside the array
 * means "no edge" for open routes and wraps around for closed ones.
 */
function edge(
  m: Matrix,
  p: readonly number[],
  a: number,
  b: number,
  closed: boolean,
): number {
  const n = p.length;
  if (a < 0 || b >= n) {
    if (!closed) return 0;
    a = (a + n) % n;
    b = b % n;
  }
  return dist(m, p[a]!, p[b]!);
}

/**
 * 2-opt: repeatedly reverse a segment when that shortens the route. Position 0
 * (the start) never moves. Mutates and returns `order`.
 */
export function twoOpt(m: Matrix, order: number[], opts: RouteOptions): number[] {
  const n = order.length;
  if (n < 4) return order;
  let improved = true;
  while (improved) {
    improved = false;
    for (let i = 1; i < n - 1; i++) {
      for (let j = i + 1; j < n; j++) {
        const before =
          edge(m, order, i - 1, i, opts.closed) + edge(m, order, j, j + 1, opts.closed);
        const after =
          dist(m, order[i - 1]!, order[j]!) +
          (j + 1 < n
            ? dist(m, order[i]!, order[j + 1]!)
            : opts.closed
              ? dist(m, order[i]!, order[0]!)
              : 0);
        if (after < before - EPS) {
          reverse(order, i, j);
          improved = true;
        }
      }
    }
  }
  return order;
}

function reverse(p: number[], i: number, j: number): void {
  while (i < j) {
    const t = p[i]!;
    p[i] = p[j]!;
    p[j] = t;
    i++;
    j--;
  }
}

/**
 * Or-opt: move a chain of 1-3 stops (optionally reversed) to a better position.
 * Position 0 never moves. Mutates and returns `order`.
 */
export function orOpt(m: Matrix, order: number[], opts: RouteOptions): number[] {
  const n = order.length;
  if (n < 4) return order;
  const closed = opts.closed;
  let improved = true;
  while (improved) {
    improved = false;
    for (let len = 1; len <= 3 && !improved; len++) {
      for (let i = 1; i + len <= n && !improved; i++) {
        const seg = order.slice(i, i + len);
        const rest = [...order.slice(0, i), ...order.slice(i + len)];
        const current = routeCost(m, order, closed);
        // Try inserting after rest[k] for k = 0..rest.length-1.
        for (let k = 0; k < rest.length && !improved; k++) {
          if (k === i - 1) {
            continue; // original place (forward); reversed handled below
          }
          for (const s of [seg, [...seg].reverse()]) {
            const cand = [...rest.slice(0, k + 1), ...s, ...rest.slice(k + 1)];
            if (routeCost(m, cand, closed) < current - EPS) {
              order.splice(0, order.length, ...cand);
              improved = true;
              break;
            }
          }
        }
      }
    }
  }
  return order;
}

function routeCost(m: Matrix, p: readonly number[], closed: boolean): number {
  let t = 0;
  for (let i = 0; i + 1 < p.length; i++) t += dist(m, p[i]!, p[i + 1]!);
  if (closed && p.length > 2) t += dist(m, p[p.length - 1]!, p[0]!);
  return t;
}
