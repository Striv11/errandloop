import { describe, expect, it } from "vitest";
import {
  distanceMatrix,
  haversine,
  heldKarp,
  nearestNeighbor,
  orOpt,
  rng,
  solve,
  tourLength,
  twoOpt,
  type LatLng,
} from "../src/solver";

function randomPoints(n: number, seed: number): LatLng[] {
  const r = rng(seed);
  return Array.from({ length: n }, () => ({ lat: 48 + r() * 0.1, lng: 11 + r() * 0.1 }));
}

describe("haversine", () => {
  it("is zero for identical points and symmetric", () => {
    const a = { lat: 52.52, lng: 13.405 };
    const b = { lat: 48.137, lng: 11.575 };
    expect(haversine(a, a)).toBe(0);
    expect(haversine(a, b)).toBeCloseTo(haversine(b, a), 6);
  });
  it("matches a known distance (Berlin-Munich ~504 km)", () => {
    const d = haversine({ lat: 52.52, lng: 13.405 }, { lat: 48.137, lng: 11.575 });
    expect(d / 1000).toBeGreaterThan(500);
    expect(d / 1000).toBeLessThan(508);
  });
});

describe("construction and validity", () => {
  it("nearest neighbour visits every stop once from the start", () => {
    const m = distanceMatrix(randomPoints(30, 3));
    const o = nearestNeighbor(m, 4);
    expect(o[0]).toBe(4);
    expect([...o].sort((a, b) => a - b)).toEqual(Array.from({ length: 30 }, (_, i) => i));
  });
});

describe("local search", () => {
  for (const closed of [true, false]) {
    it(`2-opt and or-opt never lengthen a ${closed ? "closed" : "open"} route`, () => {
      const m = distanceMatrix(randomPoints(40, 7));
      const o = nearestNeighbor(m);
      const base = tourLength(m, o, { closed });
      const a = twoOpt(m, [...o], { closed });
      const b = orOpt(m, [...a], { closed });
      expect(tourLength(m, a, { closed })).toBeLessThanOrEqual(base + 1e-6);
      expect(tourLength(m, b, { closed })).toBeLessThanOrEqual(
        tourLength(m, a, { closed }) + 1e-6,
      );
      expect(b[0]).toBe(0);
      expect(new Set(b).size).toBe(40);
    });
  }
});

describe("solve vs exact optimum", () => {
  for (const closed of [true, false]) {
    it(`is within 5% of Held-Karp on 20 random 9-stop instances (${closed ? "closed" : "open"})`, () => {
      for (let s = 1; s <= 20; s++) {
        const m = distanceMatrix(randomPoints(9, s));
        const opt = heldKarp(m, { closed });
        const got = solve(m, { closed, seed: s });
        expect(got.length).toBeLessThanOrEqual(opt.length * 1.05 + 1e-6);
        expect(got.length).toBeGreaterThanOrEqual(opt.length - 1e-6);
      }
    });
  }
  it("heldKarp matches brute force on a 4-stop square", () => {
    const m = distanceMatrix([
      { lat: 0, lng: 0 },
      { lat: 0, lng: 0.01 },
      { lat: 0.01, lng: 0.01 },
      { lat: 0.01, lng: 0 },
    ]);
    const hk = heldKarp(m, { closed: true });
    expect(hk.length).toBeCloseTo(
      4 * haversine({ lat: 0, lng: 0 }, { lat: 0, lng: 0.01 }),
      3,
    );
  });
  it("is deterministic for a given seed", () => {
    const m = distanceMatrix(randomPoints(25, 11));
    expect(solve(m, { closed: true, seed: 5 })).toEqual(
      solve(m, { closed: true, seed: 5 }),
    );
  });
  it("handles degenerate sizes", () => {
    for (const n of [1, 2, 3]) {
      const m = distanceMatrix(randomPoints(n, 2));
      expect(solve(m, { closed: true }).order.length).toBe(n);
    }
  });
});

describe("scale", () => {
  it("solves 200 stops in under a second and beats nearest neighbour", () => {
    const rand = rng(42);
    const pts = Array.from({ length: 200 }, () => ({
      lat: 12.9 + rand() * 0.2,
      lng: 77.5 + rand() * 0.2,
    }));
    const m = distanceMatrix(pts);
    const t0 = performance.now();
    const s = solve(m, { closed: true, seed: 1 });
    expect(performance.now() - t0).toBeLessThan(1000);
    expect(new Set(s.order).size).toBe(200);
    expect(s.order[0]).toBe(0);
    const nn = tourLength(m, nearestNeighbor(m, 0), { closed: true });
    expect(s.length).toBeLessThan(nn);
  });
});
