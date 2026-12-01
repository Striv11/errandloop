import { distanceMatrix, type LatLng } from "./geo";
import { solve } from "./index";
import { solveScheduled } from "./constrained";
import type { Schedule, StopSpec } from "./schedule";

export interface SolveRequest {
  id: number;
  points: LatLng[];
  closed: boolean;
  /** Index into `points` of the fixed start stop. */
  start: number;
  seed: number;
  restarts?: number;
  /** When present, solve with dwell times, windows and travel speed. */
  constraints?: {
    specs: StopSpec[];
    /** Metres per second. */
    speed: number;
    /** Departure in minutes since midnight. */
    startTime: number;
  };
}

export type SolveResponse =
  | { id: number; ok: true; order: number[]; length: number; schedule?: Schedule }
  | { id: number; ok: false; error: string };

/** Pure request handler shared by the Web Worker and the tests. */
export function handleSolve(req: SolveRequest): SolveResponse {
  try {
    if (req.points.length === 0) return { id: req.id, ok: true, order: [], length: 0 };
    if (!Number.isInteger(req.start) || req.start < 0 || req.start >= req.points.length)
      throw new RangeError(`start ${req.start} out of range`);
    const matrix = distanceMatrix(req.points);
    if (req.constraints) {
      const { specs, speed, startTime } = req.constraints;
      if (specs.length !== req.points.length)
        throw new RangeError("constraints.specs must have one entry per point");
      if (!(speed > 0)) throw new RangeError("speed must be positive");
      const sol = solveScheduled(matrix, specs, {
        closed: req.closed,
        start: req.start,
        seed: req.seed,
        restarts: req.restarts,
        speed,
        startTime,
      });
      return {
        id: req.id,
        ok: true,
        order: sol.order,
        length: sol.length,
        schedule: sol.schedule,
      };
    }
    const sol = solve(matrix, {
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
