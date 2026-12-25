import { describe, expect, it } from "vitest";
import type { Zone } from "../schema";
import { facilityOf, houseAt, housesOf } from "./houses";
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

describe("[B-21] Gebäudeart", () => {
  it("folgt Name, Geräten und Stockwerken, die gewählte Art geht vor", () => {
    const eg = floor("eg", 0, 0);
    expect(facilityOf(only(eg), [true, false])).toBe("praxis");
    expect(facilityOf(only(eg), [])).toBe("praxis");
    expect(facilityOf(only(eg), [false])).toBe("rechenzentrum");
    expect(
      facilityOf(only(eg, floor("og", 0, 450, 1), floor("ug", 0, 900, -1)), [
        true,
      ]),
    ).toBe("klinik");
    const named = (more: Partial<Zone>) =>
      facilityOf(only(building("a", 0, more), eg), [true]);
    expect(named({ label: "Rechenzentrum Süd" })).toBe("rechenzentrum");
    expect(named({ label: "Krankenhaus" })).toBe("klinik");
    expect(named({ label: "Krankenhaus", facility: "praxis" })).toBe("praxis");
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
