import type { Point } from "../../schema";

export interface Box {
  cx: number;
  cy: number;
  hw: number;
  hh: number;
}

export type Route = "curve" | "ortho";

type Side = "r" | "l" | "t" | "b";

const OPP: Record<Side, Side> = { r: "l", l: "r", t: "b", b: "t" };

const sideOf = (a: Box, b: Box): Side => {
  const dx = b.cx - a.cx;
  const dy = b.cy - a.cy;
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? "r" : "l";
  return dy > 0 ? "b" : "t";
};

const attach = (n: Box, s: Side): Point =>
  s === "r"
    ? { x: n.cx + n.hw, y: n.cy }
    : s === "l"
      ? { x: n.cx - n.hw, y: n.cy }
      : s === "b"
        ? { x: n.cx, y: n.cy + n.hh }
        : { x: n.cx, y: n.cy - n.hh };

/** Abstand der Sammelschiene vom Gerät mit den meisten Kanten (Mockup `busX`/`busY`). */
const BUS = 40;

/** Linienzug von Gerät zu Gerät durch die Gelenkpunkte (L-3); ohne Punkte `null`. */
export function polyline(
  a: Box,
  b: Box,
  waypoints: readonly Point[],
): Point[] | null {
  const first = waypoints[0];
  const last = waypoints[waypoints.length - 1];
  if (!first || !last) return null;
  const dot = (p: Point): Box => ({ cx: p.x, cy: p.y, hw: 0, hh: 0 });
  return [
    attach(a, sideOf(a, dot(first))),
    ...waypoints,
    attach(b, sideOf(b, dot(last))),
  ];
}

/** Abschnitte, in die `tracePath` eine Kurve zerlegt. */
const CURVE_PARTS = 24;

/** Weg von `routePath` als Linienzug, Kurven in kurzen Abschnitten. */
export function tracePath(d: string): Point[] {
  const n = (d.match(/-?[\d.]+/g) ?? []).map(Number);
  const pts = n.flatMap((x, i) => (i % 2 ? [] : [{ x, y: n[i + 1] ?? 0 }]));
  const [a, b, c, e] = pts;
  if (!d.includes("C") || !a || !b || !c || !e) return pts;
  return Array.from({ length: CURVE_PARTS + 1 }, (_, i) => {
    const t = i / CURVE_PARTS;
    const u = 1 - t;
    const at = (k: "x" | "y") =>
      u ** 3 * a[k] +
      3 * u * u * t * b[k] +
      3 * u * t * t * c[k] +
      t ** 3 * e[k];
    return { x: at("x"), y: at("y") };
  });
}

const stretch = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

export const lineLength = (line: readonly Point[]): number =>
  line.reduce((sum, p, i) => sum + stretch(line[i - 1] ?? p, p), 0);

/** Punkt auf dem Linienzug, `share` von 0 (Anfang) bis 1 (Ende). */
export function pointOn(
  line: readonly Point[],
  share: number,
): Point | undefined {
  let left = share * lineLength(line);
  for (const [i, b] of line.entries()) {
    const a = line[i - 1];
    if (!a) continue;
    const part = stretch(a, b);
    if (part > 0 && left <= part) {
      const t = left / part;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
    left -= part;
  }
  return line.at(-1);
}

/** Index des Abschnitts des Linienzugs, der `p` am nächsten liegt. */
export function nearestSegment(line: readonly Point[], p: Point): number {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const s = line[i] as Point;
    const e = line[i + 1] as Point;
    const dx = e.x - s.x;
    const dy = e.y - s.y;
    const len = dx * dx + dy * dy;
    const t = len
      ? Math.max(0, Math.min(1, ((p.x - s.x) * dx + (p.y - s.y) * dy) / len))
      : 0;
    const d = Math.hypot(p.x - (s.x + t * dx), p.y - (s.y + t * dy));
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

/**
 * Weg einer Kante zwischen den Seitenmitten zweier Geräte (Mockup `edgePath`):
 * `curve` als Kurve, `ortho` rechtwinklig. Bei `ortho` laufen alle Kanten eines
 * Geräts über dieselbe Schiene vor dessen Seite (`hub`, „Gebündelt“).
 * `mid` ist der Punkt für das Label. Mit `waypoints` (FR-23) läuft die Linie
 * als Linienzug durch diese Punkte, die Kantenführung gilt dann nicht.
 */
export function routePath(
  a: Box,
  b: Box,
  route: Route,
  hub: "a" | "b" = "a",
  waypoints: readonly Point[] = [],
  labelAtStart = false,
): { d: string; mid: Point } {
  const pt = (p: Point) => `${String(p.x)},${String(p.y)}`;
  const pts = polyline(a, b, waypoints);
  if (pts) {
    // Mitte des mittleren Abschnitts, damit das Label auf der Linie liegt
    // Im Steigschacht liegen viele Leitungen nebeneinander (B-4): dort steht es am ersten Abschnitt
    const i = labelAtStart ? 0 : Math.floor((pts.length - 1) / 2);
    const [s, e] = [pts[i] as Point, pts[i + 1] as Point];
    return {
      d: `M ${pts.map(pt).join(" L ")}`,
      mid: { x: (s.x + e.x) / 2, y: (s.y + e.y) / 2 },
    };
  }
  const sa = sideOf(a, b);
  const p1 = attach(a, sa);
  const p2 = attach(b, OPP[sa]);
  const horiz = sa === "r" || sa === "l";
  if (route === "ortho") {
    const h = hub === "a" ? a : b;
    const hs = hub === "a" ? sa : OPP[sa];
    const bus = (p: number, side: Side) =>
      side === "l" || side === "t" ? p - BUS : p + BUS;
    if (horiz) {
      const mx = bus(h.cx + (hs === "l" ? -h.hw : h.hw), hs);
      const mid = { x: mx, y: (p1.y + p2.y) / 2 };
      return {
        d: `M ${pt(p1)} L ${pt({ x: mx, y: p1.y })} L ${pt({ x: mx, y: p2.y })} L ${pt(p2)}`,
        mid,
      };
    }
    const my = bus(h.cy + (hs === "t" ? -h.hh : h.hh), hs);
    return {
      d: `M ${pt(p1)} L ${pt({ x: p1.x, y: my })} L ${pt({ x: p2.x, y: my })} L ${pt(p2)}`,
      mid: { x: (p1.x + p2.x) / 2, y: my },
    };
  }
  const off = horiz
    ? Math.max(50, Math.abs(p2.x - p1.x) * 0.42)
    : Math.max(44, Math.abs(p2.y - p1.y) * 0.42);
  const sign = (horiz ? p2.x > p1.x : p2.y > p1.y) ? off : -off;
  const c1 = horiz ? { x: p1.x + sign, y: p1.y } : { x: p1.x, y: p1.y + sign };
  const c2 = horiz ? { x: p2.x - sign, y: p2.y } : { x: p2.x, y: p2.y - sign };
  return {
    d: `M ${pt(p1)} C ${pt(c1)} ${pt(c2)} ${pt(p2)}`,
    // Kurvenpunkt bei t = 0,5
    mid: {
      x: (p1.x + 3 * c1.x + 3 * c2.x + p2.x) / 8,
      y: (p1.y + 3 * c1.y + 3 * c2.y + p2.y) / 8,
    },
  };
}
