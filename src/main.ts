import { MapView } from "./map/view";
import { StopList } from "./map/stops";

const stops = new StopList();
const canvas = document.querySelector<HTMLCanvasElement>("#map")!;
const list = document.querySelector<HTMLOListElement>("#stops")!;
const empty = document.querySelector<HTMLElement>("#empty")!;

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
  map.setStops(stops.stops);
}
render();
