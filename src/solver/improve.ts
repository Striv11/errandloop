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
        const a = order[i]!;
        const b = order[i + len - 1]!;
        const prev = order[i - 1]!;
        const next = i + len < n ? order[i + len]! : closed ? order[0]! : -1;
        const gain =
          dist(m, prev, a) + (next >= 0 ? dist(m, b, next) - dist(m, prev, next) : 0);
        const restLen = n - len;
        // rest[x] is the order with the segment removed, read without copying.
        const rest = (x: number): number => order[x < i ? x : x + len]!;
        for (let k = 0; k < restLen && !improved; k++) {
          const p = rest(k);
          const q = k + 1 < restLen ? rest(k + 1) : closed ? rest(0) : -1;
          const base = q >= 0 ? dist(m, p, q) : 0;
          const fwd = dist(m, p, a) + (q >= 0 ? dist(m, b, q) : 0) - base;
          const rev = dist(m, p, b) + (q >= 0 ? dist(m, a, q) : 0) - base;
          const reversed = len > 1 && rev < fwd;
          const add = reversed ? rev : fwd;
          if (k === i - 1 && !reversed) continue; // original place
          if (add < gain - EPS) {
            const seg = order.slice(i, i + len);
            if (reversed) seg.reverse();
            const cand: number[] = [];
            for (let x = 0; x < restLen; x++) {
              cand.push(rest(x));
              if (x === k) cand.push(...seg);
            }
            order.splice(0, order.length, ...cand);
            improved = true;
          }
        }
      }
    }
  }
  return order;
}
