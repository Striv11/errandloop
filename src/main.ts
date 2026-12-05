import { MapView } from "./map/view";
import { StopList } from "./map/stops";
import { parseImport } from "./io/importer";
import { toGpx } from "./io/gpx";
import { decodePlan, encodePlan } from "./io/share";
import { SolverClient } from "./solver/client";
import { SHORTCUTS, shortcutAction } from "./ui/shortcuts";
import { nextThemePref, parseThemePref, resolveTheme, type ThemePref } from "./ui/theme";
import {
  SPEED_MPS,
  formatTime,
  parseTime,
  type Schedule,
  type TravelMode,
} from "./solver/schedule";

const stops = new StopList();
const canvas = document.querySelector<HTMLCanvasElement>("#map")!;
const list = document.querySelector<HTMLOListElement>("#stops")!;
const empty = document.querySelector<HTMLElement>("#empty")!;

const closedBox = document.querySelector<HTMLInputElement>("#closed")!;
const modeSelect = document.querySelector<HTMLSelectElement>("#mode")!;
const leaveInput = document.querySelector<HTMLInputElement>("#leave")!;
/** Latest schedule keyed by stop id, for ETA display in the list. */
let lastOrder: number[] = [];
let etas = new Map<number, { arrive: number; begin: number; late: number }>();
const status = document.querySelector<HTMLElement>("#status")!;
const solver = new SolverClient(
  new Worker(new URL("./solver/worker.ts", import.meta.url), { type: "module" }),
);
const SEED = 1;

function setStatus(text: string, error = false): void {
  status.textContent = text;
  status.classList.toggle("error", error);
}

function fmtDistance(m: number): string {
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`;
}

/** Re-solve after every edit; the first stop is the fixed start. */
async function resolve(): Promise<void> {
  const current = stops.stops;
  if (current.length < 3) {
    map.setStops(
      current,
      current.map((_, i) => i),
    );
    lastOrder = current.map((_, i) => i);
    setStatus(current.length ? "Add more stops to optimise the route." : "");
    return;
  }
  setStatus("Solving…");
  try {
    const res = await solver.solve({
      points: current.map(({ lat, lng }) => ({ lat, lng })),
      closed: closedBox.checked,
      start: 0,
      seed: SEED,
      constraints: {
        specs: current.map((s) => ({ dwell: s.dwell, open: s.open, close: s.close })),
        speed: SPEED_MPS[modeSelect.value as TravelMode],
        startTime: parseTime(leaveInput.value) ?? 9 * 60,
      },
    });
    if (!res) return; // superseded by a newer edit
    const order = closedBox.checked ? [...res.order, res.order[0]!] : res.order;
    map.setStops(current, order);
    lastOrder = res.order;
    etas = scheduleByStop(current, res.order, res.schedule);
    const late = res.schedule?.totalLate ?? 0;
    const finish = res.schedule ? ` Done by ${formatTime(res.schedule.finish)}.` : "";
    const warn =
      late > 0.5 ? ` ${Math.round(late)} min of lateness could not be avoided.` : "";
    setStatus(
      `Route: ${fmtDistance(res.length)} through ${current.length} stops.${finish}${warn}`,
      late > 0.5,
    );
    paintEtas();
  } catch (e) {
    setStatus(`Could not solve: ${e instanceof Error ? e.message : e}`, true);
  }
}
closedBox.addEventListener("change", () => void resolve());
modeSelect.addEventListener("change", () => void resolve());
leaveInput.addEventListener("change", () => void resolve());

function scheduleByStop(
  current: readonly { id: number }[],
  order: number[],
  s: Schedule | undefined,
): typeof etas {
  const out: typeof etas = new Map();
  if (!s) return out;
  order.forEach((idx, k) =>
    out.set(current[idx]!.id, {
      arrive: s.arrive[k]!,
      begin: s.begin[k]!,
      late: s.late[k]!,
    }),
  );
  return out;
}

/** Fill in each list item's ETA line without rebuilding the inputs. */
function paintEtas(): void {
  for (const li of list.children) {
    const el = li.querySelector<HTMLElement>(".eta");
    const e = etas.get(Number((li as HTMLElement).dataset.id));
    if (!el) continue;
    el.classList.toggle("late", !!e && e.late > 0.5);
    el.textContent = !e
      ? ""
      : e.late > 0.5
        ? `Arrive ${formatTime(e.arrive)}, ${Math.round(e.late)} min late`
        : e.begin - e.arrive > 0.5
          ? `Arrive ${formatTime(e.arrive)}, wait until ${formatTime(e.begin)}`
          : `Arrive ${formatTime(e.arrive)}`;
  }
}

const map = new MapView(canvas, {
  onAdd: (p) => {
    stops.add(p);
    render();
  },
});
map.setCenter({ lat: 12.9716, lng: 77.5946 }, 11);

function button(text: string, label: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = text;
  b.setAttribute("aria-label", label);
  b.addEventListener("click", onClick);
  return b;
}

function field(
  label: string,
  type: "number" | "time",
  value: string,
  apply: (v: string) => boolean,
): HTMLLabelElement {
  const l = document.createElement("label");
  const input = document.createElement("input");
  input.type = type;
  input.value = value;
  if (type === "number") input.min = "0";
  input.addEventListener("change", () => {
    // Re-solve without rebuilding the list so focus and typing are kept.
    if (apply(input.value)) void resolve();
  });
  l.append(`${label} `, input);
  return l;
}

function render(): void {
  list.replaceChildren(
    ...stops.stops.map((s, i) => {
      const li = document.createElement("li");
      const name = document.createElement("span");
      name.textContent = `${s.label} (${s.lat.toFixed(4)}, ${s.lng.toFixed(4)})`;
      const times = document.createElement("div");
      times.className = "times";
      times.append(
        field("Stay (min)", "number", String(s.dwell), (v) =>
          stops.update(s.id, { dwell: v === "" ? 0 : Number(v) }),
        ),
        field("Opens", "time", s.open === undefined ? "" : formatTime(s.open), (v) =>
          stops.update(s.id, { open: parseTime(v) }),
        ),
        field("Closes", "time", s.close === undefined ? "" : formatTime(s.close), (v) =>
          stops.update(s.id, { close: parseTime(v) }),
        ),
      );
      const eta = document.createElement("div");
      eta.className = "eta";
      li.append(
        name,
        button("↑", `Move ${s.label} up`, () => stops.move(s.id, -1) && render()),
        button("↓", `Move ${s.label} down`, () => stops.move(s.id, 1) && render()),
        button("✕", `Remove ${s.label}`, () => stops.remove(s.id) && render()),
      );
      li.append(times, eta);
      li.dataset.index = String(i + 1);
      li.dataset.id = String(s.id);
      return li;
    }),
  );
  empty.hidden = stops.stops.length > 0;
  void resolve();
}
const toolStatus = document.querySelector<HTMLElement>("#toolstatus")!;
const pasteBox = document.querySelector<HTMLTextAreaElement>("#paste")!;
const MAX_STOPS = 500;

function centreOn(points: readonly { lat: number; lng: number }[]): void {
  if (!points.length) return;
  const lat = points.reduce((a, p) => a + p.lat, 0) / points.length;
  const lng = points.reduce((a, p) => a + p.lng, 0) / points.length;
  map.setCenter({ lat, lng }, 12);
}

/** Add imported points, reporting skipped input, and recentre the map. */
function importText(text: string): void {
  const { points, errors } = parseImport(text);
  const take = points.slice(0, Math.max(0, MAX_STOPS - stops.stops.length));
  for (const p of take) stops.add(p, p.label);
  const notes = [...errors];
  if (take.length < points.length) notes.push(`Stop limit of ${MAX_STOPS} reached.`);
  toolStatus.textContent =
    `Added ${take.length} stop${take.length === 1 ? "" : "s"}.` +
    (notes.length
      ? ` ${notes.slice(0, 3).join(" ")}${notes.length > 3 ? " …" : ""}`
      : "");
  toolStatus.classList.toggle("error", notes.length > 0);
  if (take.length) {
    centreOn(take);
    render();
  }
}

document.querySelector("#import")!.addEventListener("click", () => {
  importText(pasteBox.value);
  pasteBox.value = "";
});
document.querySelector<HTMLInputElement>("#file")!.addEventListener("change", (e) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  void file.text().then(
    (t) => importText(t),
    () => {
      toolStatus.textContent = "That file could not be read.";
      toolStatus.classList.add("error");
    },
  );
  input.value = "";
});
document.querySelector("#export")!.addEventListener("click", () => {
  const current = stops.stops;
  if (!current.length) {
    toolStatus.textContent = "Nothing to export yet.";
    return;
  }
  const ordered = lastOrder.map((i) => current[i]!);
  if (closedBox.checked && ordered.length > 1) ordered.push(ordered[0]!);
  const url = URL.createObjectURL(
    new Blob([toGpx(ordered)], { type: "application/gpx+xml" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "errandloop.gpx";
  a.click();
  URL.revokeObjectURL(url);
});
document.querySelector("#share")!.addEventListener("click", () => {
  const hash = encodePlan({
    closed: closedBox.checked,
    mode: modeSelect.value as TravelMode,
    leave: parseTime(leaveInput.value) ?? 9 * 60,
    stops: stops.stops.map((s) => ({
      lat: s.lat,
      lng: s.lng,
      label: s.label,
      dwell: s.dwell,
      ...(s.open === undefined ? {} : { open: s.open }),
      ...(s.close === undefined ? {} : { close: s.close }),
    })),
  });
  history.replaceState(null, "", hash);
  const done = (msg: string) => (toolStatus.textContent = msg);
  void (navigator.clipboard?.writeText(location.href) ?? Promise.reject()).then(
    () => done("Share link copied."),
    () => done("The link is in the address bar; copy it from there."),
  );
});

const shared = decodePlan(location.hash);
if (shared) {
  closedBox.checked = shared.closed;
  modeSelect.value = shared.mode;
  leaveInput.value = formatTime(shared.leave);
  for (const s of shared.stops) {
    const added = stops.add(s, s.label);
    stops.update(added.id, { dwell: s.dwell, open: s.open, close: s.close });
  }
  centreOn(shared.stops);
} else if (location.hash.startsWith("#plan=")) {
  toolStatus.textContent = "The share link could not be read, so it was ignored.";
  toolStatus.classList.add("error");
}
render();

// Tile failures are non-fatal: say so once, since the route is computed locally.
const mapNote = document.querySelector<HTMLElement>("#mapnote")!;
let tileNoticeShown = false;
map.onTileError = () => {
  if (tileNoticeShown) return;
  tileNoticeShown = true;
  mapNote.hidden = false;
};

// Theme: persisted preference, following the OS setting unless overridden.
const themeButton = document.querySelector<HTMLButtonElement>("#theme")!;
const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
let themePref: ThemePref = parseThemePref(safeStorage("get"));
function safeStorage(op: "get", value?: string): string | null;
function safeStorage(op: "set", value: string): null;
function safeStorage(op: "get" | "set", value?: string): string | null {
  try {
    if (op === "set") localStorage.setItem("errandloop-theme", value!);
    else return localStorage.getItem("errandloop-theme");
  } catch {
    // Storage can be blocked (private mode); the theme just won't persist.
  }
  return null;
}
function applyTheme(): void {
  const theme = resolveTheme(themePref, darkQuery.matches);
  document.documentElement.dataset.theme = theme;
  themeButton.textContent = `Theme: ${themePref}`;
  map.setTheme(theme);
}
function cycleTheme(): void {
  themePref = nextThemePref(themePref);
  safeStorage("set", themePref);
  applyTheme();
}
themeButton.addEventListener("click", cycleTheme);
darkQuery.addEventListener("change", applyTheme);
applyTheme();

// Keyboard shortcuts and their help panel.
const help = document.querySelector<HTMLElement>("#help")!;
document.querySelector("#helplist")!.replaceChildren(
  ...SHORTCUTS.flatMap((s) => {
    const dt = document.createElement("dt");
    const kbd = document.createElement("kbd");
    kbd.textContent = s.keys;
    dt.append(kbd);
    const dd = document.createElement("dd");
    dd.textContent = s.help;
    return [dt, dd];
  }),
);
document.addEventListener("keydown", (e) => {
  const target = e.target instanceof HTMLElement ? e.target : null;
  const action = shortcutAction({
    key: e.key,
    ctrlKey: e.ctrlKey,
    metaKey: e.metaKey,
    altKey: e.altKey,
    targetTag: target?.tagName,
    isContentEditable: target?.isContentEditable,
  });
  if (!action) return;
  e.preventDefault();
  if (action === "add") {
    if (stops.stops.length >= MAX_STOPS) {
      toolStatus.textContent = `Stop limit of ${MAX_STOPS} reached.`;
      toolStatus.classList.add("error");
      return;
    }
    stops.add(map.center);
    render();
  } else if (action === "removeLast") {
    const last = stops.stops.at(-1);
    if (last && stops.remove(last.id)) render();
  } else if (action === "solve") void resolve();
  else if (action === "theme") cycleTheme();
  else help.hidden = !help.hidden;
});
