import { Hospital, Server, Stethoscope, type LucideIcon } from "lucide-react";
import * as THREE from "three";
import type { Spot } from "../../engine/space";
import { STOREY } from "../../engine/houses";
import { floorsWith, KIND_NAME } from "../../engine/zones";
import type { Catalog, Facility, Point, Topology } from "../../schema";
import type { Selection } from "../../store";
import { FALLBACK_ICON, ICONS } from "../../ui/deviceStyle";
import { NODE_SIZE } from "../../engine/sizes";
import { WALL } from "./build";
import { deviceName } from "../../engine/names";
import { DEVICE, type Service } from "./devices";
import { deviceOf } from "../../engine/devices";

export interface SpaceLabel {
  id: string;
  kind: "gebaeude" | "stockwerk" | "raum" | "zone" | "node";
  name: string;
  /** Name für Screenreader. */
  title: string;
  Icon?: LucideIcon | undefined;
  fault: boolean;
  /** Mögliche Stellen; welche gilt, hängt von der Blickrichtung ab. */
  anchors: THREE.Vector3[];
}

const FACILITY_ICON: Record<Facility | "none", LucideIcon | undefined> = {
  praxis: Stethoscope,
  klinik: Hospital,
  rechenzentrum: Server,
  none: undefined,
};

/** Beschriftungen aller kräftigen Elemente (R-7), Wichtiges zuerst. */
export function labelsOf(
  topology: Topology,
  catalog: Catalog,
  at: (p: Point) => Spot,
  weight: (id: string) => number,
  zones: boolean,
  facility: (id: string) => Facility | undefined,
  services: ReadonlyMap<string, Service>,
  wallOf: (id: string) => number = () => WALL,
): SpaceLabel[] {
  const rank = { gebaeude: 0, stockwerk: 1, node: 2, raum: 3, zone: 4 };
  const labels: SpaceLabel[] = [];
  for (const z of zones ? topology.zones : []) {
    const kind = z.kind ?? "zone";
    if (weight(z.id) < 1 || (!z.label && kind !== "stockwerk")) continue;
    const floors =
      kind === "gebaeude" ? floorsWith(z.area, topology.zones) : [];
    // Der Name eines Gebäudes steht über seinem obersten sichtbaren Stockwerk
    const open = floors.find((f) => weight(f.id) === 1);
    const top = open ?? floors[0] ?? z;
    const { x, y, w, h } = top.area;
    const lift = {
      gebaeude: open ? wallOf(z.id) + WALL : STOREY + 100,
      raum: wallOf(z.id),
      stockwerk: 0,
      zone: 0,
    }[kind];
    const spot = (px: number, py: number) => {
      const s = at({ x: px, y: py });
      return new THREE.Vector3(s.x, s.up + lift, s.y);
    };
    const [l, r, t, b] = [x + 1, x + w - 1, y + 1, y + h - 1];
    labels.push({
      id: z.id,
      kind,
      name: z.label ?? `Ebene ${String(z.level ?? 0)}`,
      title: `${z.kind ? KIND_NAME[z.kind] : "Zone"}: ${z.label ?? `Ebene ${String(z.level ?? 0)}`}`,
      Icon:
        kind === "gebaeude"
          ? FACILITY_ICON[facility(z.id) ?? "none"]
          : undefined,
      fault: false,
      anchors:
        kind === "raum" || kind === "gebaeude"
          ? [
              spot(x + w / 2, t),
              spot(x + w / 2, b),
              spot(l, y + h / 2),
              spot(r, y + h / 2),
            ]
          : [spot(l, t), spot(r, t), spot(l, b), spot(r, b)],
    });
  }
  for (const n of topology.nodes) {
    const device = deviceOf(n.type, catalog);
    if (!device || weight(n.id) < 1) continue;
    const s = at({
      x: n.position.x + NODE_SIZE.width / 2,
      y: n.position.y + NODE_SIZE.height / 2,
    });
    const name = deviceName(topology, catalog, n.id);
    labels.push({
      id: n.id,
      kind: "node",
      name,
      title: `${device.abbr}: ${name}${n.fault ? ", gestört" : ""}`,
      Icon: ICONS[device.icon] ?? FALLBACK_ICON,
      fault: n.fault,
      anchors: [
        new THREE.Vector3(
          s.x,
          s.up + (services.get(n.id)?.height ?? DEVICE.h) + 14,
          s.y,
        ),
      ],
    });
  }
  return labels.sort((a, b) => rank[a.kind] - rank[b.kind]);
}

export const isPicked = (selection: Selection, id: string) =>
  selection?.kind === "multi"
    ? selection.ids.includes(id)
    : selection?.id === id;

/** Stelle auf dem Bildschirm: Räume und Gebäude an der hinteren Wand, Stockwerke an der linken Ecke. */
function spotOf(
  { kind, anchors }: SpaceLabel,
  camera: THREE.Camera,
  w: number,
  h: number,
) {
  const spots = anchors.map((a) => {
    const p = a.clone().project(camera);
    return {
      x: ((p.x + 1) / 2) * w,
      y: ((1 - p.y) / 2) * h,
      behind: p.z > 1,
      depth: p.z,
    };
  });
  const [best] = spots.sort((a, b) =>
    kind === "stockwerk" ? a.x - b.x : b.depth - a.depth,
  );
  return best;
}

/**
 * Setzt die Beschriftungen für den aktuellen Blick (R-7). Was eine wichtigere
 * verdecken würde, schrumpft auf sein Symbol oder entfällt; Gewähltes,
 * Fokussiertes und der aktuelle Schritt gehen vor.
 */
export function placeLabels(
  labels: readonly SpaceLabel[],
  elements: ReadonlyMap<string, HTMLElement>,
  camera: THREE.Camera,
  width: number,
  height: number,
) {
  const taken: { l: number; t: number; r: number; b: number }[] = [];
  const items = labels.flatMap((label) => {
    const el = elements.get(label.id);
    return el
      ? [
          {
            label,
            el,
            first: el.matches(":focus, .is-selected, .is-sim, .is-over"),
          },
        ]
      : [];
  });
  for (const { label, el } of items.sort(
    (a, b) => Number(b.first) - Number(a.first),
  )) {
    const spot = spotOf(label, camera, width, height);
    if (!spot) continue;
    // Geräte ohne Aktion nennen ihren Namen erst unter der Maus (R-8)
    const silent =
      el.classList.contains("is-quiet") &&
      !el.matches(":focus, .is-selected, .is-over");
    const { x, y, behind } = spot;
    let shown = false;
    for (const brief of label.Icon ? [false, true] : [false]) {
      el.classList.toggle("is-brief", brief);
      const { offsetWidth: w, offsetHeight: h } = el;
      const l = label.kind === "stockwerk" ? x - w - 8 : x - w / 2;
      const box = { l, t: y - h, r: l + w, b: y };
      shown =
        !behind &&
        !silent &&
        !taken.some(
          (o) => box.l < o.r && o.l < box.r && box.t < o.b && o.t < box.b,
        );
      if (!shown) continue;
      taken.push(box);
      el.style.transform = `translate(${String(Math.round(box.l))}px, ${String(Math.round(box.t))}px)`;
      break;
    }
    el.classList.toggle("is-off", !shown);
  }
}
