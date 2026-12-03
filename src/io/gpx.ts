import type { LatLng } from "../solver/geo";

export interface NamedPoint extends LatLng {
  label?: string;
}

const escapeXml = (s: string): string =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const unescapeXml = (s: string): string =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&");

/** Export an ordered route as a GPX 1.1 document with one `<rte>`. */
export function toGpx(points: readonly NamedPoint[], name = "errandloop route"): string {
  const pts = points
    .map(
      (p, i) =>
        `    <rtept lat="${p.lat}" lon="${p.lng}"><name>${escapeXml(p.label ?? `Stop ${i + 1}`)}</name></rtept>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="errandloop" xmlns="http://www.topografix.com/GPX/1/1">
  <rte>
    <name>${escapeXml(name)}</name>
${pts}
  </rte>
</gpx>
`;
}

function attr(tag: string, name: string): number | undefined {
  const m = new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`).exec(tag);
  return m ? Number(m[1]) : undefined;
}

/**
 * Parse waypoints (`wpt`) and route points (`rtept`) from GPX text. Track
 * points are ignored. Invalid coordinates are reported, not thrown.
 */
export function parseGpx(text: string): { points: NamedPoint[]; errors: string[] } {
  const points: NamedPoint[] = [];
  const errors: string[] = [];
  const re = /<(wpt|rtept)\b([^>]*?)(\/>|>([\s\S]*?)<\/\1>)/g;
  for (const m of text.matchAll(re)) {
    const lat = attr(m[2]!, "lat");
    const lng = attr(m[2]!, "lon");
    if (
      lat === undefined ||
      lng === undefined ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      Math.abs(lat) > 90 ||
      Math.abs(lng) > 180
    ) {
      errors.push(`Skipped <${m[1]}> with invalid coordinates`);
      continue;
    }
    const nm = /<name>([\s\S]*?)<\/name>/.exec(m[4] ?? "");
    const label = nm ? unescapeXml(nm[1]!.trim()) : undefined;
    points.push(label ? { lat, lng, label } : { lat, lng });
  }
  return { points, errors };
}
