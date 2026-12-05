import { parseGpx, type NamedPoint } from "./gpx";

export interface ImportResult {
  points: NamedPoint[];
  /** One message per skipped line/point. */
  errors: string[];
}

/** Upper bound on pasted/opened text, so a huge file cannot freeze the page. */
export const MAX_IMPORT_CHARS = 1_000_000;

function validPoint(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  );
}

/** Split a CSV line, honouring double-quoted fields. */
function splitCsv(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      out.push(cur.trim());
      cur = "";
    } else cur += c;
  }
  out.push(cur.trim());
  return out;
}

/**
 * Import stops from GPX, or from text with one "lat,lng[,label]" per line
 * (comma, semicolon, tab or space separated). A CSV header with `lat` and
 * `lng`/`lon` columns (plus optional `name`/`label`) is honoured.
 */
export function parseImport(text: string): ImportResult {
  if (text.length > MAX_IMPORT_CHARS)
    return {
      points: [],
      errors: [
        `Input is too large (${Math.round(text.length / 1000)} KB); the limit is ${MAX_IMPORT_CHARS / 1000} KB.`,
      ],
    };
  if (/<gpx[\s>]/i.test(text)) return parseGpx(text);
  const points: NamedPoint[] = [];
  const errors: string[] = [];
  let cols: { lat: number; lng: number; label: number } | undefined;
  const lines = text.split(/\r?\n/);
  lines.forEach((raw, n) => {
    const line = raw.trim();
    if (!line || line.startsWith("#")) return;
    let f = line.includes(",") ? splitCsv(line) : line.split(/[;\t ]+/);
    if (!line.includes(",") && line.includes(";"))
      f = line.split(";").map((x) => x.trim());
    if (!cols && f.some((x) => /^lat(itude)?$/i.test(x))) {
      const find = (re: RegExp) => f.findIndex((x) => re.test(x));
      cols = {
        lat: find(/^lat(itude)?$/i),
        lng: find(/^(lng|lon|long|longitude)$/i),
        label: find(/^(name|label|title)$/i),
      };
      if (cols.lng < 0) {
        errors.push(`Line ${n + 1}: header has a lat column but no lng/lon column`);
        cols = undefined;
      }
      return;
    }
    const [li, gi, ni] = cols ? [cols.lat, cols.lng, cols.label] : [0, 1, 2];
    const lat = Number(f[li]);
    const lng = Number(f[gi]);
    if (f[li] === undefined || f[gi] === undefined || !validPoint(lat, lng)) {
      errors.push(`Line ${n + 1}: expected "lat,lng" but got "${line.slice(0, 40)}"`);
      return;
    }
    // Headerless lines may have a free-text label spanning the remaining fields.
    const label = ni < 0 ? "" : (cols ? (f[ni] ?? "") : f.slice(ni).join(" ")).trim();
    points.push(label ? { lat, lng, label } : { lat, lng });
  });
  return { points, errors };
}
