import type { Facility, Point, Rect, Topology, Zone } from "../schema";
import { buildingOf, floorsWith, groundOf, holds } from "./zones";

/** Ein Haus der 3D-Ansicht: ein Gebäude oder alle Stockwerke außerhalb eines Gebäudes (B-17). */
export interface House {
  /** ID der Gebäudezone, ohne sie die des Erdgeschosses. */
  id: string;
  zone: Zone | undefined;
  /** Von oben nach unten. */
  floors: Zone[];
  ground: Zone;
}

const middleOf = ({ x, y, w, h }: Rect): Point => ({
  x: x + w / 2,
  y: y + h / 2,
});

/** Häuser in der Reihenfolge ihrer Zonen. */
export function housesOf(zones: readonly Zone[]): House[] {
  const houses = new Map<string, House>();
  for (const z of zones) {
    if (z.kind !== "stockwerk") continue;
    const zone = buildingOf(z.area, zones);
    const floors = floorsWith(z.area, zones);
    const ground = groundOf(floors) ?? z;
    const id = zone?.id ?? ground.id;
    if (!houses.has(id)) houses.set(id, { id, zone, floors, ground });
  }
  return [...houses.values()];
}

/** Haus, in dem ein Punkt des Plans liegt. */
export const houseAt = (houses: readonly House[], p: Point) =>
  houses.find(
    ({ zone, floors }) =>
      (zone && holds(zone.area, p)) ?? floors.some((f) => holds(f.area, p)),
  );

/** Mitte eines Geräts oder einer Zone im Plan. */
export function centreOf(
  id: string,
  t: Pick<Topology, "nodes" | "zones">,
  size: { width: number; height: number },
): Point | undefined {
  const at = t.nodes.find((n) => n.id === id)?.position;
  if (at) return { x: at.x + size.width / 2, y: at.y + size.height / 2 };
  const zone = t.zones.find((z) => z.id === id);
  return zone && middleOf(zone.area);
}

/**
 * Art eines Hauses (B-21): die gewählte, sonst nach dem Namen, nach den Geräten
 * (Server ohne Arbeitsplatz) und der Zahl der Stockwerke. `kinds` nennt je Gerät
 * im Haus, ob es ein Arbeitsplatz ist.
 */
export function facilityOf(
  { zone, floors }: House,
  workplaces: readonly boolean[],
): Facility {
  if (zone?.facility) return zone.facility;
  const name = zone?.label ?? "";
  if (
    /rechenzentrum/i.test(name) ||
    (workplaces.length > 0 && !workplaces.includes(true))
  )
    return "rechenzentrum";
  return /klinik|krankenhaus/i.test(name) ||
    new Set(floors.map((f) => f.level)).size >= 3
    ? "klinik"
    : "praxis";
}

/** Höhe eines Stockwerks am geschlossenen Haus, in Plankoordinaten: höher als die Innenwände, so lassen sich Stockwerke zählen. */
export const STOREY = 170;
