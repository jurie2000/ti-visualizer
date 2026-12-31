import { describe, expect, it } from "vitest";
import { loadCatalog, type Node, type Zone } from "../../schema";
import { guessFacility, houseAt, housesOf } from "./houses";
import { spaceOf } from "./space";
import { printOf, streetOf, wayOf } from "./street";

const floor = (id: string, x: number, y: number, level = 0): Zone => ({
  id,
  kind: "stockwerk",
  level,
  tone: "neutral",
  area: { x, y, w: 800, h: 400 },
});
const building = (id: string, x: number, more: Partial<Zone> = {}): Zone => ({
  id,
  kind: "gebaeude",
  tone: "neutral",
  area: { x: x - 50, y: -50, w: 900, h: 1500 },
  ...more,
});
const only = (...zones: Zone[]) => {
  const [house] = housesOf(zones);
  if (!house) throw new Error("Haus fehlt");
  return house;
};

describe("[B-21] Gebäudeart erkennen (#558)", () => {
  const catalog = loadCatalog();
  const pc: Node = {
    id: "pc",
    type: "pc",
    position: { x: 0, y: 0 },
    fault: false,
  };
  const server: Node = { ...pc, id: "srv", type: "server" };
  const eg = floor("eg", 0, 0);
  const guess = (more: Partial<Zone>, nodes: Node[] = [pc], ...up: Zone[]) =>
    guessFacility(only(building("a", 0, more), eg, ...up), nodes, catalog);

  it.each([
    ["Krankenhaus", "klinik"],
    ["Klinikum St. Anna", "klinik"],
    ["Krankenhausapotheke", "praxis"],
    ["Klinikrechenzentrum", "rechenzentrum"],
    ["MVZ Stadtmitte", "praxis"],
    ["Pflegeheim Lindenhof", "klinik"],
    ["Haus A", "praxis"],
  ])("Name %s ergibt %s", (label, facility) => {
    expect(guess({ label }).facility).toBe(facility);
  });

  it("folgt Name, Beschreibung, SMC-B, Geräten und Stockwerken in dieser Reihenfolge", () => {
    const levels = [floor("og", 0, 450, 1), floor("ug", 0, 900, -1)];
    const card: Node = {
      ...server,
      cards: [
        { kind: "smcb", expires: "2030-01-01", institution: "oid_krankenhaus" },
      ],
    };
    const description = "Unser Rechenzentrum im Keller";
    expect(guess({ label: "Praxis", description }, [card]).why).toBe(
      "Erkannt am Namen: „Praxis“",
    );
    expect(guess({ description }, [card])).toEqual({
      facility: "rechenzentrum",
      why: "Erkannt an der Beschreibung: „Rechenzentrum“",
    });
    expect(guess({}, [card]).facility).toBe("klinik");
    expect(guess({}, [card]).why).toMatch(/^Erkannt an der SMC-B: Krankenhaus/);
    expect(guess({}, [server], ...levels).facility).toBe("rechenzentrum");
    expect(guess({}, [pc], ...levels)).toEqual({
      facility: "klinik",
      why: "Erkannt an 3 Stockwerken",
    });
    expect(guess({}, []).why).toBe("Noch kein Hinweis, daher Praxis");
  });
});

it("[B-17] Stockwerke ohne Gebäude sind zusammen ein Haus", () => {
  const houses = housesOf([
    building("a", 0),
    floor("a-eg", 0, 0),
    floor("eg", 2000, 0),
    floor("og", 2000, 500, 1),
  ]);
  expect(houses.map((h) => h.id)).toEqual(["a", "eg"]);
  expect(houseAt(houses, { x: 2100, y: 600 })?.id).toBe("eg");
  expect(houseAt(houses, { x: 5000, y: 0 })).toBeUndefined();
});

describe("[R-16] Straße", () => {
  const street = (zones: Zone[], devices: { x: number; y: number }[] = []) => {
    const at = spaceOf(zones, 0);
    const houses = housesOf(zones);
    const road = streetOf(houses, at, devices, 120);
    if (!road) throw new Error("Straße fehlt");
    return {
      road,
      prints: houses.map((h) => printOf(h, at, 120)),
      ways: houses.map((h) => wayOf(h, at, road)),
    };
  };

  it("liegt frei neben Häusern und Geräten, jede Haustür hat einen Weg dorthin", () => {
    const zones = [
      building("a", 0),
      floor("a-eg", 0, 0),
      building("b", 1500, { place: { dx: 0, dy: 300, turn: 0 } }),
      floor("b-eg", 1500, 0),
    ];
    const devices = [{ x: 400, y: 900 }];
    const { road, prints, ways } = street(zones, devices);
    expect(road.along).toBe("x");
    for (const { t, b } of prints)
      expect(road.pos < t - 100 || road.pos > b + 100).toBe(true);
    expect(Math.abs(road.pos - 900)).toBeGreaterThan(150);
    for (const { path } of ways) expect(path[2].y).toBe(road.pos);
  });

  it("die Haustür zeigt auch am gedrehten Haus zur Straße, nie zum Treppenhaus", () => {
    const eg: Zone = { ...floor("eg", 0, 0), access: "treppenhaus" };
    for (const turn of [0, 90, 180, 270]) {
      const zones = [building("a", 0, { place: { dx: 0, dy: 0, turn } }), eg];
      const { ways } = street(zones);
      const [way] = ways;
      expect(way?.door).not.toBe(1);
      const [door, porch, foot] = way?.path ?? [];
      if (!door || !porch || !foot) throw new Error("Weg fehlt");
      const far = (p: { x: number; y: number }) =>
        Math.hypot(p.x - foot.x, p.y - foot.y);
      expect(far(porch)).toBeLessThanOrEqual(far(door));
    }
  });
});
