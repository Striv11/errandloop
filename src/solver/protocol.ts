import { distanceMatrix, type LatLng } from "./geo";
import { solve } from "./index";

export interface SolveRequest {
  id: number;
  points: LatLng[];
  closed: boolean;
  /** Index into `points` of the fixed start stop. */
  start: number;
  seed: number;
  restarts?: number;
}

export type SolveResponse =
  | { id: number; ok: true; order: number[]; length: number }
  | { id: number; ok: false; error: string };

/** Pure request handler shared by the Web Worker and the tests. */
export function handleSolve(req: SolveRequest): SolveResponse {
  try {
    if (req.points.length === 0) return { id: req.id, ok: true, order: [], length: 0 };
    if (!Number.isInteger(req.start) || req.start < 0 || req.start >= req.points.length)
      throw new RangeError(`start ${req.start} out of range`);
    const sol = solve(distanceMatrix(req.points), {
      closed: req.closed,
      start: req.start,
      seed: req.seed,
      restarts: req.restarts,
    });
    return { id: req.id, ok: true, order: sol.order, length: sol.length };
  } catch (e) {
    return { id: req.id, ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
