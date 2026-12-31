import type { Point, Zone } from "../../schema";
import { DEFAULT_DOOR, DOOR, doorAt } from "../../engine/plan/zones";
import { box, DEVICE, type Form } from "./devices";

/** Möbel mit der Rückseite an einer Wand: Breite an der Wand, Tiefe in den Raum. */
interface Piece {
  w: number;
  d: number;
  count: number;
  form: () => Form;
}

const chair = (x = 0, z = 0) => [
  box(24, 4, 24, x, 14, z),
  box(24, 22, 4, x, 18, z - 10),
  box(18, 14, 18, x, 0, z),
];
const PIECES = {
  chairs: {
    w: 116,
    d: 28,
    count: 2,
    form: () => ({
      body: [-44, -15, 15, 44].flatMap((x) => chair(x).slice(1)),
      detail: [-44, -15, 15, 44].flatMap((x) => chair(x).slice(0, 1)),
    }),
  },
  counter: {
    w: 150,
    d: 40,
    count: 1,
    form: () => ({
      body: [box(144, 36, 20)],
      detail: [box(150, 4, 34, 0, 36)],
    }),
  },
  couch: {
    w: 130,
    d: 52,
    count: 1,
    form: () => ({
      body: [box(110, 22, 32), box(130, 6, 50, 0, 22)],
      detail: [box(24, 5, 40, -50, 28)],
    }),
  },
  beds: {
    w: 60,
    d: 124,
    count: 2,
    form: () => ({
      body: [box(56, 20, 116), box(58, 40, 4, 0, 0, -60)],
      detail: [box(40, 5, 24, 0, 20, -42)],
    }),
  },
  desk: {
    w: 104,
    d: 84,
    count: 1,
    form: () => ({
      body: [
        box(4, 32, 40, -48, 0, -20),
        box(4, 32, 40, 48, 0, -20),
        ...chair(0, 24).map((g) => g.rotateY(Math.PI).translate(0, 0, 48)),
      ],
      detail: [box(104, 4, 44, 0, 32, -20)],
    }),
  },
} satisfies Record<string, Piece>;

/** Raumart nach dem Namen (R-14); „Notaufnahme“ vor „Aufnahme“, beides steckt darin. */
const BY_NAME: [RegExp, Piece][] = [
  [/warte/i, PIECES.chairs],
  [/notaufnahme|behandlung|ambulanz|sprechzimmer/i, PIECES.couch],
  [/anmeldung|aufnahme|empfang/i, PIECES.counter],
  [/patientenzimmer|station/i, PIECES.beds],
  [/verwaltung|dienstzimmer|büro/i, PIECES.desk],
];

/** Abstand zur Wand und zu Geräten. */
const GAP = 8;

/** Wände mit ihrer Richtung in den Raum; die hintere zuerst, sie ist beim Öffnen sichtbar. */
const WALLS = [
  { side: "top", x: 0, y: 1 },
  { side: "left", x: 1, y: 0 },
  { side: "right", x: -1, y: 0 },
  { side: "bottom", x: 0, y: -1 },
] as const;

/** Möbel eines Raums (R-14), `x` und `y` neben seiner Mitte. Nur an freien Stellen: `devices` sind die Mitten der Geräte. */
export function furnish(room: Zone, devices: readonly Point[]) {
  const piece = BY_NAME.find(([name]) => name.test(room.label ?? ""))?.[1];
  if (!piece) return [];
  const { x, y, w, h } = room.area;
  const door = room.door ?? DEFAULT_DOOR;
  const walls = WALLS.map((wall) => {
    const [length, depth] = wall.x === 0 ? [w, h] : [h, w];
    return {
      ...wall,
      length,
      depth,
      /** Fläche an der Wand: Mitte `along` von der Wandmitte, `out` tief in den Raum. */
      spot: (along: number, wide: number, out: number, gap = 0) => {
        const off = out / 2 + gap - depth / 2;
        const flat = wall.x === 0;
        return {
          x: flat ? along : wall.x * off,
          y: flat ? wall.y * off : along,
          w: (flat ? wide : out) / 2,
          h: (flat ? out : wide) / 2,
        };
      },
    };
  });
  const taken = devices.map((p) => ({
    x: p.x - x - w / 2,
    y: p.y - y - h / 2,
    w: DEVICE.w / 2,
    h: DEVICE.d / 2,
  }));
  // Das Türblatt schlägt in den Raum
  for (const { side, length, spot } of walls)
    if (side === door.side)
      taken.push(
        spot(doorAt(length, door.at) + (DOOR - length) / 2, DOOR, DOOR * 1.5),
      );

  const placed: { form: () => Form; x: number; y: number; turn: number }[] = [];
  for (const wall of walls) {
    // Der halbe Raum bleibt zum Gehen frei
    if (piece.d > wall.depth / 2) continue;
    const end = (wall.length - piece.w) / 2 - GAP;
    for (let along = -end; along <= end; along += 10) {
      if (placed.length === piece.count) return placed;
      const own = wall.spot(along, piece.w, piece.d, GAP);
      const free = taken.every(
        (t) =>
          Math.abs(t.x - own.x) >= t.w + own.w + GAP ||
          Math.abs(t.y - own.y) >= t.h + own.h + GAP,
      );
      if (!free) continue;
      taken.push(own);
      placed.push({
        form: piece.form,
        x: own.x,
        y: own.y,
        turn: Math.atan2(wall.x, wall.y),
      });
    }
  }
  return placed;
}
