import { describe, expect, it } from "vitest";
import { parseGpx, toGpx } from "../src/io/gpx";
import { MAX_IMPORT_CHARS, parseImport } from "../src/io/importer";
import { decodePlan, encodePlan, type Plan } from "../src/io/share";

describe("GPX", () => {
  it("round-trips points and escaped labels", () => {
    const pts = [
      { lat: 12.9716, lng: 77.5946, label: "Tom & Jerry's <Café>" },
      { lat: -33.8688, lng: 151.2093, label: 'Say "hi"' },
    ];
    const out = parseGpx(toGpx(pts));
    expect(out.errors).toEqual([]);
    expect(out.points).toEqual(pts);
  });

  it("reads wpt, ignores trkpt, and reports bad coordinates", () => {
    const gpx = `<gpx><wpt lat="1" lon="2"><name>A</name></wpt><wpt lat="95" lon="2"/>
      <trk><trkseg><trkpt lat="5" lon="5"/></trkseg></trk></gpx>`;
    const r = parseGpx(gpx);
    expect(r.points).toEqual([{ lat: 1, lng: 2, label: "A" }]);
    expect(r.errors).toHaveLength(1);
  });
});

describe("parseImport", () => {
  it("parses lat,lng lines with labels, comments and blanks", () => {
    const r = parseImport("# home\n12.97, 77.59, Home\n\n13.0 77.6\n12.9;77.5");
    expect(r.errors).toEqual([]);
    expect(r.points).toEqual([
      { lat: 12.97, lng: 77.59, label: "Home" },
      { lat: 13, lng: 77.6 },
      { lat: 12.9, lng: 77.5 },
    ]);
  });

  it("honours a CSV header with reordered columns and quoted names", () => {
    const r = parseImport('name,lon,lat\n"Shop, Main",77.5,12.9\nBank,77.6,13.0');
    expect(r.points).toEqual([
      { lat: 12.9, lng: 77.5, label: "Shop, Main" },
      { lat: 13, lng: 77.6, label: "Bank" },
    ]);
  });

  it("reports bad lines with line numbers and keeps good ones", () => {
    const r = parseImport("1,2\nhello\n91,0\n3,4");
    expect(r.points).toHaveLength(2);
    expect(r.errors.map((e) => e.slice(0, 7))).toEqual(["Line 2:", "Line 3:"]);
  });

  it("dispatches GPX text", () => {
    expect(parseImport(toGpx([{ lat: 1, lng: 2 }])).points).toEqual([
      { lat: 1, lng: 2, label: "Stop 1" },
    ]);
  });
});

describe("share links", () => {
  const plan: Plan = {
    closed: false,
    mode: "walk",
    leave: 510,
    stops: [
      {
        lat: 12.971599,
        lng: 77.594566,
        label: "Café ☕",
        dwell: 15,
        open: 540,
        close: 600,
      },
      { lat: 13.0, lng: 77.6, label: "Stop 2", dwell: 0 },
    ],
  };

  it("round-trips a plan including unicode and optional windows", () => {
    const hash = encodePlan(plan);
    expect(hash).toMatch(/^#plan=[A-Za-z0-9_-]+$/);
    expect(decodePlan(hash)).toEqual(plan);
  });

  it("rejects malformed or hostile hashes", () => {
    expect(decodePlan("")).toBeNull();
    expect(decodePlan("#plan=!!!")).toBeNull();
    expect(decodePlan("#plan=" + btoa("null"))).toBeNull();
    const bad = encodePlan({ ...plan, stops: [{ ...plan.stops[0]!, lat: 200 }] });
    expect(decodePlan(bad)).toBeNull();
    const neg = encodePlan({ ...plan, stops: [{ ...plan.stops[0]!, dwell: -1 }] });
    expect(decodePlan(neg)).toBeNull();
  });
});

describe("import size guard", () => {
  it("rejects oversized input with one clear error", () => {
    const big = "1,1\n".repeat(MAX_IMPORT_CHARS / 4 + 10);
    const r = parseImport(big);
    expect(r.points).toEqual([]);
    expect(r.errors).toHaveLength(1);
    expect(r.errors[0]).toMatch(/too large/);
  });
  it("accepts input just under the limit", () => {
    expect(parseImport("1,1\n2,2").points).toHaveLength(2);
  });
});
