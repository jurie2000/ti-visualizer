import type { Point } from "../../schema";
import type { House } from "./houses";
import { rotate, type Spot } from "./space";

/** Außenwände eines Hauses im Uhrzeigersinn, `nx`, `ny` zeigen nach außen. */
export const SIDES = [
  { nx: 0, ny: -1 },
  { nx: 1, ny: 0 },
  { nx: 0, ny: 1 },
  { nx: -1, ny: 0 },
] as const;

/** Gerade Straße entlang einer Achse des Plans. */
export interface Street {
  along: "x" | "y";
  pos: number;
}

/** Haustür als Nummer in `SIDES` und der Weg von dort zur Straße. */
export interface Way {
  door: number;
  path: [Point, Point, Point];
}

export interface Print {
  l: number;
  r: number;
  t: number;
  b: number;
}

/** Grundfläche eines Hauses im Raum samt Treppenhaus der Breite `access`, als Rechteck entlang der Achsen. */
export function printOf(
  { ground }: House,
  at: (p: Point) => Spot,
  access: number,
): Print {
  const { x, y, w, h } = ground.area;
  const right = x + w + (ground.access ? access : 0);
  const m = at({ x: x + w / 2, y: y + h / 2 });
  const corners = [
    { x, y },
    { x: right, y },
    { x: right, y: y + h },
    { x, y: y + h },
  ].map((p) => {
    const d = rotate({ x: p.x - x - w / 2, y: p.y - y - h / 2 }, m.turn);
    return { x: m.x + d.x, y: m.y + d.y };
  });
  const [xs, ys] = [corners.map((p) => p.x), corners.map((p) => p.y)];
  return {
    l: Math.min(...xs),
    r: Math.max(...xs),
    t: Math.min(...ys),
    b: Math.max(...ys),
  };
}

/** Abstand der Haustür zum Ende ihres Vorplatzes. */
const PORCH = 85;

/** Haustür in der Wand, die am ehesten zur Straße zeigt, und der Weg dorthin (R-16). */
export function wayOf(
  { ground }: House,
  at: (p: Point) => Spot,
  street: Street,
): Way {
  const { x, y, w, h } = ground.area;
  const m = at({ x: x + w / 2, y: y + h / 2 });
  const across = street.along === "x" ? "y" : "x";
  const to = Math.sign(street.pos - m[across]);
  const facing = SIDES.map(({ nx, ny }, door) => ({
    door,
    n: rotate({ x: nx, y: ny }, m.turn),
    far: nx ? w / 2 : h / 2,
  }))
    // Rechts steht das Treppenhaus (B-15)
    .filter(({ door }) => !(ground.access && door === 1))
    .sort((a, b) => (b.n[across] - a.n[across]) * to)[0];
  const { door, n, far } = facing ?? { door: 2, n: { x: 0, y: 1 }, far: h / 2 };
  const step = (d: number) => ({
    x: m.x + n.x * (far + d),
    y: m.y + n.y * (far + d),
  });
  const out = step(PORCH);
  return { door, path: [step(0), out, { ...out, [across]: street.pos }] };
}

/** Freier Streifen neben der Straße zu Häusern und zu Geräten im Freien. */
const VERGE = { house: 190, device: 170 };
const STEP = 20;

/**
 * Straße neben allen Häusern und Geräten, mit möglichst kurzen Wegen zu den
 * Haustüren (R-16). Folgt allein aus der Topologie: dieselbe Datei ergibt
 * dieselbe Straße. `devices` sind die Stellen der Geräte im Freien.
 */
export function streetOf(
  houses: readonly House[],
  at: (p: Point) => Spot,
  devices: readonly Point[],
  access: number,
): Street | undefined {
  const prints = houses.map((h) => printOf(h, at, access));
  /** Ein Weg quer durch ein anderes Haus zählt wie ein großer Umweg. */
  const blocked = (a: Point, b: Point, own: number) =>
    prints.some(
      (p, i) =>
        i !== own &&
        Math.max(a.x, b.x) > p.l - 60 &&
        Math.min(a.x, b.x) < p.r + 60 &&
        Math.max(a.y, b.y) > p.t - 60 &&
        Math.min(a.y, b.y) < p.b + 60,
    );
  let best: (Street & { cost: number }) | undefined;
  for (const along of ["x", "y"] as const) {
    const [lo, hi, across] =
      along === "x" ? (["t", "b", "y"] as const) : (["l", "r", "x"] as const);
    const from = Math.min(...prints.map((p) => p[lo])) - 900;
    const to = Math.max(...prints.map((p) => p[hi])) + 900;
    for (let pos = Math.round(from / STEP) * STEP; pos <= to; pos += STEP) {
      if (
        prints.some(
          (p) => pos > p[lo] - VERGE.house && pos < p[hi] + VERGE.house,
        ) ||
        devices.some((d) => Math.abs(d[across] - pos) < VERGE.device)
      )
        continue;
      // Am liebsten waagerecht vor den Häusern: so liegt sie beim Öffnen vorn im Bild
      let cost = along === "y" ? 600 : pos < (prints[0]?.t ?? 0) ? 700 : 0;
      houses.forEach((h, i) => {
        const [, a, b] = wayOf(h, at, { along, pos }).path;
        cost +=
          Math.hypot(a.x - b.x, a.y - b.y) + (blocked(a, b, i) ? 4000 : 0);
      });
      if (cost < (best?.cost ?? Infinity)) best = { along, pos, cost };
    }
  }
  return best && { along: best.along, pos: best.pos };
}
