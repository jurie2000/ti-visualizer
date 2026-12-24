import type { Node, Point, Rect, Topology, Zone } from "../schema";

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
const holds = ({ x, y, w, h }: Rect, p: Point) =>
  p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + h;

/** Räume und Zonen eines Stockwerks (B-3): wie bei Geräten zählt die Mitte. */
export const containedZones = (floor: Zone, zones: readonly Zone[]): Zone[] =>
  floor.kind === "stockwerk"
    ? zones.filter(
        ({ kind, area: a }) =>
          kind !== "stockwerk" &&
          holds(floor.area, { x: a.x + a.w / 2, y: a.y + a.h / 2 }),
      )
    : [];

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

/** Stockwerke von oben nach unten. */
export const floorsOf = (zones: readonly Zone[]): Zone[] =>
  zones
    .filter((z) => z.kind === "stockwerk")
    .sort((a, b) => (b.level ?? 0) - (a.level ?? 0));

/** Abstand der Zeichenebenen zweier Stockwerke; darin haben Zonen, Quader und Etiketten Platz. */
const BAND = 20_000;

/**
 * Lage eines Punkts im gestapelten Gebäude (B-9): Versatz in der Ebene und
 * Zeichenebene seines Stockwerks. Ein gleicher Versatz in x und y hebt in der
 * Projektion senkrecht an. Das unterste Stockwerk und alles außerhalb bleiben liegen.
 */
export function stackOf(zones: readonly Zone[], gap: number) {
  const floors = floorsOf(zones);
  const levels = [...new Set(floors.map((f) => f.level ?? 0))];
  const base = floors.find((f) => (f.level ?? 0) === levels.at(-1));
  return (p: Point): Point & { band: number } => {
    const floor = floors.find((f) => holds(f.area, p));
    // Stockwerke einer Ebene behalten ihre Lage zueinander, das erste richtet die Ebene aus
    const first = floors.find((f) => f.level === floor?.level);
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

/** Vorgabe für den Namen eines Stockwerks. */
export const floorName = (level: number) =>
  level === 0
    ? "EG"
    : level === -1
      ? "UG"
      : `${String(Math.abs(level))}. ${level > 0 ? "OG" : "UG"}`;

/** Flur und Steigschacht liegen am unteren und rechten Rand eines Stockwerks (B-4, Maße auch in zone.css). */
export const CORRIDOR = 70;
export const SHAFT = 110;
/** So viele Leitungen liegen nebeneinander, danach beginnt die Zählung von vorn. */
const LANES = 12;

/**
 * Leitungswege durch Flur und Steigschacht (B-4): Zwischenpunkte je Kante, deren
 * Enden in verschiedenen Räumen oder Stockwerken liegen. Kanten mit eigenen
 * Gelenkpunkten (FR-23) und Geräte außerhalb eines Stockwerks bleiben ohne Weg.
 */
export function corridorPaths(
  t: Pick<Topology, "nodes" | "edges" | "zones">,
  size: { width: number; height: number },
): Map<string, Point[]> {
  const paths = new Map<string, Point[]>();
  if (!t.zones.some((z) => z.kind === "stockwerk")) return paths;
  const at = new Map(
    t.nodes.map((n) => {
      const c = centerOf(n, size);
      const zone = (kind: Zone["kind"]) =>
        t.zones.find((z) => z.kind === kind && holds(z.area, c));
      return [n.id, { x: c.x, floor: zone("stockwerk"), room: zone("raum") }];
    }),
  );
  for (const e of t.edges) {
    const a = at.get(e.ends[0].node);
    const b = at.get(e.ends[1].node);
    if (e.waypoints?.length || !a?.floor || !b?.floor) continue;
    if (a.floor === b.floor && a.room === b.room) continue;
    const lane = paths.size % LANES;
    const y = ({ area }: Zone) => area.y + area.h - 18 - lane * 4;
    const x = ({ area }: Zone) => area.x + area.w - 20 - lane * 7;
    paths.set(e.id, [
      { x: a.x, y: y(a.floor) },
      ...(a.floor === b.floor
        ? []
        : [
            { x: x(a.floor), y: y(a.floor) },
            { x: x(b.floor), y: y(b.floor) },
          ]),
      { x: b.x, y: y(b.floor) },
    ]);
  }
  return paths;
}
