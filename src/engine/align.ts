import { LIMITS } from "../schema";
import type { Node, Point, Rect, Topology, Zone } from "../schema";
import {
  containedNodes,
  containedZones,
  floorsOf,
  floorsWith,
  groundOf,
  holds,
} from "./zones";

interface Size {
  width: number;
  height: number;
}

const right = ({ x, w }: Rect) => x + w;
const bottom = ({ y, h }: Rect) => y + h;
const clamp = (v: number) => Math.max(-LIMITS.coord, Math.min(LIMITS.coord, v));

/** Stockwerke, die übereinander liegen, bekommen dieselbe linke Kante und Breite (M-5). */
export function alignFloors(t: Topology): Topology {
  const areas = new Map<string, Rect>();
  for (const floor of floorsOf(t.zones)) {
    if (areas.has(floor.id)) continue;
    // Stapel: Stockwerke des Hauses, die sich waagerecht überdecken, auch über Dritte
    const stack = [floor];
    for (const s of stack)
      stack.push(
        ...floorsWith(floor.area, t.zones).filter(
          (f) =>
            !stack.includes(f) &&
            f.area.x < right(s.area) &&
            s.area.x < right(f.area),
        ),
      );
    const x = Math.min(...stack.map((f) => f.area.x));
    const w = Math.max(...stack.map((f) => right(f.area))) - x;
    // Gebäudeflügel auf einer Ebene lägen sonst aufeinander
    const wings = new Set(stack.map((f) => f.level ?? 0)).size < stack.length;
    for (const f of stack)
      areas.set(f.id, wings ? f.area : { ...f.area, x, w });
  }
  return {
    ...t,
    zones: t.zones.map((z) => ({ ...z, area: areas.get(z.id) ?? z.area })),
  };
}

/** Kachel um ihre Mitte. */
interface Tile extends Point, Size {}

const within = (p: Point, t: Tile) =>
  Math.abs(p.x - t.x) <= t.width / 2 && Math.abs(p.y - t.y) <= t.height / 2;

/** Rechtwinkliger Weg durch die Punkte, `undefined` ohne Punkt zwischen den Kacheln. */
function straight(
  points: readonly Point[],
  a: Tile,
  b: Tile,
): Point[] | undefined {
  const path: Point[] = [];
  for (const p of points.filter((q) => !within(q, a) && !within(q, b))) {
    const from = path.at(-1) ?? a;
    // Vom Gerät weg zählt die Seite, aus der die Linie kommt (L-3)
    const [w, h] = path.length > 0 ? [1, 1] : [a.width, a.height];
    path.push(
      Math.abs(p.x - from.x) / w >= Math.abs(p.y - from.y) / h
        ? { x: p.x, y: from.y }
        : { x: from.x, y: p.y },
    );
  }
  while (path.length > 0 && within(path.at(-1) as Point, b)) path.pop();
  const last = path.at(-1);
  if (!last) return undefined;
  if (last.x !== b.x && last.y !== b.y) {
    const over = { x: b.x, y: last.y };
    const beside = { x: last.x, y: b.y };
    const flat = (path.at(-2) ?? a).y === last.y;
    // Geradeaus weiter spart eine Ecke, die Ecke darf aber nicht unter dem Gerät liegen
    const [first, second] = flat ? [over, beside] : [beside, over];
    path.push(within(first, b) ? second : first);
  }
  const kept: Point[] = [];
  path.forEach((p, i) => {
    const from = kept.at(-1) ?? a;
    const to = path[i + 1] ?? b;
    const line =
      (from.x === p.x && p.x === to.x) || (from.y === p.y && p.y === to.y);
    if (!line) kept.push(p);
  });
  // Ohne Gelenkpunkt liefe die Linie wieder automatisch (L-2)
  return kept.length > 0 ? kept : [last];
}

/** Linien mit eigenen Gelenkpunkten laufen nur noch waagerecht und senkrecht (M-6). */
export function straightenEdges(
  t: Topology,
  sizeOf: (n: Node) => Size,
): Topology {
  const tiles = new Map(
    t.nodes.map((n) => {
      const { width, height } = sizeOf(n);
      const { x, y } = n.position;
      return [n.id, { x: x + width / 2, y: y + height / 2, width, height }];
    }),
  );
  return {
    ...t,
    edges: t.edges.map((e) => {
      const [a, b] = e.ends.map((end) => tiles.get(end.node));
      if (!e.waypoints?.length || !a || !b) return e;
      const waypoints = straight(e.waypoints, a, b);
      return waypoints && waypoints.length <= LIMITS.waypoints
        ? { ...e, waypoints }
        : e;
    }),
  };
}

/** Abstand der Gebäude in einer Reihe, Platz für Namen und Verweise (B-1, B-8). */
const ROW_GAP = 200;

/** Fläche mit allem, was beim Verschieben mitkommt. */
interface Unit {
  area: Rect;
  ids: string[];
  dx: number;
  dy: number;
}

const placed = ({ area, dx, dy }: Unit): Rect => ({
  ...area,
  x: area.x + dx,
  y: area.y + dy,
});
const meet = (a: Rect, b: Rect) =>
  a.x < right(b) && b.x < right(a) && a.y < bottom(b) && b.y < bottom(a);

/**
 * Stellt die Gebäude nebeneinander, die Vorderkanten der Erdgeschosse auf einer Linie:
 * so stehen sie auch in der 3D-Ansicht in einer Reihe (M-7, R-2). `access` ist die Breite
 * des Treppenhauses.
 */
export function rowOfBuildings(
  t: Topology,
  size: Size,
  access: number,
): Topology {
  const taken = new Set<string>();
  const unit = (zone: Zone, inside: Zone[], area: Rect): Unit => {
    const ids = [
      ...[zone, ...inside].map((z) => z.id),
      ...containedNodes(zone, t.nodes, size).map((n) => n.id),
    ].filter((id) => !taken.has(id));
    for (const id of ids) taken.add(id);
    return { area, ids, dx: 0, dy: 0 };
  };

  const buildings = t.zones
    .filter((z) => z.kind === "gebaeude")
    .sort((a, b) => a.area.x - b.area.x || a.area.y - b.area.y)
    .map((z) => {
      const inside = containedZones(z, t.zones);
      const floors = floorsOf(inside);
      // Das Treppenhaus kann über das Gebäude hinausragen (B-15)
      const end = Math.max(
        right(z.area),
        ...floors.map((f) => right(f.area) + (f.access ? access : 0)),
      );
      return {
        ...unit(z, inside, { ...z.area, w: end - z.area.x }),
        front: bottom((groundOf(floors) ?? z).area),
      };
    });
  const [first] = buildings;
  if (!first || buildings.length < 2) return t;
  let x = first.area.x;
  for (const b of buildings) {
    b.dx = x - b.area.x;
    b.dy = first.front - b.front;
    x += b.area.w + ROW_GAP;
  }

  const middles = t.zones
    .filter((z) => z.kind === "gebaeude")
    .map(({ area }) => ({ x: area.x + area.w / 2, y: area.y + area.h / 2 }));
  const loose: Unit[] = [...t.zones]
    .sort((a, b) => b.area.w * b.area.h - a.area.w * a.area.h)
    .flatMap((z) =>
      // Eine Zone um ein ganzes Gebäude herum bleibt als Hintergrund stehen
      taken.has(z.id) || middles.some((m) => holds(z.area, m))
        ? []
        : [unit(z, containedZones(z, t.zones), z.area)],
    );
  for (const n of t.nodes)
    if (!taken.has(n.id))
      loose.push({
        area: { ...n.position, w: size.width, h: size.height },
        ids: [n.id],
        dx: 0,
        dy: 0,
      });

  // Was rechts von allen Gebäuden stand, bleibt rechts
  const edge = Math.max(...buildings.map((b) => right(b.area)));
  const grown = Math.max(0, x - ROW_GAP - edge);
  for (const u of loose) if (u.area.x >= edge) u.dx = grown;

  // Was unter einem Gebäude läge, rückt gemeinsam unter die Reihe, samt allem, was dort im Weg ist
  const row = buildings.map(placed);
  const below = Math.max(...row.map(bottom)) + ROW_GAP;
  const hit = new Set<Unit>();
  for (;;) {
    const top = Math.min(...[...hit].map((u) => u.area.y));
    for (const u of hit) u.dy = below - top;
    const blocked = [...row, ...[...hit].map(placed)];
    const more = loose.filter(
      (u) => !hit.has(u) && blocked.some((r) => meet(placed(u), r)),
    );
    if (more.length === 0) break;
    for (const u of more) hit.add(u);
  }

  const by = new Map(
    [...buildings, ...loose].flatMap((u) => u.ids.map((id) => [id, u])),
  );
  const shift = <T extends Point>(p: T, u: Unit | undefined): T => ({
    ...p,
    x: clamp(p.x + (u?.dx ?? 0)),
    y: clamp(p.y + (u?.dy ?? 0)),
  });
  return {
    ...t,
    zones: t.zones.map((z) => {
      const next = { ...z, area: shift(z.area, by.get(z.id)) };
      delete next.place;
      return next;
    }),
    nodes: t.nodes.map((n) => ({
      ...n,
      position: shift(n.position, by.get(n.id)),
    })),
    // Gelenkpunkte folgen dem Ende, dem sie näher sind
    edges: t.edges.map((e) =>
      e.waypoints
        ? {
            ...e,
            waypoints: e.waypoints.map((p, i, all) =>
              shift(p, by.get(e.ends[i < all.length / 2 ? 0 : 1].node)),
            ),
          }
        : e,
    ),
  };
}
