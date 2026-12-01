import { MapView } from "./map/view";
import { StopList } from "./map/stops";
import { SolverClient } from "./solver/client";

const stops = new StopList();
const canvas = document.querySelector<HTMLCanvasElement>("#map")!;
const list = document.querySelector<HTMLOListElement>("#stops")!;
const empty = document.querySelector<HTMLElement>("#empty")!;

const closedBox = document.querySelector<HTMLInputElement>("#closed")!;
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
    });
    if (!res) return; // superseded by a newer edit
    const order = closedBox.checked ? [...res.order, res.order[0]!] : res.order;
    map.setStops(current, order);
    setStatus(`Route: ${fmtDistance(res.length)} through ${current.length} stops.`);
  } catch (e) {
    setStatus(`Could not solve: ${e instanceof Error ? e.message : e}`, true);
  }
}
closedBox.addEventListener("change", () => void resolve());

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

function render(): void {
  list.replaceChildren(
    ...stops.stops.map((s, i) => {
      const li = document.createElement("li");
      const name = document.createElement("span");
      name.textContent = `${s.label} (${s.lat.toFixed(4)}, ${s.lng.toFixed(4)})`;
      li.append(
        name,
        button("↑", `Move ${s.label} up`, () => stops.move(s.id, -1) && render()),
        button("↓", `Move ${s.label} down`, () => stops.move(s.id, 1) && render()),
        button("✕", `Remove ${s.label}`, () => stops.remove(s.id) && render()),
      );
      li.dataset.index = String(i + 1);
      return li;
    }),
  );
  empty.hidden = stops.stops.length > 0;
  void resolve();
}
render();
