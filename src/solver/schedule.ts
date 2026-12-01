import { dist, type Matrix } from "./geo";
import type { RouteOptions } from "./tour";

/** Per-stop constraints. Times are minutes since midnight. */
export interface StopSpec {
  /** Minutes spent at the stop. */
  dwell: number;
  /** Earliest time service may begin; arriving sooner means waiting. */
  open?: number;
  /** Latest time service may begin; arriving later counts as lateness. */
  close?: number;
}

export type TravelMode = "walk" | "drive";

/** Average speeds in metres per second. */
export const SPEED_MPS: Record<TravelMode, number> = { walk: 1.4, drive: 8.3 };

export interface ScheduleOptions extends RouteOptions {
  /** Metres per second. */
  speed: number;
  /** Departure time in minutes since midnight. */
  startTime: number;
}

export interface Schedule {
  /** Arrival minute per position in the order. */
  arrive: number[];
  /** Minute service begins (after any wait) per position. */
  begin: number[];
  /** Minute the traveller leaves each position. */
  depart: number[];
  /** Minutes past `close` per position (0 when on time). */
  late: number[];
  totalLate: number;
  /** Time the route ends (back at the start when closed). */
  finish: number;
}

/** Simulate a visiting order: travel, wait for opening, dwell, record lateness. */
export function schedule(
  m: Matrix,
  order: readonly number[],
  specs: readonly StopSpec[],
  opts: ScheduleOptions,
): Schedule {
  const arrive: number[] = [];
  const begin: number[] = [];
  const depart: number[] = [];
  const late: number[] = [];
  let t = opts.startTime;
  let totalLate = 0;
  for (let k = 0; k < order.length; k++) {
    const stop = order[k]!;
    if (k > 0) t += dist(m, order[k - 1]!, stop) / opts.speed / 60;
    const spec = specs[stop] ?? { dwell: 0 };
    const b = Math.max(t, spec.open ?? -Infinity);
    const l = spec.close === undefined ? 0 : Math.max(0, t - spec.close);
    arrive.push(t);
    begin.push(b);
    late.push(l);
    totalLate += l;
    t = b + spec.dwell;
    depart.push(t);
  }
  let finish = t;
  if (opts.closed && order.length > 2) {
    finish += dist(m, order[order.length - 1]!, order[0]!) / opts.speed / 60;
  }
  return { arrive, begin, depart, late, totalLate, finish };
}

/** Parse "HH:MM" into minutes since midnight; empty or invalid input gives undefined. */
export function parseTime(text: string): number | undefined {
  const mt = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
  if (!mt) return undefined;
  const h = Number(mt[1]);
  const min = Number(mt[2]);
  return h < 24 && min < 60 ? h * 60 + min : undefined;
}

/** Format minutes since midnight as "HH:MM" (wraps past midnight, rounds to the minute). */
export function formatTime(minutes: number): string {
  const total = Math.round(minutes) % (24 * 60);
  const t = total < 0 ? total + 24 * 60 : total;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}
