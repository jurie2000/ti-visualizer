import {
  centreOf,
  guessFacility,
  houseAt,
  housesOf,
  type House,
} from "../../engine/houses";
import { spaceOf } from "../../engine/space";
import { streetOf } from "../../engine/street";
import type { Catalog, Facility, Node, Topology, Zone } from "../../schema";
import { ACCESS_SIZE, NODE_SIZE } from "../deviceStyle";
import { serviceOf, type Service } from "./devices";
import type { Outdoor } from "./ground";

/** Häuser mit ihrer Art, Betriebsgebäude der Dienste und Geräte im Freien. */
export function siteOf(topology: Topology, catalog: Catalog) {
  const houses = housesOf(topology.zones);
  const typeOf = (id: string) => catalog.deviceTypes.find((d) => d.id === id);
  const inside = new Map<House, Node[]>();
  const services = new Map<string, Service>();
  const devices: Outdoor[] = [];
  /** Haus je Gerät, Raum und Stockwerk. */
  const homes = new Map<string, string>();
  for (const z of topology.zones) {
    const at = centreOf(z.id, topology, NODE_SIZE);
    const home = z.kind !== "gebaeude" && at && houseAt(houses, at);
    if (home) homes.set(z.id, home.id);
  }
  for (const node of topology.nodes) {
    const { id, type } = node;
    const at = centreOf(id, topology, NODE_SIZE);
    if (!at) continue;
    const home = houseAt(houses, at);
    const { category = "" } = typeOf(type) ?? {};
    if (home) {
      homes.set(id, home.id);
      inside.set(home, [...(inside.get(home) ?? []), node]);
      continue;
    }
    const service = serviceOf(type, category);
    if (service) services.set(id, service);
    devices.push({
      id,
      ...at,
      site:
        type === "kk" || type === "internet"
          ? "alone"
          : service
            ? "ti"
            : "local",
    });
  }
  return {
    houses,
    facilities: new Map<string, Facility>(
      houses.map((h) => [
        h.id,
        h.zone?.facility ??
          guessFacility(h, inside.get(h) ?? [], catalog).facility,
      ]),
    ),
    homes,
    services,
    devices,
  };
}
export type Site = ReturnType<typeof siteOf>;

/** Straße für die gespeicherte Topologie (R-16). */
export const roadOf = ({ houses, devices }: Site, zones: readonly Zone[]) =>
  houses.length > 0
    ? streetOf(houses, spaceOf(zones, 0), devices, ACCESS_SIZE)
    : undefined;
