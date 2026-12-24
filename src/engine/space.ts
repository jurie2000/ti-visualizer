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
}

/**
 * Lage im Raum (R-2): Jedes Gebäude steht dort, wo sein Erdgeschoss im Plan liegt,
 * die übrigen Stockwerke liegen mit `gap` Abstand darüber und darunter.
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
    const floor =
      floors.find((f) => holds(f.area, p)) ??
      (buildingOf(at, zones) && groundOf(floorsWith(at, zones)));
    const by = floor && spots.get(floor.id);
    return { x: p.x + (by?.x ?? 0), y: p.y + (by?.y ?? 0), up: by?.up ?? 0 };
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
