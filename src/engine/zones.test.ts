import { describe, expect, it } from "vitest";
import type { Edge, Node, Topology, Zone } from "../schema";
import {
  autoGap,
  buildingOf,
  containedNodes,
  containedZones,
  corridorOf,
  corridorPaths,
  floorName,
  floorOf,
  floorsOf,
  floorsWith,
  mirrorZone,
  nextFloor,
  placeOf,
  stackOf,
} from "./zones";

const size = { width: 100, height: 40 };
const node = (id: string, x: number, y: number): Node => ({
  id,
  type: "pc",
  position: { x, y },
  fault: false,
});
const zone = { area: { x: 0, y: 0, w: 200, h: 100 } };

describe("FR-15 Geräte einer Zone", () => {
  it("zählt ein Gerät, dessen Mitte in der Zone liegt", () => {
    const r = containedNodes(
      zone,
      [node("in", 10, 10), node("out", 400, 10)],
      size,
    );
    expect(r.map((n) => n.id)).toEqual(["in"]);
  });

  it("zählt ein Gerät nicht, das nur mit dem Rand hineinragt", () => {
    // Mitte bei x = 230 liegt außerhalb, obwohl die Kachel bis x = 180 reicht
    expect(containedNodes(zone, [node("rand", 180, 10)], size)).toEqual([]);
  });

  it("liefert nichts bei leerer Zone", () => {
    expect(containedNodes(zone, [], size)).toEqual([]);
  });
});

const floor = (id: string, level: number, y: number): Zone => ({
  id,
  kind: "stockwerk",
  level,
  tone: "neutral",
  area: { x: 0, y, w: 1000, h: 400 },
});
const room = (id: string, x: number, y: number): Zone => ({
  id,
  kind: "raum",
  tone: "sage",
  area: { x, y, w: 300, h: 300 },
});
const edge = (a: string, b: string, waypoints?: Edge["waypoints"]): Edge => ({
  id: `${a}-${b}`,
  ends: [
    { node: a, port: "p" },
    { node: b, port: "p" },
  ],
  fault: false,
  ...(waypoints && { waypoints }),
});

describe("Räume und Stockwerke (B-2 bis B-4)", () => {
  const zones = [
    floor("og", 1, 0),
    floor("eg", 0, 500),
    room("r1", 10, 10),
    room("r2", 400, 10),
    room("r3", 10, 510),
  ];
  const nodes = [
    node("a", 50, 50),
    node("a2", 50, 150),
    node("b", 450, 50),
    node("c", 50, 550),
    node("draussen", 2000, 50),
  ];

  it("[B-2] benennt die Ebenen", () => {
    expect([2, 1, 0, -1, -2].map(floorName)).toEqual([
      "2. OG",
      "1. OG",
      "EG",
      "UG",
      "2. UG",
    ]);
  });

  it("[B-3] ein Stockwerk enthält seine Räume, ein Raum keine", () => {
    const ids = (z: Zone) => containedZones(z, zones).map((r) => r.id);
    expect(zones.map(ids)).toEqual([["r1", "r2"], ["r3"], [], [], []]);
  });

  it("[B-3] findet das Stockwerk von Gerät, Raum und Stockwerk", () => {
    const of = (id: string) => floorOf(id, { zones, nodes }, size)?.id;
    expect(["c", "r2", "eg", "draussen"].map(of)).toEqual([
      "eg",
      "og",
      "eg",
      undefined,
    ]);
  });

  it("[B-13] der Abstand hält jedes Stockwerk über dem darunter, auch ein kleineres", () => {
    const at = (id: string, level: number, w: number, h: number): Zone => ({
      id,
      kind: "stockwerk",
      level,
      tone: "neutral",
      area: { x: 0, y: 1000 * level, w, h },
    });
    const zones = [at("eg", 0, 2000, 400), at("og", 1, 500, 604)];
    const gap = autoGap(zones);
    expect(gap).toBeGreaterThan(500);
    // Vorderkante oben liegt hinter der Rückkante unten
    const s = stackOf(zones, gap)({ x: 10, y: 1010 });
    expect(500 + s.x).toBeLessThan(0);
  });

  it("[B-9] stapelt nach Ebene, das unterste Stockwerk und alles außerhalb bleiben liegen", () => {
    const stack = stackOf(zones, 300);
    expect(stack({ x: 50, y: 550 })).toMatchObject({ x: 0, y: 0 });
    expect(stack({ x: 2000, y: 50 })).toEqual({ x: 0, y: 0, band: 0 });
    // Das OG liegt im Plan 500 über dem EG: erst darüberlegen, dann um 300 anheben
    expect(stack({ x: 50, y: 50 })).toMatchObject({ x: -300, y: 500 - 300 });
    expect(stack({ x: 50, y: 50 }).band).toBeGreaterThan(
      stack({ x: 50, y: 550 }).band,
    );
  });

  it("[B-9] Stockwerke derselben Ebene bleiben nebeneinander", () => {
    const wing = { ...floor("fluegel", 0, 500), id: "fluegel" };
    wing.area = { ...wing.area, x: 1200 };
    const stack = stackOf([floor("eg", 0, 500), wing], 300);
    expect(stack({ x: 1250, y: 550 })).toEqual({ x: 0, y: 0, band: 0 });
  });

  it("[B-7] ordnet Stockwerke von oben nach unten", () => {
    const mixed = [floor("ug", -1, 0), floor("og", 1, 0), floor("eg", 0, 0)];
    expect(floorsOf(mixed).map((f) => f.id)).toEqual(["og", "eg", "ug"]);
  });

  it("[B-4] führt Kanten zwischen Räumen durch den Flur und zwischen Stockwerken durch den Schacht", () => {
    const paths = corridorPaths(
      {
        zones,
        nodes,
        edges: [
          edge("a", "a2"),
          edge("a", "b"),
          edge("a", "c"),
          edge("b", "c", [{ x: 1, y: 1 }]),
          edge("a", "draussen"),
        ],
      },
      size,
    );
    expect([...paths.keys()]).toEqual(["a-b", "a-c"]);
    const flur = paths.get("a-b") ?? [];
    expect(flur.map((p) => p.x)).toEqual([100, 500]);
    expect(flur.every((p) => p.y > 330 && p.y < 400)).toBe(true);
    const [von, oben, unten, nach] = paths.get("a-c") ?? [];
    expect(von?.x).toBe(100);
    expect(nach?.x).toBe(100);
    expect(oben?.x).toBeGreaterThan(890);
    expect(unten).toEqual({ x: oben?.x, y: (oben?.y ?? 0) + 500 });
  });

  it("[B-20] gegenüberliegende Räume haben den Flur in der Mitte", () => {
    const f = floor("f", 0, 0);
    const row = (id: string, y: number, h: number): Zone => ({
      id,
      kind: "raum",
      tone: "neutral",
      area: { x: 20, y, w: 400, h },
    });
    const [top, bottom] = [row("oben", 10, 150), row("unten", 240, 150)];
    // freier Streifen 160 bis 240, darin liegt das Bündel mittig
    expect(corridorOf(f, [f, bottom, top])).toBe(224);
    expect(corridorOf(f, [f, top])).toBe(382);
    // Zu schmal für die Kabel: es bleibt beim unteren Rand
    expect(corridorOf(f, [f, top, row("eng", 200, 180)])).toBe(382);
  });

  it("[B-4] ohne Stockwerk gibt es keine Wege", () => {
    const t = { zones: [room("r1", 10, 10)], nodes, edges: [edge("a", "b")] };
    expect(corridorPaths(t, size).size).toBe(0);
  });
});

describe("[B-14] Spiegeln", () => {
  const room = (id: string, x: number, w: number): Zone => ({
    id,
    kind: "raum",
    tone: "neutral",
    area: { x, y: 20, w, h: 300 },
  });
  const floor: Zone = {
    id: "eg",
    kind: "stockwerk",
    level: 0,
    tone: "neutral",
    area: { x: 0, y: 0, w: 1130, h: 400 },
  };
  const topology: Topology = {
    name: "t",
    description: "",
    simDate: "2026-11-01",
    zones: [floor, room("a", 20, 300), room("b", 340, 660)],
    nodes: [
      node("pc", 40, 60),
      node("sw", 200, 60),
      node("rt", 400, 60),
      node("schacht", 1025, 60),
    ],
    edges: [
      {
        id: "e",
        fault: false,
        ends: [
          { node: "pc", port: "p" },
          { node: "sw", port: "p" },
        ],
        waypoints: [{ x: 100, y: 200 }],
      },
    ],
  };
  const mirror = (id: string, axis: "x" | "y", t = topology) => {
    const zone = t.zones.find((z) => z.id === id);
    if (!zone) throw new Error(id);
    return mirrorZone(t, zone, axis, size, () => ({ width: 100, height: 80 }));
  };
  const at = (t: Topology, id: string) =>
    t.nodes.find((n) => n.id === id)?.position;
  const door = (t: Topology, id: string) =>
    t.zones.find((z) => z.id === id)?.door;

  it("ein Raum spiegelt Geräte, Gelenkpunkte und Tür, sonst nichts", () => {
    const t = mirror("a", "x");
    expect(at(t, "pc")).toEqual({ x: 200, y: 60 });
    expect(at(t, "sw")).toEqual({ x: 40, y: 60 });
    expect(at(t, "rt")).toEqual({ x: 400, y: 60 });
    expect(t.edges[0]?.waypoints).toEqual([{ x: 240, y: 200 }]);
    expect(door(t, "a")).toEqual({ side: "bottom", at: "start" });
    expect(door(t, "b")).toBeUndefined();
  });

  it("senkrecht zählt die Höhe der Kachel, zweimal ergibt den Anfang", () => {
    const t = mirror("a", "y");
    // Raum 20 bis 320, Kachel 80 hoch
    expect(at(t, "pc")).toEqual({ x: 40, y: 200 });
    expect(door(t, "a")).toEqual({ side: "top", at: "end" });
    const back = mirror("a", "y", t);
    expect(back.nodes).toEqual(topology.nodes);
    expect(back.edges).toEqual(topology.edges);
  });

  it("ein Stockwerk tauscht die Räume, der Steigschacht bleibt", () => {
    const t = mirror("eg", "x");
    expect(t.zones.map((z) => z.area.x)).toEqual([0, 700, 20]);
    expect(at(t, "pc")).toEqual({ x: 880, y: 60 });
    expect(at(t, "schacht")).toEqual({ x: 1025, y: 60 });
    expect(door(t, "eg")).toBeUndefined();
  });
});

it("[B-15] nextFloor überspringt fehlende Ebenen und bleibt im eigenen Gebäudeteil", () => {
  const floor = (id: string, level: number, x: number): Zone => ({
    id,
    kind: "stockwerk",
    level,
    tone: "neutral",
    area: { x, y: 0, w: 500, h: 400 },
  });
  const wing = floor("eg-b", 0, 900);
  const zones = [
    floor("eg-a", 0, 0),
    wing,
    floor("og2-a", 2, 0),
    floor("og2-b", 2, 900),
    floor("og3", 3, 900),
  ];
  expect(nextFloor(zones, wing, 1)?.id).toBe("og2-b");
  expect(nextFloor(zones, wing, -1)).toBeUndefined();
});

describe("[B-17] Mehrere Gebäude", () => {
  const at = (z: Zone, x: number): Zone => ({ ...z, area: { ...z.area, x } });
  const house = (id: string, x: number): Zone => ({
    id,
    kind: "gebaeude",
    tone: "neutral",
    area: { x: x - 100, y: -100, w: 1200, h: 1200 },
  });
  const [a, aEg, aUg] = [
    house("a", 0),
    floor("a-eg", 0, 0),
    floor("a-ug", -1, 500),
  ];
  const [b, bEg, bOg] = [
    house("b", 3000),
    at(floor("b-eg", 0, 500), 3000),
    at(floor("b-og", 1, 0), 3000),
  ];
  const free = at(floor("frei", 5, 0), 9000);
  const zones = [a, aEg, aUg, b, bEg, bOg, free];

  it("ordnet Stockwerke ihrem Gebäude zu, die übrigen gehören zusammen", () => {
    expect(buildingOf(bOg.area, zones)?.id).toBe("b");
    expect(buildingOf(free.area, zones)).toBeUndefined();
    const ids = (z: Zone) => floorsWith(z.area, zones).map((f) => f.id);
    expect(ids(aEg)).toEqual(["a-eg", "a-ug"]);
    expect(ids(bEg)).toEqual(["b-og", "b-eg"]);
    expect(ids(free)).toEqual(["frei"]);
    expect(containedZones(a, zones).map((z) => z.id)).toEqual(["a-eg", "a-ug"]);
  });

  it("Treppenhaus und Fahrstuhl führen nur im eigenen Gebäude weiter", () => {
    expect(nextFloor(zones, aEg, 1)).toBeUndefined();
    expect(nextFloor(zones, bEg, 1)?.id).toBe("b-og");
  });

  it("stapelt jedes Gebäude über seinem untersten Stockwerk", () => {
    const stack = stackOf(zones, 300);
    expect(stack({ x: 10, y: 510 })).toMatchObject({ x: 0, y: 0 });
    expect(stack({ x: 10, y: 10 })).toMatchObject({ x: -300, y: 200 });
    expect(stack({ x: 3010, y: 510 })).toMatchObject({ x: 0, y: 0 });
    expect(stack({ x: 3010, y: 10 })).toMatchObject({ x: -300, y: 200 });
  });

  it("[B-19] führt Kabel aus dem Gebäude durch Schacht und Hausanschluss", () => {
    const nodes = [
      node("unten", 100, 600),
      node("drüben", 3100, 600),
      node("oben", 3100, 100),
      node("netz", 2000, 0),
      node("frei", 9100, 100),
    ];
    const edge = (from: string, to: string): Edge => ({
      id: `${from}-${to}`,
      ends: [
        { node: from, port: "p" },
        { node: to, port: "p" },
      ],
      fault: false,
    });
    const edges = [
      edge("unten", "netz"),
      edge("oben", "unten"),
      edge("frei", "netz"),
    ];
    const paths = corridorPaths({ nodes, edges, zones }, size);
    // UG: Flur, Schacht, im EG nach rechts hinaus
    expect(paths.get("unten-netz")).toEqual([
      { x: 150, y: 882 },
      { x: 980, y: 882 },
      { x: 980, y: 382 },
      { x: 1100, y: 382 },
    ]);
    // Von Gebäude zu Gebäude: beide Hausanschlüsse, einander zugewandt
    expect(paths.get("oben-unten")?.map((p) => p.x)).toEqual([
      3150, 3973, 3973, 2900, 1100, 973, 973, 150,
    ]);
    // Ohne gezeichnetes Gebäude bleibt es bei der direkten Linie
    expect(paths.has("frei-netz")).toBe(false);
  });

  it("[B-18] sucht beim gewählten Gebäude das Gebäude, sonst das Stockwerk", () => {
    const t = { nodes: [node("pc", 3100, 100), node("frei", 2000, 0)], zones };
    expect(placeOf("pc", a, t, size)?.id).toBe("b");
    expect(placeOf("pc", aEg, t, size)?.id).toBe("b-og");
    expect(placeOf("frei", a, t, size)).toBeUndefined();
  });
});
