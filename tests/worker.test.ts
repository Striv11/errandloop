import { describe, expect, it } from "vitest";
import { distanceMatrix, solve, type LatLng } from "../src/solver";
import {
  handleSolve,
  type SolveRequest,
  type SolveResponse,
} from "../src/solver/protocol";
import { SolverClient, type WorkerLike } from "../src/solver/client";

const pts: LatLng[] = Array.from({ length: 12 }, (_, i) => ({
  lat: 12.9 + ((i * 7919) % 100) / 1000,
  lng: 77.5 + ((i * 104729) % 100) / 1000,
}));

/** Fake worker that answers via handleSolve, with manual flush control. */
class FakeWorker implements WorkerLike {
  queue: SolveRequest[] = [];
  private onMsg: ((ev: { data: SolveResponse }) => void) | null = null;
  private onErr: ((ev: { message?: string }) => void) | null = null;
  terminated = false;
  postMessage(m: SolveRequest) {
    this.queue.push(m);
  }
  addEventListener(type: "message" | "error", fn: never) {
    if (type === "message") this.onMsg = fn;
    else this.onErr = fn;
  }
  terminate() {
    this.terminated = true;
  }
  flush() {
    for (const r of this.queue.splice(0)) this.onMsg!({ data: handleSolve(r) });
  }
  crash(message: string) {
    this.onErr!({ message });
  }
}

describe("handleSolve", () => {
  for (const closed of [true, false]) {
    it(`equals direct solve for the same seed (closed=${closed})`, () => {
      const direct = solve(distanceMatrix(pts), { closed, start: 3, seed: 42 });
      const res = handleSolve({ id: 1, points: pts, closed, start: 3, seed: 42 });
      expect(res).toEqual({
        id: 1,
        ok: true,
        order: direct.order,
        length: direct.length,
      });
    });
  }

  it("keeps the start first and visits every stop once", () => {
    const res = handleSolve({ id: 1, points: pts, closed: false, start: 5, seed: 1 });
    if (!res.ok) throw new Error(res.error);
    expect(res.order[0]).toBe(5);
    expect([...res.order].sort((a, b) => a - b)).toEqual(pts.map((_, i) => i));
  });

  it("handles empty and single-stop inputs", () => {
    expect(
      handleSolve({ id: 1, points: [], closed: true, start: 0, seed: 1 }),
    ).toMatchObject({
      ok: true,
      order: [],
    });
    expect(
      handleSolve({ id: 2, points: [pts[0]!], closed: true, start: 0, seed: 1 }),
    ).toMatchObject({ ok: true, order: [0], length: 0 });
  });

  it("reports an invalid start as an error response", () => {
    const res = handleSolve({ id: 1, points: pts, closed: true, start: 99, seed: 1 });
    expect(res).toMatchObject({ ok: false });
  });
});

describe("SolverClient", () => {
  it("resolves with the worker result", async () => {
    const w = new FakeWorker();
    const c = new SolverClient(w);
    const p = c.solve({ points: pts, closed: true, start: 0, seed: 7 });
    w.flush();
    const direct = solve(distanceMatrix(pts), { closed: true, start: 0, seed: 7 });
    expect(await p).toEqual({ order: direct.order, length: direct.length });
  });

  it("drops superseded requests (latest wins)", async () => {
    const w = new FakeWorker();
    const c = new SolverClient(w);
    const first = c.solve({ points: pts, closed: true, start: 0, seed: 1 });
    const second = c.solve({ points: pts.slice(0, 5), closed: true, start: 0, seed: 1 });
    w.flush();
    expect(await first).toBeNull();
    expect((await second)?.order).toHaveLength(5);
  });

  it("rejects pending solves on worker error and on dispose", async () => {
    const w = new FakeWorker();
    const c = new SolverClient(w);
    const p = c.solve({ points: pts, closed: true, start: 0, seed: 1 });
    w.crash("boom");
    await expect(p).rejects.toThrow("boom");
    const q = c.solve({ points: pts, closed: true, start: 0, seed: 1 });
    c.dispose();
    await expect(q).rejects.toThrow("disposed");
    expect(w.terminated).toBe(true);
  });

  it("rejects when the worker reports an error response", async () => {
    const w = new FakeWorker();
    const c = new SolverClient(w);
    const p = c.solve({ points: pts, closed: true, start: 99, seed: 1 });
    w.flush();
    await expect(p).rejects.toThrow("out of range");
  });
});

describe("handleSolve with constraints", () => {
  const specs = pts.map(() => ({ dwell: 5 }));
  const constraints = { specs, speed: 8.3, startTime: 540 };
  const req: SolveRequest = {
    id: 1,
    points: pts,
    closed: false,
    start: 0,
    seed: 3,
    constraints,
  };

  it("returns a schedule aligned with the order", () => {
    const res = handleSolve(req);
    if (!res.ok) throw new Error(res.error);
    expect(res.schedule?.arrive).toHaveLength(pts.length);
    expect(res.schedule?.arrive[0]).toBe(540);
    expect([...res.order].sort((a, b) => a - b)).toEqual(pts.map((_, i) => i));
  });

  it("rejects mismatched specs and bad speed", () => {
    const a = handleSolve({
      ...req,
      constraints: { ...constraints, specs: specs.slice(1) },
    });
    expect(a.ok).toBe(false);
    const b = handleSolve({ ...req, constraints: { ...constraints, speed: 0 } });
    expect(b.ok).toBe(false);
  });
});
