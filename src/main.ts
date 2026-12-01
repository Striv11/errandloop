import { MapView } from "./map/view";
import { StopList } from "./map/stops";
import { SolverClient } from "./solver/client";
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
render();
