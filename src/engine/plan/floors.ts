import { LIMITS } from "../../schema";
import type { Point, Rect, Topology, Zone } from "../../schema";
import {
  centerOf,
  containedNodes,
  containedZones,
  floorName,
  floorsOf,
  floorsWith,
  holds,
  middleOf,
} from "./zones";

/** Abstand der Stockwerke zur Gebäudekante: links steht ihr Name, rechts der Weg nach oben (B-15). */
const EDGE = { left: 110, right: 160, y: 30 };
/** Abstand zwischen zwei Stockwerken. */
const GAP = 50;
export const LEVELS = { min: -9, max: 99 };

/** Fläche des ersten Stockwerks in einem Gebäude (B-22); in einem kleinen schrumpft der Rand mit. */
function groundArea({ x, y, w, h }: Rect): Rect {
  const left = Math.round(Math.min(EDGE.left, w * 0.2));
  const right = Math.round(Math.min(EDGE.right, w * 0.25));
  const edge = Math.round(Math.min(EDGE.y, h * 0.1));
  return { x: x + left, y: y + edge, w: w - left - right, h: h - 2 * edge };
}

/** Ebene, die das nächste Stockwerk darüber (1) oder darunter (-1) bekommt; `undefined` außerhalb der Grenzen. */
export function levelBeyond(floors: readonly Zone[], dir: 1 | -1) {
  const levels = floors.map((f) => f.level ?? 0);
  const level =
    dir > 0 ? Math.max(-1, ...levels) + 1 : Math.min(1, ...levels) - 1;
  return level < LEVELS.min || level > LEVELS.max ? undefined : level;
}

/** Treppenhaus oder Fahrstuhl des Gebäudes (B-15): neue Stockwerke übernehmen ihn. */
export const accessOf = (floors: readonly Zone[]) =>
  floors.find((z) => z.access)?.access;

/** Steht auf der Nachbarebene schon ein Stockwerk über oder unter diesem? Ein Gebäudeflügel daneben zählt nicht. */
export const levelTaken = (floor: Zone, zones: readonly Zone[], dir: 1 | -1) =>
  floorsWith(floor.area, zones).some(
    (f) =>
      f.level === (floor.level ?? 0) + dir &&
      f.area.x < floor.area.x + floor.area.w &&
      floor.area.x < f.area.x + f.area.w,
  );

/**
 * Setzt ein Stockwerk über das oberste oder unter das unterste eines Gebäudes
 * (B-22). Fehlt dort Platz, wächst das Gebäude, und alles darunter rückt nach.
 */
export function withFloor(
  t: Topology,
  building: Zone,
  dir: 1 | -1,
  id: string,
  size: { width: number; height: number },
): Topology {
  const contents = containedZones(building, t.zones);
  const floors = floorsOf(contents);
  const level = levelBeyond(floors, dir);
  if (level === undefined) return t;
  const next = dir > 0 ? floors[0] : floors.at(-1);
  const top = building.area.y;
  const bottom = top + building.area.h;
  const area = next ? { ...next.area } : groundArea(building.area);
  let grow = 0;
  if (next) {
    const { y, h } = next.area;
    const free = dir > 0 ? y - top : bottom - (y + h);
    grow = Math.max(0, h + GAP + EDGE.y - free);
    // Nach oben wächst das Gebäude nicht: sein Inhalt rückt nach unten
    area.y = dir > 0 ? y + grow - GAP - h : y + h + GAP;
  }
  const inside = new Set([
    ...contents.map((z) => z.id),
    ...containedNodes(building, t.nodes, size).map((n) => n.id),
  ]);
  // Eine Fläche um das Gebäude wächst mit
  const around = (z: Zone) =>
    z === building ||
    (!z.kind && holds(z.area, middleOf(building.area)) && !inside.has(z.id));
  // Was in einer Fläche liegt, die schon neben dem Gebäude beginnt, bleibt bei ihr
  const beside = t.zones.filter((z) => z.area.y < bottom && !around(z));
  const down = (y: number) => Math.min(LIMITS.coord, y + grow);
  const moves = (own: string, y: number, centre: Point) =>
    inside.has(own)
      ? dir > 0
      : y >= bottom && !beside.some((z) => holds(z.area, centre));
  const moved = new Set(
    t.nodes
      .filter((n) => moves(n.id, n.position.y, centerOf(n, size)))
      .map((n) => n.id),
  );
  const zones = t.zones.map((z) =>
    around(z)
      ? { ...z, area: { ...z.area, h: z.area.h + grow } }
      : moves(z.id, z.area.y, middleOf(z.area))
        ? { ...z, area: { ...z.area, y: down(z.area.y) } }
        : z,
  );
  const access = accessOf(floors);
  return {
    ...t,
    zones: [
      ...zones,
      {
        id,
        label: floorName(level),
        kind: "stockwerk",
        level,
        withContents: true,
        ...(access && { access }),
        tone: "neutral",
        area,
      },
    ],
    nodes: t.nodes.map((n) =>
      moved.has(n.id)
        ? { ...n, position: { ...n.position, y: down(n.position.y) } }
        : n,
    ),
    edges: t.edges.map((e) =>
      e.waypoints && e.ends.every((end) => moved.has(end.node))
        ? {
            ...e,
            waypoints: e.waypoints.map((p) => ({ ...p, y: down(p.y) })),
          }
        : e,
    ),
  };
}
