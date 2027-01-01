import type {
  Catalog,
  Facility,
  Node,
  Point,
  Topology,
  Zone,
} from "../../schema";
import {
  buildingOf,
  centerOf,
  floorsWith,
  groundOf,
  holds,
  middleOf,
} from "./zones";
import { hasCapability } from "../network/devices";

/** Ein Haus der 3D-Ansicht: ein Gebäude oder alle Stockwerke außerhalb eines Gebäudes (B-17). */
export interface House {
  /** ID der Gebäudezone, ohne sie die des Erdgeschosses. */
  id: string;
  zone: Zone | undefined;
  /** Von oben nach unten. */
  floors: Zone[];
  ground: Zone;
}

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
  const node = t.nodes.find((n) => n.id === id);
  if (node) return centerOf(node, size);
  const zone = t.zones.find((z) => z.id === id);
  return zone && middleOf(zone.area);
}

/** Name des Gebäudes um ein Gerät, ohne Gebäude der seiner Zone ohne Art. */
export function houseName(
  id: string,
  t: Pick<Topology, "nodes" | "zones">,
  size: { width: number; height: number },
): string | undefined {
  const middle = centreOf(id, t, size);
  const around = t.zones.filter((z) => middle && holds(z.area, middle));
  return (
    around.find((z) => z.kind === "gebaeude") ?? around.find((z) => !z.kind)
  )?.label;
}

const WORDS: [RegExp, Facility][] = [
  [/rechenzentrum|datacenter/gi, "rechenzentrum"],
  [
    /krankenhaus|klinik|spital|hospital|pflegeheim|seniorenheim|hospiz/gi,
    "klinik",
  ],
  [
    /praxis|mvz|versorgungszentrum|apotheke|sanitätshaus|physio|hebamme|geburtshaus/gi,
    "praxis",
  ],
];

/** Erstes Wort mit einem Hinweis; im zusammengesetzten Wort zählt der hintere Teil (Krankenhausapotheke). */
function hintIn(text = "") {
  for (const word of text.split(/[^\p{L}\d-]+/u)) {
    const hits = WORDS.flatMap(([words, facility]) =>
      [...word.matchAll(words)].map((m) => ({
        end: m.index + m[0].length,
        facility,
      })),
    );
    const last = hits.sort((a, b) => b.end - a.end)[0];
    if (last) return { facility: last.facility, word };
  }
  return undefined;
}

/** Einrichtungen mit Betten (K-14), alle übrigen sehen aus wie eine Praxis. */
const WARDS: readonly (string | undefined)[] = [
  "oid_krankenhaus",
  "oid_institution-vorsorge-reha",
  "oid_institution-pflege",
];

/**
 * Vorschlag für die Art eines Hauses (B-21) und woran er zu erkennen ist: Name,
 * Beschreibung, Einrichtungsart der SMC-B, Geräte ohne Arbeitsplatz, Zahl der Stockwerke.
 */
export function guessFacility(
  { zone, floors }: Pick<House, "zone" | "floors">,
  nodes: readonly Node[],
  catalog: Pick<Catalog, "deviceTypes" | "institutions">,
): { facility: Facility; why: string } {
  const name = hintIn(zone?.label);
  if (name)
    return {
      facility: name.facility,
      why: `Erkannt am Namen: „${name.word}“`,
    };
  const text = hintIn(zone?.description);
  if (text)
    return {
      facility: text.facility,
      why: `Erkannt an der Beschreibung: „${text.word}“`,
    };
  // Eine HSM-B im Rechenzentrum gehört der Einrichtung, die es nutzt (K-10)
  const owner = nodes
    .flatMap((n) => n.cards ?? [])
    .flatMap((c) => (c.kind === "smcb" ? (c.institution ?? []) : []))[0];
  if (owner)
    return {
      facility: WARDS.includes(owner) ? "klinik" : "praxis",
      why: `Erkannt an der SMC-B: ${catalog.institutions.types.find((t) => t.id === owner)?.name ?? owner}`,
    };
  const workplace = (n: Node) => hasCapability(n.type, catalog, "workplace");
  if (nodes.length > 0 && !nodes.some(workplace))
    return {
      facility: "rechenzentrum",
      why: "Erkannt an Geräten ohne Arbeitsplatz",
    };
  const levels = new Set(floors.map((f) => f.level)).size;
  return levels >= 3
    ? { facility: "klinik", why: `Erkannt an ${String(levels)} Stockwerken` }
    : { facility: "praxis", why: "Noch kein Hinweis, daher Praxis" };
}

/** Art je Haus, `size` ist die Größe eines Geräts im Plan. */
export function facilitiesOf(
  houses: readonly House[],
  { nodes }: Pick<Topology, "nodes">,
  catalog: Pick<Catalog, "deviceTypes" | "institutions">,
  size: { width: number; height: number },
): Map<string, Facility> {
  const inside = new Map<House | undefined, Node[]>();
  for (const node of nodes) {
    const home = houseAt(houses, centerOf(node, size));
    inside.set(home, [...(inside.get(home) ?? []), node]);
  }
  return new Map(
    houses.map((h) => [
      h.id,
      h.zone?.facility ??
        guessFacility(h, inside.get(h) ?? [], catalog).facility,
    ]),
  );
}

/** Zahl der Ebenen, die man von außen sieht. */
export const levelsAbove = ({ floors, ground }: House) =>
  new Set(
    floors.map((f) => f.level ?? 0).filter((l) => l >= (ground.level ?? 0)),
  ).size;

/** Auf dem Dach einer großen Klinik liegt ein Landeplatz (R-15, S-6). */
export const hasHelipad = (house: House, facility: Facility | undefined) => {
  const { w = 0, h = 0 } = house.floors[0]?.area ?? {};
  return facility === "klinik" && levelsAbove(house) > 2 && w > 600 && h > 260;
};

/** Höhe eines Stockwerks am geschlossenen Haus, in Plankoordinaten: höher als die Innenwände, so lassen sich Stockwerke zählen. */
export const STOREY = 170;
