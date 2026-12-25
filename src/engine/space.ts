import { LIMITS } from "../schema";
import type { Place, Point, Topology, Zone } from "../schema";
import { STOREY } from "./houses";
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
 * die übrigen Stockwerke liegen mit `gap` Abstand darüber und darunter. Das unterste
 * steht auf dem Boden, sonst läge das Untergeschoss unter der Wiese. Bei Häusern in
 * `closed` steht das Erdgeschoss auf dem Boden, die Stockwerke liegen dicht (R-15).
 * Versatz und Drehung um die Mitte des Erdgeschosses kommen dazu (R-10).
 * `x` und `y` bleiben Plankoordinaten, alles außerhalb steht auf dem Boden.
 */
export function spaceOf(
  zones: readonly Zone[],
  gap: number,
  closed: ReadonlySet<string> = new Set(),
) {
  const floors = floorsOf(zones);
  const spots = new Map(
    floors.map((floor) => {
      const own = floorsWith(floor.area, zones);
      const ground = groundOf(own) ?? floor;
      const levels = [...new Set(own.map((f) => f.level ?? 0))];
      // Stockwerke einer Ebene behalten ihre Lage zueinander, das erste richtet die Ebene aus
      const first = own.find((f) => f.level === floor.level) ?? floor;
      const level = levels.indexOf(floor.level ?? 0);
      return [
        floor.id,
        {
          x: ground.area.x - first.area.x,
          y: ground.area.y - first.area.y,
          up: closed.has(buildingOf(floor.area, zones)?.id ?? ground.id)
            ? (levels.indexOf(ground.level ?? 0) - level) * STOREY
            : (levels.length - 1 - level) * gap,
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

/** Grundfläche eines Stockwerks im Raum: Mitte, halbe Seiten und Drehung. */
interface Block extends Point {
  w: number;
  h: number;
  turn: number;
}

/** Freier Streifen zwischen zwei Gebäuden. */
const ALLEY = 40;

/** Zwei gedrehte Rechtecke überschneiden sich, wenn sie sich auf jeder ihrer Achsen überdecken. */
function overlap(a: Block, b: Block): boolean {
  const reach = (of: Block, turn: number) =>
    of.w * Math.abs(Math.cos(of.turn - turn)) +
    of.h * Math.abs(Math.sin(of.turn - turn));
  return [a.turn, b.turn].every((turn) =>
    [turn, turn + Math.PI / 2].every(
      (axis) =>
        // Gerundet, sonst zählt ein Rechenrest als Überschneidung
        Math.round(
          Math.abs(
            (b.x - a.x) * Math.cos(axis) + (b.y - a.y) * Math.sin(axis),
          ) -
            reach(a, axis) -
            reach(b, axis),
        ) < ALLEY,
    ),
  );
}

/** Prüft für das Gebäude `id` an `place`, ob es um `dx`, `dy` versetzt frei stünde. `access` ist die Breite des Treppenhauses. */
function room(
  zones: readonly Zone[],
  id: string,
  place: Place,
  access: number,
) {
  const moved = zones.map((z) => (z.id === id ? { ...z, place } : z));
  const at = spaceOf(moved, 0);
  const own: Block[] = [];
  const others: Block[] = [];
  for (const { area, access: way } of floorsOf(moved)) {
    const { x, y, turn } = at({
      x: area.x + area.w / 2,
      y: area.y + area.h / 2,
    });
    // Treppenhaus und Fahrstuhl stehen rechts am Stockwerk (B-15)
    const side = way ? access / 2 : 0;
    const off = rotate({ x: side, y: 0 }, turn);
    (buildingOf(area, moved)?.id === id ? own : others).push({
      x: x + off.x,
      y: y + off.y,
      w: area.w / 2 + side,
      h: area.h / 2,
      turn,
    });
  }
  return (dx: number, dy: number) =>
    !own.some((a) =>
      others.some((b) => overlap({ ...a, x: a.x + dx, y: a.y + dy }, b)),
    );
}

/** Steht das Gebäude `id` an `place` neben allen anderen (R-11)? */
export const isFree = (
  zones: readonly Zone[],
  id: string,
  place: Place,
  access: number,
) => room(zones, id, place, access)(0, 0);

/** `place` selbst, wenn dort frei ist, sonst die nächste freie Stelle mit derselben Drehung (R-11). */
export function freePlace(
  zones: readonly Zone[],
  id: string,
  place: Place,
  access: number,
): Place {
  const free = room(zones, id, place, access);
  if (free(0, 0)) return place;
  const [step, ways] = [10, 32];
  for (let far = step; far <= LIMITS.coord; far += step)
    for (let i = 0; i < ways; i++) {
      const way = (i * 2 * Math.PI) / ways;
      const [dx, dy] = [
        Math.round(far * Math.cos(way)),
        Math.round(far * Math.sin(way)),
      ];
      if (free(dx, dy))
        return { ...place, dx: place.dx + dx, dy: place.dy + dy };
    }
  return place;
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
