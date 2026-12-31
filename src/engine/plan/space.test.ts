import { STOREY } from "./houses";
import { describe, expect, it } from "vitest";
import type { Zone } from "../../schema";
import { freePlace, spaceGap, spaceOf, weightsOf } from "./space";

const zone = (
  id: string,
  kind: "gebaeude" | "stockwerk",
  x: number,
  y: number,
  level?: number,
): Zone => ({
  id,
  kind,
  tone: "neutral",
  area:
    kind === "gebaeude"
      ? { x, y, w: 1200, h: 1600 }
      : { x, y, w: 1000, h: 400 },
  ...(level !== undefined && { level }),
});

describe("[R-2] Lage im Raum", () => {
  const zones = [
    zone("a", "gebaeude", 0, 0),
    zone("a-og", "stockwerk", 50, 50, 1),
    zone("a-eg", "stockwerk", 50, 550, 0),
    zone("a-ug", "stockwerk", 50, 1050, -1),
    zone("b", "gebaeude", 3000, 0),
    zone("b-eg", "stockwerk", 3050, 50, 0),
  ];
  const at = spaceOf(zones, 300);

  it("stapelt die Stockwerke eines Gebäudes, das unterste steht auf dem Boden", () => {
    expect(at({ x: 60, y: 60 })).toEqual({ x: 60, y: 560, up: 600, turn: 0 });
    expect(at({ x: 60, y: 560 })).toEqual({ x: 60, y: 560, up: 300, turn: 0 });
    expect(at({ x: 60, y: 1060 })).toEqual({
      x: 60,
      y: 560,
      up: 0,
      turn: 0,
    });
    expect(at({ x: 3060, y: 60 })).toEqual({ x: 3060, y: 60, up: 0, turn: 0 });
  });

  it("lässt alles außerhalb auf dem Boden, den Hausanschluss auf Höhe des Erdgeschosses", () => {
    expect(at({ x: 2000, y: 700 })).toEqual({
      x: 2000,
      y: 700,
      up: 0,
      turn: 0,
    });
    expect(at({ x: 1200, y: 900 })).toEqual({
      x: 1200,
      y: 900,
      up: 300,
      turn: 0,
    });
  });

  it("[R-15] geschlossen steht das Erdgeschoss auf dem Boden, die Stockwerke liegen dicht", () => {
    const shut = spaceOf(zones, 300, new Set(["a"]));
    expect(shut({ x: 60, y: 60 }).up).toBe(STOREY);
    expect(shut({ x: 60, y: 560 }).up).toBe(0);
    expect(shut({ x: 60, y: 1060 }).up).toBe(-STOREY);
  });

  it("der Abstand wächst mit der Tiefe der Stockwerke", () => {
    expect(spaceGap(zones)).toBe(260);
    expect(
      spaceGap([
        {
          ...zone("f", "stockwerk", 0, 0, 0),
          area: { x: 0, y: 0, w: 900, h: 600 },
        },
      ]),
    ).toBe(360);
  });
});

describe("[R-5] Hervorhebung", () => {
  const zones = [
    zone("a", "gebaeude", 0, 0),
    zone("a-og", "stockwerk", 50, 50, 1),
    zone("a-eg", "stockwerk", 50, 550, 0),
    zone("a-ug", "stockwerk", 50, 1050, -1),
    zone("b", "gebaeude", 3000, 0),
    zone("b-eg", "stockwerk", 3050, 50, 2),
  ];
  const nodes = [
    { id: "pc", type: "pc", position: { x: 100, y: 600 }, fault: false },
  ];
  const size = { width: 100, height: 40 };
  const ids = ["a-og", "a-eg", "a-ug", "b-eg", "pc"];

  it("ohne Wahl ist alles kräftig", () => {
    const w = weightsOf({ zones, nodes }, undefined, size);
    expect(ids.map(w)).toEqual([1, 1, 1, 1, 1]);
  });

  it("ein Stockwerk blendet die darüber aus und den Rest ab", () => {
    const w = weightsOf({ zones, nodes }, "a-eg", size);
    expect(ids.map(w)).toEqual([0, 1, 0.2, 0.2, 1]);
  });

  it("ein Gebäude bleibt ganz sichtbar", () => {
    const w = weightsOf({ zones, nodes }, "a", size);
    expect(ids.map(w)).toEqual([1, 1, 1, 0.2, 1]);
  });
});

describe("[R-2] Flügel eines Stockwerks", () => {
  it("Stockwerke derselben Ebene bleiben nebeneinander", () => {
    const at = spaceOf(
      [
        zone("eg", "stockwerk", 0, 500, 0),
        zone("fluegel", "stockwerk", 1200, 500, 0),
      ],
      300,
    );
    expect(at({ x: 1250, y: 550 })).toMatchObject({ x: 1250, y: 550, up: 0 });
  });
});

describe("[R-10] Platz eines Gebäudes im Raum", () => {
  const building = (place?: Zone["place"]): Zone => ({
    id: "h",
    kind: "gebaeude",
    tone: "neutral",
    area: { x: 0, y: 0, w: 400, h: 900 },
    ...(place && { place }),
  });
  const floor = (id: string, level: number, y: number): Zone => ({
    id,
    kind: "stockwerk",
    level,
    tone: "neutral",
    area: { x: 100, y, w: 200, h: 200 },
  });
  const floors = [floor("eg", 0, 500), floor("og", 1, 100)];

  it("verschiebt und dreht alle Stockwerke um die Mitte des Erdgeschosses", () => {
    const at = spaceOf(
      [building({ dx: 1000, dy: 0, turn: 90 }), ...floors],
      300,
    );
    // Die Mitte dreht sich nicht mit, die rechte Seite zeigt danach nach unten
    for (const [y, up] of [
      [600, 0],
      [200, 300],
    ] as const) {
      const middle = at({ x: 200, y });
      expect(middle).toMatchObject({ x: 1200, y: 600, up });
      const right = at({ x: 290, y });
      expect(right.x).toBeCloseTo(1200);
      expect(right.y).toBeCloseTo(690);
    }
    expect(at({ x: 2000, y: 0 })).toEqual({ x: 2000, y: 0, up: 0, turn: 0 });
  });
});

describe("[R-11] Gebäude stehen nicht ineinander (#445)", () => {
  const zones = [
    zone("a", "gebaeude", 0, 0),
    zone("a-eg", "stockwerk", 100, 100, 0),
    zone("a-og", "stockwerk", 100, 600, 1),
    zone("b", "gebaeude", 2000, 0),
    zone("b-eg", "stockwerk", 2100, 100, 0),
  ];
  const at = (dx: number, dy = 0, turn = 0) =>
    freePlace(zones, "a", { dx, dy, turn }, 120);

  it("ein freier Platz bleibt, wie er ist", () => {
    for (const [dx, dy] of [
      [0, 0],
      [900, 0],
      [2000, 500],
    ] as const)
      expect(at(dx, dy)).toEqual({ dx, dy, turn: 0 });
  });

  it("rückt an die nächste freie Stelle, die Drehung bleibt", () => {
    // Von links hinein: links davor, von oben: darüber
    expect(at(1100)).toEqual({ dx: 960, dy: 0, turn: 0 });
    const above = at(2000, -300);
    expect(above).toEqual({ dx: 2000, dy: -440, turn: 0 });
    const turned = at(1500, 0, 90);
    expect(turned.turn).toBe(90);
    expect(freePlace(zones, "a", turned, 120)).toBe(turned);
  });

  it("gedreht stört ein Gebäude, das ungedreht vorbeipasst", () => {
    expect(at(2000, 480)).toMatchObject({ dy: 480 });
    expect(at(2000, 480, 90)).not.toMatchObject({ dx: 2000, dy: 480 });
  });

  it("das Treppenhaus rechts am Stockwerk zählt mit", () => {
    const stairs = zones.map((z) =>
      z.id === "a-eg" ? { ...z, access: "treppenhaus" as const } : z,
    );
    const near = { dx: 960, dy: 0, turn: 0 };
    expect(freePlace(stairs, "a", near, 120)).toEqual({ ...near, dx: 840 });
  });
});
