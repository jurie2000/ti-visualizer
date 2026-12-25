import type { Point, Topology, Zone } from "../schema";
import {
  buildingOf,
  containedNodes,
  containedZones,
  floorsOf,
  floorsWith,
  groundOf,
  holds,
} from "./zones";

export interface Spot extends Point {
  /** Höhe über dem Boden, negativ im Untergeschoss. */
  up: number;
  /** Drehung im Uhrzeigersinn, Bogenmaß. */
  turn: number;
}

/** Dreht im Uhrzeigersinn um den Ursprung (y zeigt im Plan nach unten). */
export const rotate = ({ x, y }: Point, turn: number): Point => ({
  x: x * Math.cos(turn) - y * Math.sin(turn),
  y: x * Math.sin(turn) + y * Math.cos(turn),
});

/**
 * Lage im Raum (R-2): Jedes Gebäude steht dort, wo sein Erdgeschoss im Plan liegt,
 * die übrigen Stockwerke liegen mit `gap` Abstand darüber und darunter.
 * Versatz und Drehung um die Mitte des Erdgeschosses kommen dazu (R-10).
 * `x` und `y` bleiben Plankoordinaten, alles außerhalb steht auf dem Boden.
 */
export function spaceOf(zones: readonly Zone[], gap: number) {
  const floors = floorsOf(zones);
  const spots = new Map(
    floors.map((floor) => {
      const own = floorsWith(floor.area, zones);
      const ground = groundOf(own) ?? floor;
      const levels = [...new Set(own.map((f) => f.level ?? 0))];
      // Stockwerke einer Ebene behalten ihre Lage zueinander, das erste richtet die Ebene aus
      const first = own.find((f) => f.level === floor.level) ?? floor;
      return [
        floor.id,
        {
          x: ground.area.x - first.area.x,
          y: ground.area.y - first.area.y,
          up:
            (levels.indexOf(ground.level ?? 0) -
              levels.indexOf(floor.level ?? 0)) *
            gap,
        },
      ];
    }),
  );
  return (p: Point): Spot => {
    const at = { x: p.x, y: p.y, w: 0, h: 0 };
    // Der Hausanschluss liegt neben den Stockwerken, auf Höhe des Erdgeschosses (B-19)
    const building = buildingOf(at, zones);
    const ground = building && groundOf(floorsWith(at, zones));
    const floor = floors.find((f) => holds(f.area, p)) ?? ground;
    const by = floor && spots.get(floor.id);
    const [x, y, up] = [p.x + (by?.x ?? 0), p.y + (by?.y ?? 0), by?.up ?? 0];
    if (!ground || !building.place) return { x, y, up, turn: 0 };
    const { dx, dy } = building.place;
    const turn = (building.place.turn * Math.PI) / 180;
    const { area } = ground;
    const pivot = { x: area.x + area.w / 2, y: area.y + area.h / 2 };
    const r = rotate({ x: x - pivot.x, y: y - pivot.y }, turn);
    return { x: pivot.x + r.x + dx, y: pivot.y + r.y + dy, up, turn };
  };
}

/** Abstand der Stockwerke im Raum, bei dem man beim schrägen Blick in jedes hineinsieht. */
export const spaceGap = (zones: readonly Zone[]) =>
  Math.max(
    260,
    ...floorsOf(zones).map(({ area }) =>
      Math.round(Math.min(area.w, area.h) * 0.6),
    ),
  );

/**
 * Deckkraft je Element, wenn ein Gebäude oder Stockwerk gewählt ist (R-5): Gewähltes
 * bleibt kräftig, anderes blass. Stockwerke darüber fehlen, sie verdeckten den Blick.
 */
export function weightsOf(
  t: Pick<Topology, "nodes" | "zones">,
  shownId: string | undefined,
  size: { width: number; height: number },
): (id: string) => number {
  const shown = t.zones.find((z) => z.id === shownId);
  if (!shown) return () => 1;
  const inside = (z: Zone) => [
    z.id,
    ...containedZones(z, t.zones).map((c) => c.id),
    ...containedNodes(z, t.nodes, size).map((n) => n.id),
  ];
  const full = new Set(inside(shown));
  const above = new Set(
    shown.kind === "stockwerk"
      ? floorsWith(shown.area, t.zones)
          .filter((z) => (z.level ?? 0) > (shown.level ?? 0))
          .flatMap(inside)
      : [],
  );
  return (id) => (full.has(id) ? 1 : above.has(id) ? 0 : 0.2);
}
