import type { Door, Node, Point, Rect, Topology, Zone } from "../schema";

/**
 * Geräte einer Zone (FR-15): Die Zugehörigkeit ergibt sich aus der Lage, die
 * Datei speichert sie nicht. Maßgeblich ist die Mitte der Gerätekachel.
 */
export function containedNodes(
  zone: Pick<Zone, "area">,
  nodes: readonly Node[],
  size: { width: number; height: number },
): Node[] {
  return nodes.filter((n) => holds(zone.area, centerOf(n, size)));
}

const centerOf = (n: Node, size: { width: number; height: number }): Point => ({
  x: n.position.x + size.width / 2,
  y: n.position.y + size.height / 2,
});
/** Liegt der Punkt in der Fläche? */
export const holds = ({ x, y, w, h }: Rect, p: Point) =>
  p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + h;

const middleOf = ({ x, y, w, h }: Rect): Point => ({
  x: x + w / 2,
  y: y + h / 2,
});

/** Räume und Zonen eines Stockwerks (B-3), dazu die Stockwerke eines Gebäudes (B-17): wie bei Geräten zählt die Mitte. */
export const containedZones = (parent: Zone, zones: readonly Zone[]): Zone[] =>
  parent.kind === "stockwerk" || parent.kind === "gebaeude"
    ? zones.filter(
        ({ kind, area }) =>
          kind !== "gebaeude" &&
          kind !== parent.kind &&
          holds(parent.area, middleOf(area)),
      )
    : [];

/** Gebäude, in dem eine Fläche liegt (B-17), `undefined` außerhalb aller gezeichneten Gebäude. */
export const buildingOf = (
  area: Rect,
  zones: readonly Zone[],
): Zone | undefined =>
  zones.find((z) => z.kind === "gebaeude" && holds(z.area, middleOf(area)));

/** Stockwerk, in dem ein Gerät oder eine Zone liegt (B-3); ein Stockwerk liegt in sich selbst. */
export function floorOf(
  id: string | undefined,
  t: Pick<Topology, "nodes" | "zones">,
  size: { width: number; height: number },
): Zone | undefined {
  return t.zones.find(
    (f) =>
      f.kind === "stockwerk" &&
      (f.id === id ||
        containedZones(f, t.zones).some((z) => z.id === id) ||
        containedNodes(f, t.nodes, size).some((n) => n.id === id)),
  );
}

/** Fläche, die `id` zeigt, solange `shown` gewählt ist (B-7, B-18): bei einem Gebäude das Gebäude, sonst das Stockwerk. */
export function placeOf(
  id: string,
  shown: Zone | undefined,
  t: Pick<Topology, "nodes" | "zones">,
  size: { width: number; height: number },
): Zone | undefined {
  if (shown?.kind !== "gebaeude") return floorOf(id, t, size);
  return t.zones.find(
    (b) =>
      b.kind === "gebaeude" &&
      (b.id === id ||
        containedZones(b, t.zones).some((z) => z.id === id) ||
        containedNodes(b, t.nodes, size).some((n) => n.id === id)),
  );
}

/** Stockwerke von oben nach unten. */
export const floorsOf = (zones: readonly Zone[]): Zone[] =>
  zones
    .filter((z) => z.kind === "stockwerk")
    .sort((a, b) => (b.level ?? 0) - (a.level ?? 0));

/** Stockwerke des Gebäudes, in dem `area` liegt (B-17); ohne Gebäude gehören die übrigen zusammen. */
export const floorsWith = (area: Rect, zones: readonly Zone[]): Zone[] => {
  const building = buildingOf(area, zones);
  return floorsOf(zones).filter((f) => buildingOf(f.area, zones) === building);
};

/** Abstand der Zeichenebenen zweier Stockwerke; darin haben Zonen, Quader und Etiketten Platz. */
const BAND = 20_000;

/**
 * Lage eines Punkts in seinem gestapelten Gebäude (B-9, B-17): Versatz in der Ebene und
 * Zeichenebene seines Stockwerks. Ein gleicher Versatz in x und y hebt in der
 * Projektion senkrecht an. Das unterste Stockwerk und alles außerhalb bleiben liegen.
 */
export function stackOf(zones: readonly Zone[], gap: number) {
  const floors = floorsOf(zones);
  return (p: Point): Point & { band: number } => {
    // Der Hausanschluss liegt neben den Stockwerken und gehört zum Erdgeschoss (B-19)
    const building = zones.find(
      (z) => z.kind === "gebaeude" && holds(z.area, p),
    );
    const floor =
      floors.find((f) => holds(f.area, p)) ??
      (building && groundOf(floorsOf(containedZones(building, zones))));
    const own = floor ? floorsWith(floor.area, zones) : [];
    const levels = [...new Set(own.map((f) => f.level ?? 0))];
    const base = own.find((f) => (f.level ?? 0) === levels.at(-1));
    // Stockwerke einer Ebene behalten ihre Lage zueinander, das erste richtet die Ebene aus
    const first = own.find((f) => f.level === floor?.level);
    if (!floor || !first || !base) return { x: 0, y: 0, band: 0 };
    const above = levels.indexOf(floor.level ?? 0);
    const lift = (levels.length - 1 - above) * gap;
    return {
      x: base.area.x - first.area.x - lift,
      y: base.area.y - first.area.y - lift,
      band: 0 - above * BAND,
    };
  };
}

/** Platz über der Tiefe eines Stockwerks für Wände, Raumnamen und die Bodenplatte darüber. */
const HEADROOM = 140;

/** Abstand der Stockwerke, ab dem keines das darunter verdeckt (B-13): die kürzere Seite des tiefsten plus Luft. */
export const autoGap = (zones: readonly Zone[]) =>
  HEADROOM +
  // auf die Schrittweite des Reglers gerundet
  10 *
    Math.ceil(
      Math.max(
        0,
        ...floorsOf(zones).map(({ area }) => Math.min(area.w, area.h)),
      ) / 10,
    );

/** Nächstes Stockwerk nach oben (1) oder unten (-1), bei mehreren auf einer Ebene das am wenigsten versetzte (B-15). */
export function nextFloor(
  zones: readonly Zone[],
  from: Zone,
  dir: 1 | -1,
): Zone | undefined {
  const steps = (z: Zone) => ((z.level ?? 0) - (from.level ?? 0)) * dir;
  const shift = (z: Zone) => Math.abs(z.area.x - from.area.x);
  return floorsWith(from.area, zones)
    .filter((z) => steps(z) > 0)
    .sort((a, b) => steps(a) - steps(b) || shift(a) - shift(b))[0];
}

/** Erdgeschoss eines Gebäudes oder das Stockwerk, das ihm am nächsten liegt. */
export const groundOf = (floors: readonly Zone[]): Zone | undefined =>
  [...floors].sort(
    (a, b) => Math.abs(a.level ?? 0) - Math.abs(b.level ?? 0),
  )[0];

/** Vorgabe für den Namen eines Stockwerks. */
export const floorName = (level: number) =>
  level === 0
    ? "EG"
    : level === -1
      ? "UG"
      : `${String(Math.abs(level))}. ${level > 0 ? "OG" : "UG"}`;

/** Flur ohne gegenüberliegende Räume (B-20) und Steigschacht liegen am unteren und rechten Rand eines Stockwerks (B-4, Maße auch in zone.css). */
export const CORRIDOR = 70;
export const SHAFT = 110;
/** So viele Leitungen liegen nebeneinander, danach beginnt die Zählung von vorn. */
const LANES = 12;
const LANE = 4;

/**
 * Unterste Leitung im Flur eines Stockwerks (B-20): in der Mitte des breitesten
 * freien Streifens zwischen zwei Raumreihen, sonst am unteren Rand (B-4).
 */
export function corridorOf(floor: Zone, zones: readonly Zone[]): number {
  const rooms = containedZones(floor, zones)
    .filter((z) => z.kind === "raum")
    .map(({ area }) => ({ from: area.y, to: area.y + area.h }))
    .sort((a, b) => a.from - b.from);
  const bundle = LANES * LANE;
  let best = { from: 0, size: bundle };
  let end = rooms[0]?.to ?? 0;
  for (const { from, to } of rooms) {
    if (from - end > best.size) best = { from: end, size: from - end };
    end = Math.max(end, to);
  }
  return best.size > bundle
    ? best.from + (best.size + bundle) / 2
    : floor.area.y + floor.area.h - 18;
}

/**
 * Leitungswege durch Flur und Steigschacht (B-4): Zwischenpunkte je Kante, deren
 * Enden in verschiedenen Räumen oder Stockwerken liegen. Aus einem Gebäude hinaus
 * führt der Hausanschluss im Erdgeschoss (B-19). Kanten mit eigenen Gelenkpunkten
 * (FR-23) und Geräte außerhalb eines Stockwerks bleiben ohne Weg.
 */
export function corridorPaths(
  t: Pick<Topology, "nodes" | "edges" | "zones">,
  size: { width: number; height: number },
): Map<string, Point[]> {
  const paths = new Map<string, Point[]>();
  if (!t.zones.some((z) => z.kind === "stockwerk")) return paths;
  const corridors = new Map(
    floorsOf(t.zones).map((f) => [f.id, corridorOf(f, t.zones)]),
  );
  const at = new Map(
    t.nodes.map((n) => {
      const c = centerOf(n, size);
      const zone = (kind: Zone["kind"]) =>
        t.zones.find((z) => z.kind === kind && holds(z.area, c));
      const floor = zone("stockwerk");
      const building = floor && buildingOf(floor.area, t.zones);
      return [n.id, { x: c.x, floor, building, room: zone("raum") }];
    }),
  );
  for (const e of t.edges) {
    const a = at.get(e.ends[0].node);
    const b = at.get(e.ends[1].node);
    if (e.waypoints?.length || !a || !b) continue;
    const lane = paths.size % LANES;
    const y = (floor: Zone) => (corridors.get(floor.id) ?? 0) - lane * LANE;
    const x = ({ area }: Zone) => area.x + area.w - 20 - lane * 7;
    /** Vom Gerät durch den Flur und den Schacht nach `floor`. */
    const via = (from: { x: number; floor: Zone }, floor: Zone): Point[] => [
      { x: from.x, y: y(from.floor) },
      ...(from.floor === floor
        ? []
        : [
            { x: x(from.floor), y: y(from.floor) },
            { x: x(floor), y: y(floor) },
          ]),
    ];
    /** Aus dem Gebäude hinaus, auf der Seite des Ziels (B-19). */
    const out = (from: NonNullable<typeof a>, to: { x: number }): Point[] => {
      const { floor, building } = from;
      const ground = floor && groundOf(floorsWith(floor.area, t.zones));
      if (!floor || !building || !ground) return [];
      const { area } = building;
      const right = to.x > area.x + area.w / 2;
      return [
        ...via({ x: from.x, floor }, ground),
        { x: right ? area.x + area.w : area.x, y: y(ground) },
      ];
    };
    let path: Point[];
    if (a.building !== b.building)
      path = [...out(a, b), ...out(b, a).reverse()];
    else if (!a.floor || !b.floor) continue;
    else if (a.floor === b.floor && a.room === b.room) continue;
    else
      path = [
        ...via({ x: a.x, floor: a.floor }, b.floor),
        { x: b.x, y: y(b.floor) },
      ];
    if (path.length > 0) paths.set(e.id, path);
  }
  return paths;
}

/** Tür ohne eigene Angabe (B-14): unten rechts, zum Flur. */
export const DEFAULT_DOOR: Door = { side: "bottom", at: "end" };

/** Breite der Tür und ihr Abstand zur Ecke (B-14). */
export const DOOR = 44;
const DOOR_EDGE = 30;

/** Beginn der Tür auf einer Wand der Länge `wall`. */
export const doorAt = (wall: number, at: Door["at"]) =>
  at === "start"
    ? DOOR_EDGE
    : at === "end"
      ? wall - DOOR_EDGE - DOOR
      : (wall - DOOR) / 2;

const FLIP = {
  top: "bottom",
  bottom: "top",
  left: "right",
  right: "left",
  start: "end",
  middle: "middle",
  end: "start",
} as const;

/** Ein Gelenkpunkt hat keine Ausdehnung. */
const POINT = { width: 0, height: 0 };

/** Spiegelt die Tür: `x` vertauscht links und rechts, `y` oben und unten. */
function mirrorDoor({ side, at }: Door, axis: "x" | "y"): Door {
  const across = (side === "left" || side === "right") === (axis === "x");
  return across ? { side: FLIP[side], at } : { side, at: FLIP[at] };
}

/**
 * Spiegelt einen Raum samt Tür und Geräten oder den Inhalt eines Stockwerks (B-14).
 * Flur und Steigschacht eines Stockwerks bleiben, deshalb nur mit Achse `x` und
 * ohne Geräte im Schacht.
 */
export function mirrorZone(
  t: Topology,
  zone: Zone,
  axis: "x" | "y",
  size: { width: number; height: number },
  sizeOf: (n: Node) => { width: number; height: number },
): Topology {
  const floor = zone.kind === "stockwerk";
  const { x, y, w, h } = zone.area;
  const rooms = containedZones(zone, t.zones);
  const width = floor ? w - SHAFT : w;
  // Beim Stockwerk tauschen die Räume ihre Plätze innerhalb ihrer gemeinsamen Breite
  const left = floor ? Math.min(...rooms.map((r) => r.area.x)) : x;
  const right = Math.max(...rooms.map((r) => r.area.x + r.area.w));
  const sum =
    axis === "y" ? 2 * y + h : rooms.length > 0 ? left + right : 2 * x + width;
  const flip = (p: Point, s = POINT): Point =>
    axis === "x"
      ? { x: sum - p.x - s.width, y: p.y }
      : // Eine Kachel, höher als der Raum, bleibt an seiner oberen Wand
        { x: p.x, y: Math.max(y, sum - p.y - s.height) };
  const zones = new Set([
    ...(floor ? [] : [zone.id]),
    ...rooms.map((r) => r.id),
  ]);
  const nodes = new Set(
    containedNodes({ area: { x, y, w: width, h } }, t.nodes, size).map(
      (n) => n.id,
    ),
  );
  return {
    ...t,
    zones: t.zones.map((z) =>
      zones.has(z.id)
        ? {
            ...z,
            area: {
              ...z.area,
              ...flip(z.area, { width: z.area.w, height: z.area.h }),
            },
            ...(z.kind === "raum" && {
              door: mirrorDoor(z.door ?? DEFAULT_DOOR, axis),
            }),
          }
        : z,
    ),
    nodes: t.nodes.map((n) =>
      nodes.has(n.id) ? { ...n, position: flip(n.position, sizeOf(n)) } : n,
    ),
    edges: t.edges.map((e) =>
      e.waypoints && e.ends.every((end) => nodes.has(end.node))
        ? { ...e, waypoints: e.waypoints.map((p) => flip(p)) }
        : e,
    ),
  };
}
