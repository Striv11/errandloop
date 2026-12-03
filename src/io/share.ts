import type { Stop } from "../map/stops";
import type { TravelMode } from "../solver/schedule";

export interface Plan {
  closed: boolean;
  mode: TravelMode;
  /** Minutes since midnight. */
  leave: number;
  stops: Omit<Stop, "id">[];
}

const PREFIX = "#plan=";
const MAX_STOPS = 500;

function toBase64Url(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(s: string): string {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder("utf-8", { fatal: true }).decode(
    Uint8Array.from(bin, (c) => c.charCodeAt(0)),
  );
}

const round = (x: number): number => Math.round(x * 1e6) / 1e6;

/** Encode a plan as a URL hash such as `#plan=...`. Coordinates keep 6 decimals. */
export function encodePlan(plan: Plan): string {
  const compact = {
    c: plan.closed ? 1 : 0,
    m: plan.mode === "walk" ? "w" : "d",
    t: plan.leave,
    s: plan.stops.map((s) => [
      round(s.lat),
      round(s.lng),
      s.label,
      s.dwell,
      s.open ?? null,
      s.close ?? null,
    ]),
  };
  return PREFIX + toBase64Url(JSON.stringify(compact));
}

const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const isOptTime = (x: unknown): x is number | null => x === null || (isNum(x) && x >= 0);

/** Decode a hash produced by `encodePlan`; returns `null` for anything malformed. */
export function decodePlan(hash: string): Plan | null {
  if (!hash.startsWith(PREFIX)) return null;
  try {
    const raw: unknown = JSON.parse(fromBase64Url(hash.slice(PREFIX.length)));
    if (typeof raw !== "object" || raw === null) return null;
    const r = raw as Record<string, unknown>;
    if (!Array.isArray(r.s) || r.s.length > MAX_STOPS || !isNum(r.t)) return null;
    if (r.m !== "w" && r.m !== "d") return null;
    const stops: Plan["stops"] = [];
    for (const e of r.s as unknown[]) {
      if (!Array.isArray(e) || e.length !== 6) return null;
      const [lat, lng, label, dwell, open, close] = e as unknown[];
      if (!isNum(lat) || !isNum(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180)
        return null;
      if (typeof label !== "string" || !isNum(dwell) || dwell < 0) return null;
      if (!isOptTime(open) || !isOptTime(close)) return null;
      stops.push({
        lat,
        lng,
        label,
        dwell,
        ...(open === null ? {} : { open }),
        ...(close === null ? {} : { close }),
      });
    }
    return { closed: r.c === 1, mode: r.m === "w" ? "walk" : "drive", leave: r.t, stops };
  } catch {
    return null;
  }
}
