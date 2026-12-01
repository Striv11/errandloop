import { describe, expect, it } from "vitest";
import { distanceMatrix, rng, tourLength, type LatLng } from "../src/solver";
import { schedule, SPEED_MPS, type StopSpec } from "../src/solver/schedule";
import { solveScheduled } from "../src/solver/constrained";

// Stops on a line along the equator, ~1.11 km apart per 0.01 degree.
const line = (...lngs: number[]): LatLng[] => lngs.map((lng) => ({ lat: 0, lng }));
const base = { closed: false, speed: SPEED_MPS.drive, startTime: 9 * 60 };

describe("schedule", () => {
  it("adds travel time and dwell", () => {
    const m = distanceMatrix(line(0, 0.01, 0.02));
    const specs: StopSpec[] = [{ dwell: 5 }, { dwell: 10 }, { dwell: 0 }];
    const s = schedule(m, [0, 1, 2], specs, base);
    const leg = m.d[1]! / SPEED_MPS.drive / 60;
    expect(s.arrive[1]).toBeCloseTo(9 * 60 + 5 + leg, 6);
    expect(s.depart[1]).toBeCloseTo(9 * 60 + 5 + leg + 10, 6);
    expect(s.totalLate).toBe(0);
  });

  it("waits for opening and flags lateness", () => {
    const m = distanceMatrix(line(0, 0.01, 0.02));
    const specs: StopSpec[] = [
      { dwell: 0 },
      { dwell: 0, open: 10 * 60 },
      { dwell: 0, close: 9 * 60 },
    ];
    const s = schedule(m, [0, 1, 2], specs, base);
    expect(s.begin[1]).toBe(10 * 60);
    expect(s.late[2]).toBeGreaterThan(60);
    expect(s.totalLate).toBe(s.late[2]);
  });

  it("includes the return leg only for closed routes", () => {
    const m = distanceMatrix(line(0, 0.01, 0.02));
    const specs: StopSpec[] = [{ dwell: 0 }, { dwell: 0 }, { dwell: 0 }];
    const open = schedule(m, [0, 1, 2], specs, base);
    const closed = schedule(m, [0, 1, 2], specs, { ...base, closed: true });
    expect(closed.finish).toBeGreaterThan(open.finish);
  });

  it("walking is slower than driving", () => {
    const m = distanceMatrix(line(0, 0.05));
    const specs: StopSpec[] = [{ dwell: 0 }, { dwell: 0 }];
    const w = schedule(m, [0, 1], specs, { ...base, speed: SPEED_MPS.walk });
    const d = schedule(m, [0, 1], specs, base);
    expect(w.finish).toBeGreaterThan(d.finish);
  });
});

function permutations(items: number[]): number[][] {
  if (items.length <= 1) return [items];
  return items.flatMap((x, i) =>
    permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((p) => [x, ...p]),
  );
}

describe("solveScheduled", () => {
  it("matches plain distance when there are no windows", () => {
    const pts = line(0, 0.03, 0.01, 0.02);
    const m = distanceMatrix(pts);
    const specs = pts.map(() => ({ dwell: 5 }));
    const sol = solveScheduled(m, specs, base);
    expect(sol.order).toEqual([0, 2, 3, 1]);
    expect(sol.schedule.totalLate).toBe(0);
  });

  it("a closing window forces the far stop first", () => {
    // Start at 0; stop 1 is near, stop 2 is far. Shortest path visits 1 then 2,
    // but stop 2 closes too early to be reached after a long dwell at stop 1.
    const m = distanceMatrix(line(0, 0.01, 0.05));
    const specs: StopSpec[] = [
      { dwell: 0 },
      { dwell: 60 },
      { dwell: 0, close: 9 * 60 + 15 },
    ];
    const sol = solveScheduled(m, specs, base);
    expect(sol.order).toEqual([0, 2, 1]);
    expect(sol.schedule.totalLate).toBe(0);
    // Unconstrained, the nearest-first order wins.
    const free = solveScheduled(m, [{ dwell: 0 }, { dwell: 60 }, { dwell: 0 }], base);
    expect(free.order).toEqual([0, 1, 2]);
  });

  it("an opening window makes the solver visit a stop later", () => {
    // Stop 1 is near but only opens at 10:00; stop 2 is far and closes at 9:30.
    // Going 1 -> 2 would wait at stop 1 and reach stop 2 late.
    const m = distanceMatrix(line(0, 0.01, 0.05));
    const specs: StopSpec[] = [
      { dwell: 0 },
      { dwell: 0, open: 10 * 60, close: 10 * 60 + 30 },
      { dwell: 0, close: 9 * 60 + 30 },
    ];
    const sol = solveScheduled(m, specs, base);
    expect(sol.order).toEqual([0, 2, 1]);
    expect(sol.schedule.totalLate).toBe(0);
    expect(sol.schedule.begin[2]).toBe(10 * 60);
  });

  it("is deterministic by seed", () => {
    const pts = Array.from({ length: 9 }, (_, i) => ({
      lat: 12.9 + ((i * 7919) % 100) / 1000,
      lng: 77.5 + ((i * 104729) % 100) / 1000,
    }));
    const m = distanceMatrix(pts);
    const specs = pts.map((_, i) => ({
      dwell: 10,
      close: i % 3 === 0 ? 9 * 60 + 40 : undefined,
    }));
    const a = solveScheduled(m, specs, { ...base, seed: 7 });
    const b = solveScheduled(m, specs, { ...base, seed: 7 });
    expect(a).toEqual(b);
  });

  it("is close to the brute-force optimum on random constrained instances", () => {
    const rand = rng(42);
    for (let trial = 0; trial < 15; trial++) {
      const n = 7;
      const pts = Array.from({ length: n }, () => ({
        lat: 12.9 + rand() * 0.1,
        lng: 77.5 + rand() * 0.1,
      }));
      const m = distanceMatrix(pts);
      const specs: StopSpec[] = pts.map((_, i) => ({
        dwell: Math.floor(rand() * 20),
        close: i > 0 && rand() < 0.4 ? 9 * 60 + 20 + rand() * 90 : undefined,
      }));
      const opts = { ...base, closed: trial % 2 === 0 };
      const cost = (o: number[]) =>
        tourLength(m, o, opts) + 100_000 * schedule(m, o, specs, opts).totalLate;
      const optimum = Math.min(
        ...permutations([1, 2, 3, 4, 5, 6]).map((p) => cost([0, ...p])),
      );
      const sol = solveScheduled(m, specs, { ...opts, restarts: 12 });
      expect(sol.cost).toBeLessThanOrEqual(optimum * 1.05 + 1e-6);
      expect([...sol.order].sort()).toEqual([0, 1, 2, 3, 4, 5, 6]);
      expect(sol.order[0]).toBe(0);
    }
  });
});

describe("time helpers", () => {
  it("round-trips HH:MM and rejects junk", async () => {
    const { parseTime, formatTime } = await import("../src/solver/schedule");
    expect(parseTime("09:05")).toBe(545);
    expect(formatTime(545)).toBe("09:05");
    expect(formatTime(24 * 60 + 5)).toBe("00:05");
    for (const bad of ["", "9", "24:00", "10:75", "ab:cd"])
      expect(parseTime(bad)).toBeUndefined();
  });
});
