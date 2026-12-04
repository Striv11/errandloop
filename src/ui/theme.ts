export type ThemePref = "system" | "light" | "dark";
export type Theme = "light" | "dark";

const ORDER: readonly ThemePref[] = ["system", "light", "dark"];

/** Parse a stored preference, falling back to following the system. */
export function parseThemePref(raw: string | null | undefined): ThemePref {
  return ORDER.find((p) => p === raw) ?? "system";
}

/** Cycle system -> light -> dark -> system. */
export function nextThemePref(pref: ThemePref): ThemePref {
  return ORDER[(ORDER.indexOf(pref) + 1) % ORDER.length]!;
}

/** The theme actually applied for a preference and the OS setting. */
export function resolveTheme(pref: ThemePref, systemDark: boolean): Theme {
  return pref === "system" ? (systemDark ? "dark" : "light") : pref;
}

/** Colours used by the canvas map, which cannot read CSS variables directly. */
export interface MapPalette {
  background: string;
  route: string;
  stop: string;
  stopRing: string;
  stopText: string;
  attribution: string;
  /** Tiles are dimmed in dark mode so the route stays prominent. */
  tileAlpha: number;
}

export const PALETTES: Record<Theme, MapPalette> = {
  light: {
    background: "#e8e4dc",
    route: "#2563eb",
    stop: "#dc2626",
    stopRing: "#ffffff",
    stopText: "#ffffff",
    attribution: "rgba(255,255,255,.8)",
    tileAlpha: 1,
  },
  dark: {
    background: "#1c1f24",
    route: "#60a5fa",
    stop: "#f87171",
    stopRing: "#111827",
    stopText: "#111827",
    attribution: "rgba(17,24,39,.8)",
    tileAlpha: 0.7,
  },
};
