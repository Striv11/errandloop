import {
  type Point,
  type Viewport,
  clampZoom,
  latLngToScreen,
  panBy,
  screenToLatLng,
  visibleTiles,
  zoomAround,
} from "./projection";
import type { LatLng } from "../solver/geo";
import type { Stop } from "./stops";
import { PALETTES, type MapPalette, type Theme } from "../ui/theme";

const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const DRAG_THRESHOLD = 4;

export interface MapViewOptions {
  onAdd: (p: LatLng) => void;
}

/** Dependency-free slippy map drawn on a canvas using public OSM tiles. */
export class MapView {
  private ctx: CanvasRenderingContext2D;
  private view: Viewport;
  /** Called when a tile fails to load (offline, blocked); the route still works. */
  onTileError: (() => void) | undefined;
  private tiles = new Map<string, HTMLImageElement | "pending">();
  private stops: readonly Stop[] = [];
  private route: readonly number[] = [];
  private raf = 0;
  private palette: MapPalette = PALETTES.light;

  constructor(
    private canvas: HTMLCanvasElement,
    private opts: MapViewOptions,
  ) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("2D canvas is not available");
    this.ctx = ctx;
    this.view = { center: { lat: 20, lng: 0 }, zoom: 2, width: 1, height: 1 };
    this.bind();
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
  }

  setCenter(center: LatLng, zoom: number): void {
    this.view = { ...this.view, center, zoom: clampZoom(zoom) };
    this.invalidate();
  }

  get center(): LatLng {
    return this.view.center;
  }

  setTheme(theme: Theme): void {
    this.palette = PALETTES[theme];
    this.invalidate();
  }

  setStops(stops: readonly Stop[], route: readonly number[] = []): void {
    this.stops = stops;
    this.route = route;
    this.invalidate();
  }

  private resize(): void {
    const dpr = window.devicePixelRatio || 1;
    const w = this.canvas.clientWidth || 1;
    const h = this.canvas.clientHeight || 1;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.view = { ...this.view, width: w, height: h };
    this.invalidate();
  }

  private invalidate(): void {
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      this.draw();
    });
  }

  private bind(): void {
    const c = this.canvas;
    let down: Point | null = null;
    let last: Point = { x: 0, y: 0 };
    let moved = false;
    const pos = (e: MouseEvent): Point => {
      const r = c.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    c.addEventListener("pointerdown", (e) => {
      down = last = pos(e);
      moved = false;
      c.setPointerCapture(e.pointerId);
    });
    c.addEventListener("pointermove", (e) => {
      if (!down) return;
      const p = pos(e);
      if (Math.hypot(p.x - down.x, p.y - down.y) > DRAG_THRESHOLD) moved = true;
      if (moved) {
        this.view = panBy(this.view, p.x - last.x, p.y - last.y);
        this.invalidate();
      }
      last = p;
    });
    c.addEventListener("pointerup", (e) => {
      if (down && !moved) this.opts.onAdd(screenToLatLng(this.view, pos(e)));
      down = null;
    });
    c.addEventListener("pointercancel", () => (down = null));
    c.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        this.view = zoomAround(this.view, pos(e), this.view.zoom - e.deltaY / 300);
        this.invalidate();
      },
      { passive: false },
    );
    c.addEventListener("dblclick", (e) => {
      this.view = zoomAround(this.view, pos(e), this.view.zoom + 1);
      this.invalidate();
    });
  }

  private tile(z: number, x: number, y: number): HTMLImageElement | null {
    const key = `${z}/${x}/${y}`;
    const hit = this.tiles.get(key);
    if (hit && hit !== "pending") return hit;
    if (!hit) {
      this.tiles.set(key, "pending");
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        this.tiles.set(key, img);
        this.invalidate();
      };
      img.onerror = () => {
        this.tiles.delete(key);
        this.onTileError?.();
      };
      img.src = TILE_URL.replace("{z}", `${z}`)
        .replace("{x}", `${x}`)
        .replace("{y}", `${y}`);
      if (this.tiles.size > 400) this.tiles.delete(this.tiles.keys().next().value!);
    }
    return null;
  }

  private draw(): void {
    const { ctx, view } = this;
    const dpr = this.canvas.width / view.width;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = this.palette.background;
    ctx.fillRect(0, 0, view.width, view.height);
    ctx.globalAlpha = this.palette.tileAlpha;
    for (const t of visibleTiles(view)) {
      const img = this.tile(t.z, t.x, t.y);
      if (img) ctx.drawImage(img, t.left, t.top, t.size + 0.5, t.size + 0.5);
    }
    ctx.globalAlpha = 1;
    if (this.route.length > 1) {
      ctx.beginPath();
      this.route.forEach((idx, k) => {
        const s = this.stops[idx];
        if (!s) return;
        const p = latLngToScreen(view, s);
        if (k === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.strokeStyle = this.palette.route;
      ctx.lineWidth = 3;
      ctx.lineJoin = "round";
      ctx.stroke();
    }
    ctx.font = "bold 12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    // Number stops by visiting order when a route is set, else by list position.
    const rank = new Map<number, number>();
    for (const idx of this.route) if (!rank.has(idx)) rank.set(idx, rank.size + 1);
    this.stops.forEach((s, i) => {
      const p = latLngToScreen(view, s);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
      ctx.fillStyle = this.palette.stop;
      ctx.fill();
      ctx.strokeStyle = this.palette.stopRing;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = this.palette.stopText;
      ctx.fillText(String(rank.get(i) ?? i + 1), p.x, p.y + 0.5);
    });
    ctx.fillStyle = this.palette.attribution;
    ctx.font = "10px system-ui, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText("© OpenStreetMap contributors", view.width - 6, view.height - 8);
  }
}
