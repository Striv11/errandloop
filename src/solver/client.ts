import type { SolveRequest, SolveResponse } from "./protocol";
import type { Schedule } from "./schedule";

/** Minimal Worker surface, so tests can supply a fake. */
export interface WorkerLike {
  postMessage(msg: SolveRequest): void;
  addEventListener(type: "message", fn: (ev: { data: SolveResponse }) => void): void;
  addEventListener(type: "error", fn: (ev: { message?: string }) => void): void;
  terminate(): void;
}

export type SolveInput = Omit<SolveRequest, "id">;
export type SolveResult = { order: number[]; length: number; schedule?: Schedule };

/**
 * Latest-wins solver client: starting a new solve supersedes any in-flight one,
 * whose promise resolves to `null` (stale) instead of delivering an outdated route.
 */
export class SolverClient {
  private nextId = 1;
  private pending = new Map<
    number,
    { resolve: (r: SolveResult | null) => void; reject: (e: Error) => void }
  >();

  constructor(private worker: WorkerLike) {
    worker.addEventListener("message", (ev) => this.onMessage(ev.data));
    worker.addEventListener("error", (ev) =>
      this.failAll(new Error(ev.message ?? "worker error")),
    );
  }

  solve(input: SolveInput): Promise<SolveResult | null> {
    for (const [id, p] of this.pending) {
      p.resolve(null);
      this.pending.delete(id);
    }
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ ...input, id });
    });
  }

  dispose(): void {
    this.worker.terminate();
    this.failAll(new Error("solver disposed"));
  }

  private onMessage(res: SolveResponse): void {
    const p = this.pending.get(res.id);
    if (!p) return; // superseded
    this.pending.delete(res.id);
    if (res.ok)
      p.resolve({ order: res.order, length: res.length, schedule: res.schedule });
    else p.reject(new Error(res.error));
  }

  private failAll(e: Error): void {
    for (const [id, p] of this.pending) {
      p.reject(e);
      this.pending.delete(id);
    }
  }
}
