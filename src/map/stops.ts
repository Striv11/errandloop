import type { LatLng } from "../solver/geo";

export interface Stop extends LatLng {
  id: number;
  label: string;
  /** Minutes spent at the stop. */
  dwell: number;
  /** Opening/closing of the service window, minutes since midnight. */
  open?: number;
  close?: number;
}

export type StopPatch = Partial<Pick<Stop, "label" | "dwell" | "open" | "close">>;

/** Immutable stop list with stable ids. */
export class StopList {
  private items: Stop[] = [];
  private nextId = 1;

  get stops(): readonly Stop[] {
    return this.items;
  }

  add(p: LatLng, label?: string): Stop {
    const id = this.nextId++;
    const stop = { id, lat: p.lat, lng: p.lng, label: label ?? `Stop ${id}`, dwell: 0 };
    this.items = [...this.items, stop];
    return stop;
  }

  remove(id: number): boolean {
    const next = this.items.filter((s) => s.id !== id);
    const changed = next.length !== this.items.length;
    this.items = next;
    return changed;
  }

  /** Move the stop with `id` by `delta` positions (negative = earlier), clamped. */
  move(id: number, delta: number): boolean {
    const i = this.items.findIndex((s) => s.id === id);
    if (i < 0) return false;
    const j = Math.max(0, Math.min(this.items.length - 1, i + delta));
    if (j === i) return false;
    const next = [...this.items];
    const [s] = next.splice(i, 1);
    next.splice(j, 0, s!);
    this.items = next;
    return true;
  }

  /** Patch a stop's label, dwell or window; `undefined` clears open/close. */
  update(id: number, patch: StopPatch): boolean {
    const i = this.items.findIndex((s) => s.id === id);
    if (i < 0) return false;
    const next = { ...this.items[i]!, ...patch };
    if (!Number.isFinite(next.dwell) || next.dwell < 0) return false;
    this.items = this.items.map((s, k) => (k === i ? next : s));
    return true;
  }

  clear(): void {
    this.items = [];
  }
}
