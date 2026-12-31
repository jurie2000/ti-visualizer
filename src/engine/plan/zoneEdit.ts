import {
  LIMITS,
  ZoneKind,
  type Access,
  type Door,
  type Facility,
  type Place,
  type Point,
  type Rect,
  type Topology,
  type Zone,
  type ZoneShape,
} from "../../schema";
import { accessOf, withFloor } from "./floors";
import { freeId } from "../network/names";
import { clampCoord, NODE_SIZE } from "./sizes";
import {
  containedNodes,
  containedZones,
  corridorOf,
  floorName,
  floorsOf,
  floorsWith,
} from "./zones";

export interface ZonePatch {
  label?: string;
  tone?: Zone["tone"];
  shape?: ZoneShape;
  /** Ebene eines Stockwerks (B-2); ein Name aus der Vorgabe zieht mit. */
  level?: number;
  /** Tür eines Raums (B-14). */
  door?: Door;
  /** Treppenhaus oder Fahrstuhl (B-15), gilt für alle Stockwerke; `none` entfernt ihn. */
  access?: Access | "none";
  /** Platz eines Gebäudes in der 3D-Ansicht (R-10). */
  place?: Place;
  /** Art eines Gebäudes (B-21), `auto` überlässt sie dem Vorschlag. */
  facility?: Facility | "auto";
  /** Eigener Beschreibungstext (leer löscht ihn, dann gilt die Standardbeschreibung). */
  description?: string;
  /** Verschieben mit den Geräten in der Zone. */
  withContents?: boolean;
  /** Größe und Lage (Ziehen an den Ecken und Kanten). */
  x?: number;
  y?: number;
  w?: number;
  h?: number;
}

/** Entfernt Geräte samt ihren Verbindungen. K-10: ein HSM-B ohne Software bleibt stecken, nur die Zuordnung entfällt. */
export const withoutNodes = (
  t: Topology,
  gone: ReadonlySet<string>,
): Topology => ({
  ...t,
  nodes: t.nodes
    .filter((n) => !gone.has(n.id))
    .map((n) =>
      n.cards?.some(
        (c) => c.kind === "hsmb" && c.software && gone.has(c.software),
      )
        ? {
            ...n,
            cards: n.cards.map((c) =>
              c.kind === "hsmb" && c.software && gone.has(c.software)
                ? { kind: c.kind, expires: c.expires, id: c.id }
                : c,
            ),
          }
        : n,
    ),
  edges: t.edges.filter((e) => e.ends.every((end) => !gone.has(end.node))),
});

/** Ein neues Stockwerk kommt oben auf sein Gebäude, unter dem untersten gezeichnet darunter, das erste ist das Erdgeschoss (B-2, B-17). */
const nextLevel = (area: Rect, floors: readonly Zone[]) => {
  const levels = floors.map((z) => z.level ?? 0);
  const min = Math.min(...levels);
  const lowest = floors.find((z) => (z.level ?? 0) === min);
  const below =
    lowest && area.y + area.h / 2 > lowest.area.y + lowest.area.h && min > -9;
  return below ? min - 1 : Math.min(99, Math.max(-1, ...levels) + 1);
};

/** Vorgabe für den Namen eines Gebäudes, damit die Leiste mehrere unterscheidet. */
const buildingName = (zones: readonly Zone[]) =>
  `Gebäude ${String(zones.filter((z) => z.kind === "gebaeude").length + 1)}`;

/** Legt eine Zone an (FR-15). */
export function withZone(
  t: Topology,
  id: string,
  area: Rect,
  label?: string,
  tool?: ZoneShape | ZoneKind,
): Topology {
  const kind = ZoneKind.safeParse(tool).data;
  const shape = kind ? undefined : (tool as ZoneShape | undefined);
  const floors = floorsWith(area, t.zones);
  const level = kind === "stockwerk" ? nextLevel(area, floors) : undefined;
  const access = kind === "stockwerk" ? accessOf(floors) : undefined;
  const name =
    label ??
    (level !== undefined
      ? floorName(level)
      : kind === "gebaeude"
        ? buildingName(t.zones)
        : undefined);
  // Ein Raum unterhalb des Flurs öffnet sich nach oben (B-20)
  const home = t.zones.find(
    (z) =>
      z.kind === "stockwerk" &&
      containedZones(z, [{ id, tone: "neutral", area }]).length > 0,
  );
  const below =
    kind === "raum" &&
    home &&
    corridorOf(home, [...t.zones, { id, kind, tone: "neutral", area }]) <=
      area.y;
  const next: Topology = {
    ...t,
    zones: [
      ...t.zones,
      {
        id,
        ...(below && {
          door: { side: "top" as const, at: "end" as const },
        }),
        ...(name && { label: name }),
        ...(shape && { shape }),
        ...(kind && { kind, withContents: true }),
        ...(level !== undefined && { level }),
        ...(access && { access }),
        tone: kind ? "neutral" : "sage",
        area: {
          x: clampCoord(area.x),
          y: clampCoord(area.y),
          w: Math.min(area.w, LIMITS.side),
          h: Math.min(area.h, LIMITS.side),
        },
      },
    ],
  };
  const building = next.zones.at(-1);
  // Ein leeres Gebäude bekommt gleich sein Erdgeschoss (B-22)
  return building?.kind === "gebaeude" &&
    next.zones.length < LIMITS.zones &&
    floorsOf(containedZones(building, t.zones)).length === 0
    ? withFloor(next, building, 1, freeId("zone", next), NODE_SIZE)
    : next;
}

/** Ändert eine Zone, `patch` ist geprüft. */
export function changeZone(
  t: Topology,
  zone: Zone,
  patch: ZonePatch,
): Topology {
  const { label, w, h, x, y, tone, shape, withContents, description } = patch;
  const {
    label: oldLabel,
    withContents: oldWith,
    description: oldText,
    shape: oldShape,
    kind,
    level: oldLevel,
    door: oldDoor,
    access: oldAccess,
    place: oldPlace,
    facility: oldFacility,
    ...rest
  } = zone;
  const keptShape = kind ? undefined : (shape ?? oldShape);
  const level = patch.level ?? oldLevel;
  const door = kind === "raum" ? (patch.door ?? oldDoor) : undefined;
  const place = kind === "gebaeude" ? (patch.place ?? oldPlace) : undefined;
  const facility =
    kind === "gebaeude" ? (patch.facility ?? oldFacility) : undefined;
  const floors = floorsWith(zone.area, t.zones);
  const access = patch.access ?? oldAccess ?? accessOf(floors);
  // Alle Stockwerke des Gebäudes haben denselben Weg, damit der Turm durchgeht (B-15)
  const sameBuilding = new Set([zone.id, ...floors.map((f) => f.id)]);
  const withAccess = (z: Zone): Zone => {
    if (z.kind !== "stockwerk" || !sameBuilding.has(z.id)) return z;
    const next = { ...z };
    delete next.access;
    return access && access !== "none" ? { ...next, access } : next;
  };
  // Der vorgegebene Name folgt der Ebene, ein eigener bleibt
  const auto =
    !oldLabel || (oldLevel !== undefined && oldLabel === floorName(oldLevel));
  const moves = withContents ?? oldWith;
  const keptText = description ?? oldText;
  const kept =
    label ?? (level !== undefined && auto ? floorName(level) : oldLabel);
  return {
    ...t,
    zones: t.zones.map((z) =>
      withAccess(
        z.id === zone.id
          ? {
              ...rest,
              ...(kept && { label: kept }),
              ...(keptText && { description: keptText }),
              tone: tone ?? zone.tone,
              ...(keptShape && { shape: keptShape }),
              ...(kind && { kind }),
              ...(level !== undefined && { level }),
              ...(door && { door }),
              // Ohne Versatz und Drehung bleibt die Datei wie vorher
              ...(place && (place.dx || place.dy || place.turn)
                ? { place }
                : {}),
              ...(facility && facility !== "auto" && { facility }),
              ...(moves !== undefined && { withContents: moves }),
              area: {
                x: x === undefined ? zone.area.x : clampCoord(x),
                y: y === undefined ? zone.area.y : clampCoord(y),
                w: w ?? zone.area.w,
                h: h ?? zone.area.h,
              },
            }
          : z,
      ),
    ),
  };
}

/** Setzt die obere linke Ecke, der Inhalt zieht nur mit `withContents` mit. */
export function moveZone(t: Topology, zone: Zone, to: Point): Topology {
  const dx = clampCoord(to.x) - zone.area.x;
  const dy = clampCoord(to.y) - zone.area.y;
  const inside = new Set(
    zone.withContents
      ? containedNodes(zone, t.nodes, NODE_SIZE).map((n) => n.id)
      : [],
  );
  const zones = new Set([
    zone.id,
    ...(zone.withContents
      ? containedZones(zone, t.zones).map((z) => z.id)
      : []),
  ]);
  return {
    ...t,
    zones: t.zones.map((z) =>
      zones.has(z.id)
        ? { ...z, area: { ...z.area, x: z.area.x + dx, y: z.area.y + dy } }
        : z,
    ),
    nodes: t.nodes.map((n) =>
      inside.has(n.id)
        ? {
            ...n,
            position: {
              x: clampCoord(n.position.x + dx),
              y: clampCoord(n.position.y + dy),
            },
          }
        : n,
    ),
  };
}

/** Entfernt die Zone, auf Wunsch samt Inhalt (B-12). */
export function withoutZone(
  t: Topology,
  zone: Zone,
  withContents = false,
): Topology {
  const zones = new Set([zone.id]);
  const nodes = new Set<string>();
  if (withContents) {
    for (const z of containedZones(zone, t.zones)) zones.add(z.id);
    for (const n of containedNodes(zone, t.nodes, NODE_SIZE)) nodes.add(n.id);
  }
  return {
    ...withoutNodes(t, nodes),
    zones: t.zones.filter((z) => !zones.has(z.id)),
  };
}
