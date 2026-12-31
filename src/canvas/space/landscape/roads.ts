import type { Print, Street, Way } from "../../../engine/plan/street";
import type { Environment, Point } from "../../../schema";
import { farFrom, hash } from "./nature";

/** Umgebung mit Häusern und Straßen, „Ohne“ hat keine. */
export type Style = Exclude<Environment, "ohne">;

export interface SceneryModel {
  prints: readonly Print[];
  street: Street | undefined;
  ways: readonly Way[];
  /** Stellen der Geräte im Freien. */
  devices: readonly Point[];
  /** Kabel als Linienzüge im Grundriss. */
  lines: readonly (readonly Point[])[];
}

export interface Crossing {
  at: Point;
  roads: Road[];
}
/** Gerades Stück Straße zwischen zwei Kreuzungen. */
export interface Road {
  a: Crossing;
  b: Crossing;
  main: boolean;
  length: number;
  /** Richtung von `a` nach `b`. */
  dir: Point;
}

/** `true`, wo um einen Punkt `margin` weit nichts Eigenes steht oder liegt (R-18). */
export const freeSpot = ({ prints, ways, devices, lines }: SceneryModel) => {
  const paths = [...ways.map((w) => w.path), ...lines];
  return (p: Point, margin: number) =>
    !prints.some(
      ({ l, r, t, b }) =>
        p.x > l - margin &&
        p.x < r + margin &&
        p.y > t - margin &&
        p.y < b + margin,
    ) &&
    !devices.some((d) => Math.hypot(d.x - p.x, d.y - p.y) < margin + 130) &&
    !paths.some((line) =>
      line.slice(1).some((b, i) => farFrom(p, line[i] ?? b, b) < margin + 30),
    );
};

/** Alles Eigene mit etwas Rand, auch ohne Geräte und Häuser ein Rechteck. */
export function coreOf({ prints, devices }: SceneryModel): Print {
  const xs = [...devices.map((d) => d.x), ...prints.flatMap((p) => [p.l, p.r])];
  const ys = [...devices.map((d) => d.y), ...prints.flatMap((p) => [p.t, p.b])];
  if (xs.length === 0) return { l: -200, r: 200, t: -200, b: 200 };
  return {
    l: Math.min(...xs) - 200,
    r: Math.max(...xs) + 200,
    t: Math.min(...ys) - 200,
    b: Math.max(...ys) + 200,
  };
}

/** Abstand der Querstraßen, Zahl und Abstand der Parallelstraßen je Seite. */
const GRID: Record<
  Style,
  { cross: number; rows: number; gap: number; extent: number }
> = {
  land: { cross: 2900, rows: 0, gap: 1900, extent: 4300 },
  ort: { cross: 1700, rows: 1, gap: 1500, extent: 4800 },
  stadt: { cross: 1150, rows: 3, gap: 1080, extent: 5400 },
  berge: { cross: 3300, rows: 0, gap: 1900, extent: 4000 },
};

/** Hauptstraße wie in R-16, dazu Quer- und Parallelstraßen, alle miteinander verbunden (R-21). */
export function roadsOf(model: SceneryModel, style: Style, reach: number) {
  const { cross, rows, gap, extent } = GRID[style];
  const core = coreOf(model);
  // Ohne eigenes Haus führt die Straße vor den Geräten vorbei
  const street = model.street ?? { along: "x", pos: core.b + 200 };
  const alongX = street.along === "x";
  const middle = alongX ? (core.l + core.r) / 2 : (core.t + core.b) / 2;
  const crossing = (u: number, v: number): Crossing => ({
    at: alongX ? { x: u, y: street.pos + v } : { x: street.pos + v, y: u },
    roads: [],
  });
  const free = freeSpot(model);
  const roads: Road[] = [];
  const link = (a: Crossing, b: Crossing, main = false) => {
    const length = Math.hypot(b.at.x - a.at.x, b.at.y - a.at.y);
    const dir = {
      x: (b.at.x - a.at.x) / length,
      y: (b.at.y - a.at.y) / length,
    };
    const road = { a, b, main, length, dir };
    if (!main)
      for (let s = 90; s < length; s += 60)
        if (!free(pointOn(road, s), 150)) return;
    a.roads.push(road);
    b.roads.push(road);
    roads.push(road);
  };

  const n = Math.floor(extent / cross);
  const across = Array.from(
    { length: 2 * Math.max(rows, 1) + 1 },
    (_, i) => (i - Math.max(rows, 1)) * gap,
  );
  const zero = Math.max(rows, 1);
  const grid = Array.from({ length: 2 * n + 1 }, (_, i) => {
    const bend = style === "stadt" ? 0 : (hash(i - n, 7) - 0.5) * 500;
    const u = middle + (i - n + 0.5) * cross + bend;
    return across.map((v) => crossing(u, v));
  });
  const main = [
    crossing(middle - reach, 0),
    ...grid.flatMap((line) => line[zero] ?? []),
    crossing(middle + reach, 0),
  ];
  main.forEach((b, i) => {
    const a = main[i - 1];
    if (a) link(a, b, true);
  });
  grid.forEach((line, i) => {
    line.forEach((a, j) => {
      const [next, side] = [line[j + 1], grid[i + 1]?.[j]];
      if (next && (rows > 0 || hash(i, j, 11) > 0.35)) link(a, next);
      if (
        side &&
        rows > 0 &&
        j !== zero &&
        (style === "stadt" || hash(i, j, 12) > 0.2)
      )
        link(a, side);
    });
  });
  // Was keine Verbindung zur Hauptstraße hat, entfällt
  const seen = new Set(main);
  for (const c of seen)
    for (const { a, b } of c.roads) seen.add(a === c ? b : a);
  return roads.filter((r) => seen.has(r.a));
}

/** Stelle `along` ab dem Anfang, `side` rechts neben der Mitte in Richtung der Straße. */
export const pointOn = (
  { a, dir }: Pick<Road, "a" | "dir">,
  along: number,
  side = 0,
): Point => ({
  x: a.at.x + dir.x * along - dir.y * side,
  y: a.at.y + dir.y * along + dir.x * side,
});

export const toRoads = (roads: readonly Road[], p: Point) =>
  Math.min(...roads.map((r) => farFrom(p, r.a.at, r.b.at)));

/** Grundstück eines Nachbarhauses. */
export interface Lot extends Point {
  kind: "haus" | "block" | "hof" | "kirche";
  w: number;
  d: number;
  floors: number;
  /** Drehung um die Hochachse, die Haustür zeigt zur Straße. */
  turn: number;
  key: number;
  /** Zufahrt von der Haustür zur Mitte der Straße. */
  front: Point;
  foot: Point;
}

/** Abstand der Häuser entlang der Straße und Anteil leerer Grundstücke. */
const LOTS: Record<Style, { step: number; empty: number }> = {
  land: { step: 760, empty: 0.45 },
  ort: { step: 520, empty: 0.1 },
  stadt: { step: 390, empty: 0.02 },
  berge: { step: 820, empty: 0.45 },
};
/** Halbe Diagonale eines Hauses. */
export const spread = ({ w, d }: Lot) => Math.hypot(w, d) / 2;

/** Nachbarhäuser auf beiden Seiten jeder Straße, jedes mit Zufahrt (R-21). */
export function lotsOf(
  model: SceneryModel,
  style: Style,
  roads: readonly Road[],
  reach: number,
): Lot[] {
  const { step, empty } = LOTS[style];
  const free = freeSpot(model);
  const core = coreOf(model);
  const town = style === "stadt";
  const lots: Lot[] = [];
  const build = (road: Road, side: number, s: number, key: number) => {
    const roll = (k: number) => hash(key, k, 31);
    const kind = town
      ? "block"
      : style !== "ort" && roll(3) < 0.55
        ? "hof"
        : "haus";
    const [w, d, verge] = {
      block: [310 + roll(4) * 45, 230 + roll(5) * 50, 130] as const,
      hof: [420, 220 + roll(5) * 40, 260 + roll(6) * 60] as const,
      haus: [
        270 + roll(4) * 70,
        220 + roll(5) * 40,
        190 + roll(6) * 60,
      ] as const,
    }[kind];
    const along = s + (roll(2) - 0.5) * step * (town ? 0.05 : 0.25);
    const at = pointOn(road, along, side * (verge + d / 2));
    const far = Math.hypot(
      at.x - (core.l + core.r) / 2,
      at.y - (core.t + core.b) / 2,
    );
    if (far > reach * 0.72) return;
    // Hochhäuser erst mit Abstand, sonst verdeckten sie das eigene Haus
    const high = 3 + Math.floor(roll(7) * 4) + (roll(8) > 0.88 ? 5 : 0);
    const allowed = Math.floor((awayFrom(core, at) + 480) / 430);
    const lot: Lot = {
      ...at,
      kind,
      w,
      d,
      floors: town
        ? Math.max(2, Math.min(high, allowed))
        : 1 + Math.floor(roll(7) * 1.6),
      turn: Math.atan2(road.dir.y * side, road.dir.x * side) + Math.PI,
      key,
      front: pointOn(road, along, side * verge),
      foot: pointOn(road, along),
    };
    const corners = [-0.5, 0, 0.5].flatMap((i) =>
      [0, 0.5, 1].map((j) =>
        pointOn(road, along + i * w, side * (verge + j * d)),
      ),
    );
    if (
      corners.some((c) => !free(c, 130) || toRoads(roads, c) < 110) ||
      lots.some(
        (o) =>
          Math.hypot(o.x - at.x, o.y - at.y) <
          (spread(lot) + spread(o)) * (town ? 0.86 : 0.95),
      )
    )
      return;
    const church =
      !town &&
      awayFrom(core, at) > 900 &&
      roll(9) > 0.6 &&
      !lots.some((l) => l.kind === "kirche");
    lots.push(church ? { ...lot, kind: "kirche", w: 330, d: 170 } : lot);
  };
  roads.forEach((road, i) => {
    for (const side of [-1, 1])
      for (
        let s = step * 0.62, k = 0;
        s < road.length - step * 0.45;
        s += step, k++
      ) {
        const key = i * 100 + k * 2 + (side + 1) / 2;
        if (hash(key, 1, 31) >= empty) build(road, side, s, key);
      }
  });
  return lots;
}

/** Abstand zu allem Eigenen. */
export const awayFrom = ({ l, r, t, b }: Print, { x, y }: Point) =>
  Math.hypot(Math.max(l - x, 0, x - r), Math.max(t - y, 0, y - b));
