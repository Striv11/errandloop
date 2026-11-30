import type { LatLng } from "../solver/geo";

export const TILE_SIZE = 256;
export const MAX_LAT = 85.0511287798;
export const MIN_ZOOM = 2;
export const MAX_ZOOM = 19;

export interface Point {
  x: number;
  y: number;
}

/** Side length in pixels of the whole world at a (possibly fractional) zoom. */
export function worldSize(zoom: number): number {
  return TILE_SIZE * 2 ** zoom;
}

/** Web-Mercator projection of a coordinate to world pixels at `zoom`. */
export function project(p: LatLng, zoom: number): Point {
  const lat = Math.max(-MAX_LAT, Math.min(MAX_LAT, p.lat));
  const s = worldSize(zoom);
  const sin = Math.sin((lat * Math.PI) / 180);
  return {
    x: ((p.lng + 180) / 360) * s,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * s,
  };
}

/** Inverse of {@link project}. */
export function unproject(p: Point, zoom: number): LatLng {
  const s = worldSize(zoom);
  const n = Math.PI - (2 * Math.PI * p.y) / s;
  return {
    lat: (Math.atan(Math.sinh(n)) * 180) / Math.PI,
    lng: (p.x / s) * 360 - 180,
  };
}

export function clampZoom(z: number): number {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));
}

export interface TileRef {
  /** Tile column wrapped into [0, 2^z). */
  x: number;
  y: number;
  z: number;
  /** Screen position of the tile's top-left corner, in CSS pixels. */
  left: number;
  top: number;
  size: number;
}

export interface Viewport {
  center: LatLng;
  zoom: number;
  width: number;
  height: number;
}

/** Tiles needed to cover the viewport. The integer zoom level is used, scaled to the fractional zoom. */
export function visibleTiles(v: Viewport): TileRef[] {
  const tz = Math.round(v.zoom);
  const scale = 2 ** (v.zoom - tz);
  const size = TILE_SIZE * scale;
  const c = project(v.center, tz);
  const cx = c.x * scale;
  const cy = c.y * scale;
  const originX = cx - v.width / 2;
  const originY = cy - v.height / 2;
  const n = 2 ** tz;
  const x0 = Math.floor(originX / size);
  const x1 = Math.floor((originX + v.width) / size);
  const y0 = Math.max(0, Math.floor(originY / size));
  const y1 = Math.min(n - 1, Math.floor((originY + v.height) / size));
  const out: TileRef[] = [];
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      out.push({
        x: ((tx % n) + n) % n,
        y: ty,
        z: tz,
        left: tx * size - originX,
        top: ty * size - originY,
        size,
      });
    }
  }
  return out;
}

/** Convert a screen point (relative to the viewport's top-left) to a coordinate. */
export function screenToLatLng(v: Viewport, p: Point): LatLng {
  const c = project(v.center, v.zoom);
  return unproject({ x: c.x + p.x - v.width / 2, y: c.y + p.y - v.height / 2 }, v.zoom);
}

/** Convert a coordinate to a screen point relative to the viewport's top-left. */
export function latLngToScreen(v: Viewport, ll: LatLng): Point {
  const c = project(v.center, v.zoom);
  const p = project(ll, v.zoom);
  return { x: p.x - c.x + v.width / 2, y: p.y - c.y + v.height / 2 };
}

/** New viewport at `zoom` that keeps the coordinate under screen point `at` fixed. */
export function zoomAround(v: Viewport, at: Point, zoom: number): Viewport {
  const z = clampZoom(zoom);
  const anchor = screenToLatLng(v, at);
  const a = project(anchor, z);
  const center = unproject(
    { x: a.x - at.x + v.width / 2, y: a.y - at.y + v.height / 2 },
    z,
  );
  return { ...v, zoom: z, center };
}

/** New viewport panned by a screen-space delta (dragging right moves the map right). */
export function panBy(v: Viewport, dx: number, dy: number): Viewport {
  const c = project(v.center, v.zoom);
  const center = unproject({ x: c.x - dx, y: c.y - dy }, v.zoom);
  return { ...v, center: { lat: center.lat, lng: wrapLng(center.lng) } };
}

export function wrapLng(lng: number): number {
  return ((((lng + 180) % 360) + 360) % 360) - 180;
}
