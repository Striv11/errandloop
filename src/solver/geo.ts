export interface LatLng {
  lat: number;
  lng: number;
}

const EARTH_RADIUS_M = 6_371_008.8;

/** Great-circle distance in metres. */
export function haversine(a: LatLng, b: LatLng): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Symmetric n x n distance matrix, flattened row-major. */
export interface Matrix {
  n: number;
  d: Float64Array;
}

export function distanceMatrix(points: readonly LatLng[]): Matrix {
  const n = points.length;
  const d = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const v = haversine(points[i]!, points[j]!);
      d[i * n + j] = v;
      d[j * n + i] = v;
    }
  }
  return { n, d };
}

export function dist(m: Matrix, i: number, j: number): number {
  return m.d[i * m.n + j]!;
}
