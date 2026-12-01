import { describe, expect, it } from "vitest";
import {
  latLngToScreen,
  panBy,
  project,
  screenToLatLng,
  unproject,
  visibleTiles,
  worldSize,
  zoomAround,
  type Viewport,
} from "../src/map/projection";
import { StopList } from "../src/map/stops";

const view: Viewport = {
  center: { lat: 12.97, lng: 77.59 },
  zoom: 12,
  width: 800,
  height: 600,
};

describe("web mercator", () => {
  it("projects known points", () => {
    expect(project({ lat: 0, lng: 0 }, 0)).toEqual({ x: 128, y: 128 });
    expect(project({ lat: 0, lng: -180 }, 3).x).toBe(0);
    expect(worldSize(3)).toBe(2048);
  });
  it("round-trips through unproject", () => {
    for (const z of [2, 7.5, 15]) {
      const p = { lat: -33.86, lng: 151.21 };
      const r = unproject(project(p, z), z);
      expect(r.lat).toBeCloseTo(p.lat, 6);
      expect(r.lng).toBeCloseTo(p.lng, 6);
    }
  });
  it("clamps latitudes beyond the Mercator limit", () => {
    expect(project({ lat: 90, lng: 0 }, 2).y).toBeCloseTo(0, 3);
  });
});

describe("viewport math", () => {
  it("puts the center at the screen middle", () => {
    const p = latLngToScreen(view, view.center);
    expect(p.x).toBeCloseTo(400);
    expect(p.y).toBeCloseTo(300);
  });
  it("screen <-> latlng round-trips", () => {
    const ll = screenToLatLng(view, { x: 123, y: 456 });
    const s = latLngToScreen(view, ll);
    expect(s.x).toBeCloseTo(123, 6);
    expect(s.y).toBeCloseTo(456, 6);
  });
  it("zoomAround keeps the anchor fixed", () => {
    const at = { x: 650, y: 100 };
    const before = screenToLatLng(view, at);
    const z = zoomAround(view, at, 14.3);
    const after = screenToLatLng(z, at);
    expect(after.lat).toBeCloseTo(before.lat, 6);
    expect(after.lng).toBeCloseTo(before.lng, 6);
  });
  it("clamps zoom", () => {
    expect(zoomAround(view, { x: 0, y: 0 }, 99).zoom).toBe(19);
    expect(zoomAround(view, { x: 0, y: 0 }, -5).zoom).toBe(2);
  });
  it("panBy moves the map with the drag", () => {
    const p = panBy(view, 100, 0);
    expect(p.center.lng).toBeLessThan(view.center.lng);
    expect(latLngToScreen(p, view.center).x).toBeCloseTo(500, 6);
  });
});

describe("visibleTiles", () => {
  it("covers the viewport with correct tile ids", () => {
    const tiles = visibleTiles({
      center: { lat: 0, lng: 0 },
      zoom: 1,
      width: 256,
      height: 256,
    });
    const ids = tiles.map((t) => `${t.z}/${t.x}/${t.y}`).sort();
    expect(ids).toEqual(["1/0/0", "1/0/1", "1/1/0", "1/1/1"]);
    const t = tiles.find((t) => t.x === 0 && t.y === 0)!;
    expect(t.left).toBeCloseTo(-128);
    expect(t.top).toBeCloseTo(-128);
  });
  it("wraps columns across the antimeridian and stays in range", () => {
    const tiles = visibleTiles({
      center: { lat: 0, lng: 179.9 },
      zoom: 3,
      width: 800,
      height: 400,
    });
    expect(tiles.every((t) => t.x >= 0 && t.x < 8 && t.y >= 0 && t.y < 8)).toBe(true);
    expect(tiles.some((t) => t.x === 7)).toBe(true);
    expect(tiles.some((t) => t.x === 0)).toBe(true);
  });
  it("scales tiles for fractional zoom and covers every pixel", () => {
    const v = { ...view, zoom: 12.4 };
    const tiles = visibleTiles(v);
    expect(tiles.every((t) => t.z === 12)).toBe(true);
    const minL = Math.min(...tiles.map((t) => t.left));
    const maxR = Math.max(...tiles.map((t) => t.left + t.size));
    expect(minL).toBeLessThanOrEqual(0);
    expect(maxR).toBeGreaterThanOrEqual(v.width);
  });
});

describe("StopList", () => {
  const p = { lat: 1, lng: 2 };
  it("adds with stable ids and default labels", () => {
    const l = new StopList();
    const a = l.add(p);
    const b = l.add(p, "Bank");
    l.remove(a.id);
    const c = l.add(p);
    expect([a.id, b.id, c.id]).toEqual([1, 2, 3]);
    expect(l.stops.map((s) => s.label)).toEqual(["Bank", "Stop 3"]);
  });
  it("reorders with clamping and reports no-ops", () => {
    const l = new StopList();
    const [a, b, c] = [l.add(p), l.add(p), l.add(p)];
    expect(l.move(c!.id, -1)).toBe(true);
    expect(l.stops.map((s) => s.id)).toEqual([a!.id, c!.id, b!.id]);
    expect(l.move(a!.id, -1)).toBe(false);
    expect(l.move(99, 1)).toBe(false);
    expect(l.move(a!.id, 10)).toBe(true);
    expect(l.stops[2]!.id).toBe(a!.id);
  });
  it("remove reports whether anything changed", () => {
    const l = new StopList();
    const a = l.add(p);
    expect(l.remove(a.id)).toBe(true);
    expect(l.remove(a.id)).toBe(false);
  });
});

describe("StopList.update", () => {
  it("patches dwell and windows, and rejects negative dwell", () => {
    const l = new StopList();
    const s = l.add({ lat: 1, lng: 2 });
    expect(s.dwell).toBe(0);
    expect(l.update(s.id, { dwell: 15, open: 600, close: 700 })).toBe(true);
    expect(l.stops[0]).toMatchObject({ dwell: 15, open: 600, close: 700 });
    expect(l.update(s.id, { open: undefined })).toBe(true);
    expect(l.stops[0]!.open).toBeUndefined();
    expect(l.update(s.id, { dwell: -1 })).toBe(false);
    expect(l.update(999, { dwell: 1 })).toBe(false);
    expect(l.stops[0]!.dwell).toBe(15);
  });
});
