import { describe, expect, it } from "vitest";
import { loadCatalog } from "../../schema";
import type { Point, Topology, Zone } from "../../schema";
import { alignFloors, rowOfBuildings, straightenEdges } from "./align";
import { isFree } from "./space";

const SIZE = { width: 100, height: 60 };
const base: Topology = {
  ...(loadCatalog().presets[0]?.topology as Topology),
  nodes: [],
  edges: [],
  zones: [],
};
const zone = (
  id: string,
  kind: Zone["kind"],
  [x, y, w, h]: [number, number, number, number],
  more: Partial<Zone> = {},
): Zone => ({
  id,
  tone: "sage",
  ...(kind && { kind }),
  ...more,
  area: { x, y, w, h },
});
const node = (id: string, x: number, y: number): Topology["nodes"][number] => ({
  id,
  type: "pc",
  fault: false,
  position: { x, y },
});
const areaOf = (t: Topology, id: string) =>
  t.zones.find((z) => z.id === id)?.area;
const at = (t: Topology, id: string) =>
  t.nodes.find((n) => n.id === id)?.position;
/** Eine Leitung vom Gerät mit Mitte (50, 30) zu dem mit Mitte (650, 430). */
const cable = (waypoints: Point[] | undefined): Topology => ({
  ...base,
  nodes: [node("a", 0, 0), node("b", 600, 400)],
  edges: [
    {
      id: "e",
      kind: "lan",
      fault: false,
      ends: [
        { node: "a", port: "p" },
        { node: "b", port: "p" },
      ],
      ...(waypoints && { waypoints }),
    } as Topology["edges"][number],
  ],
});
const run = (points: Point[]) =>
  straightenEdges(cable(points), () => SIZE).edges[0]?.waypoints ?? [];

describe("[M-5] Stockwerke bündig", () => {
  it("gleicht linke Kante und Breite je Haus an, Räume und Geräte bleiben stehen", () => {
    const t: Topology = {
      ...base,
      nodes: [node("pc", 120, 420)],
      zones: [
        zone("h", "gebaeude", [0, 0, 1000, 800]),
        zone("og", "stockwerk", [100, 0, 500, 300], { level: 1 }),
        zone("eg", "stockwerk", [80, 400, 700, 300], { level: 0 }),
        zone("r", "raum", [110, 10, 200, 200]),
        zone("fremd", "stockwerk", [2000, 0, 300, 300], { level: 0 }),
      ],
    };
    const next = alignFloors(t);
    expect(areaOf(next, "og")).toEqual({ x: 80, y: 0, w: 700, h: 300 });
    expect(areaOf(next, "eg")).toEqual({ x: 80, y: 400, w: 700, h: 300 });
    for (const id of ["h", "r", "fremd"])
      expect(areaOf(next, id)).toEqual(areaOf(t, id));
    expect(next.nodes).toEqual(t.nodes);
    expect(alignFloors(next)).toEqual(next);
  });

  it("lässt Flügel auf derselben Ebene, wie sie sind", () => {
    const zones = [
      zone("og", "stockwerk", [0, 0, 900, 300], { level: 1 }),
      zone("west", "stockwerk", [0, 400, 400, 300], { level: 0 }),
      zone("ost", "stockwerk", [500, 400, 400, 300], { level: 0 }),
    ];
    expect(alignFloors({ ...base, zones }).zones).toEqual(zones);
  });
});

describe("[M-6] Leitungen begradigen", () => {
  it.each<[string, Point[]]>([
    [
      "leicht schräg",
      [
        { x: 300, y: 45 },
        { x: 310, y: 420 },
      ],
    ],
    ["eine Ecke", [{ x: 640, y: 40 }]],
    ["Punkt mitten im Raum", [{ x: 200, y: 200 }]],
    [
      "Punkt unter dem Ziel",
      [
        { x: 300, y: 40 },
        { x: 640, y: 420 },
      ],
    ],
    ["Punkt über dem Rand des Ziels", [{ x: 40, y: 415 }]],
  ])("%s: jede Teilstrecke läuft waagerecht oder senkrecht", (_, points) => {
    const path = run(points);
    const all = [{ x: 50, y: 30 }, ...path, { x: 650, y: 430 }];
    for (const [i, p] of all.slice(1).entries())
      expect(p.x === all[i]?.x || p.y === all[i]?.y).toBe(true);
    // Keine Ecke liegt unter einem Gerät
    for (const p of path) {
      expect(p.x > 100 || p.y > 60).toBe(true);
      expect(p.x < 600 || p.y < 400).toBe(true);
    }
    expect(run(path)).toEqual(path);
  });

  it("automatische Linien bleiben unverändert (L-2)", () => {
    const t = cable(undefined);
    expect(straightenEdges(t, () => SIZE)).toEqual(t);
  });
});

describe("[M-7] Gebäude in Reihe", () => {
  const two: Topology = {
    ...base,
    nodes: [
      node("in", 60, 940),
      node("rechts", 1300, 100),
      node("mitte", 700, 420),
    ],
    zones: [
      zone("h1", "gebaeude", [0, 0, 600, 800]),
      zone("h1og", "stockwerk", [50, 0, 400, 300], { level: 1 }),
      zone("h1eg", "stockwerk", [50, 400, 400, 300], {
        level: 0,
        access: "treppenhaus",
      }),
      zone("h2", "gebaeude", [30, 900, 600, 400], {
        place: { dx: 40, dy: 0, turn: 90 },
      }),
      zone("h2eg", "stockwerk", [50, 920, 400, 300], { level: 0 }),
      zone("lose", undefined, [610, 350, 300, 200]),
      zone("h2r", "raum", [60, 930, 200, 200]),
    ],
  };
  const next = rowOfBuildings(two, SIZE, 120);

  it("stellt die Erdgeschosse auf eine Linie und nimmt den Inhalt mit", () => {
    expect(areaOf(next, "h1")).toEqual(areaOf(two, "h1"));
    // Unterkante des Erdgeschosses bei 700, 200 Abstand
    expect(areaOf(next, "h2")).toMatchObject({ x: 800, y: 380 });
    expect(areaOf(next, "h2eg")).toMatchObject({ x: 820, y: 400 });
    expect(areaOf(next, "h2r")).toMatchObject({ x: 830, y: 410 });
    expect(at(next, "in")).toEqual({ x: 830, y: 420 });
  });

  it("steht auch in 3D gerade und frei (R-2, R-11)", () => {
    expect(next.zones.some((z) => z.place)).toBe(false);
    expect(isFree(next.zones, "h2", { dx: 0, dy: 0, turn: 0 }, 120)).toBe(true);
  });

  it("Geräte rechts bleiben rechts, verdeckte rücken samt Zone unter die Reihe", () => {
    expect(at(next, "rechts")).toEqual({ x: 2070, y: 100 });
    expect(at(next, "mitte")).toEqual({ x: 700, y: 1070 });
    expect(areaOf(next, "lose")).toMatchObject({ x: 610, y: 1000 });
  });

  it("ein zweites Mal ändert nichts, ein Gebäude allein auch nicht", () => {
    expect(rowOfBuildings(next, SIZE, 120)).toEqual(next);
    const one = { ...two, zones: two.zones.slice(0, 3) };
    expect(rowOfBuildings(one, SIZE, 120)).toEqual(one);
  });

  it("Gelenkpunkte folgen ihrem Ende", () => {
    const edge = cable([
      { x: 1, y: 1 },
      { x: 1400, y: 90 },
    ]).edges[0] as Topology["edges"][number];
    const [a, b] = edge.ends;
    const t = rowOfBuildings(
      {
        ...two,
        edges: [
          {
            ...edge,
            ends: [
              { ...a, node: "in" },
              { ...b, node: "rechts" },
            ],
          },
        ],
      },
      SIZE,
      120,
    );
    expect(t.edges[0]?.waypoints).toEqual([
      { x: 771, y: -519 },
      { x: 2170, y: 90 },
    ]);
  });
});
