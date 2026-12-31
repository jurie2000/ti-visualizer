import {
  centreOf,
  facilitiesOf,
  houseAt,
  housesOf,
} from "../../engine/plan/houses";
import { spaceOf } from "../../engine/plan/space";
import { streetOf } from "../../engine/plan/street";
import type { Catalog, Topology, Zone } from "../../schema";
import { ACCESS_SIZE, NODE_SIZE } from "../../engine/plan/sizes";
import { serviceOf, type Service } from "./devices";
import type { Outdoor } from "./landscape/ground";
import { deviceOf } from "../../engine/network/devices";

/** Häuser mit ihrer Art, Betriebsgebäude der Dienste und Geräte im Freien. */
export function siteOf(topology: Topology, catalog: Catalog) {
  const houses = housesOf(topology.zones);
  const typeOf = (id: string) => deviceOf(id, catalog);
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
    facilities: facilitiesOf(houses, topology, catalog, NODE_SIZE),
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
