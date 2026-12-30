import type { Edge as FlowEdge, Node as FlowNode } from "@xyflow/react";
import { containedNodes, corridorPaths } from "../engine/zones";
import type {
  Access,
  Catalog,
  Node as TopoNode,
  Point,
  Tone,
  Topology,
  Zone,
  ZoneKind,
} from "../schema";
import type { Selection } from "../store";
import { isOwn, NODE_SIZE } from "./deviceStyle";
import { deviceName, tileText } from "../engine/names";
import { describeEdge, type EdgeKind } from "./edgeKind";

type DeviceType = Catalog["deviceTypes"][number];

export interface DeviceNodeData extends Record<string, unknown> {
  /** Der Knoten der Topologie: Erweiterungen (Karten-Chips, T-205) lesen ihn von hier. */
  node: TopoNode;
  device: DeviceType;
  category: Catalog["categories"][number] | undefined;
  /** Zeilen der Kachel (`tileText`). */
  title: string;
  sub: string;
}
export interface ZoneNodeData extends Record<string, unknown> {
  zone: Zone;
}
export interface ConnectionEdgeData extends Record<string, unknown> {
  kind: EdgeKind;
  label: string;
  fault: boolean;
  /** Ende mit den meisten Kanten: dort läuft die Schiene der Kantenführung „Gebündelt“. */
  hub: "a" | "b";
  waypoints: Point[];
  /** Weg durch Flur und Steigschacht (B-4), wenn keine eigenen Gelenkpunkte gesetzt sind. */
  via: Point[];
}

export type ZoneFlowNode = FlowNode<ZoneNodeData, "zone">;
export type DeviceFlowNode = FlowNode<DeviceNodeData, "device">;
export type ConnectionFlowEdge = FlowEdge<ConnectionEdgeData, "connection">;

export const TONE_NAME: Record<Tone, string> = {
  sage: "Salbei",
  accent: "Terrakotta",
  neutral: "Neutral",
  blue: "Blau",
  teal: "Petrol",
  olive: "Oliv",
  gold: "Gold",
  rust: "Rost",
  pink: "Rosa",
  violet: "Violett",
  slate: "Schiefer",
  red: "Rot",
  sky: "Himmel",
};

export const KIND_NAME: Record<ZoneKind, string> = {
  raum: "Raum",
  stockwerk: "Stockwerk",
  gebaeude: "Gebäude",
};
export const zoneName = (zone: Zone) =>
  zone.label ?? (zone.kind ? KIND_NAME[zone.kind] : "Zone");
export const ACCESS_NAME: Record<Access, string> = {
  treppenhaus: "Treppenhaus",
  fahrstuhl: "Fahrstuhl",
};
/** Gebäude liegen unter Stockwerken, Stockwerke unter Räumen, Räume unter Zonen. React Flow hebt gewählte Knoten um 1000: der Abstand hält die Reihenfolge. */
const KIND_Z: Record<ZoneKind, number> = {
  raum: -4000,
  stockwerk: -6000,
  gebaeude: -8000,
};

/**
 * Bildet die Topologie auf React-Flow-Elemente ab. Die Topologie bleibt die
 * einzige Wahrheit; `drag` hält nur die Zwischenpositionen während des Ziehens.
 * Beide Modi zeigen alle Geräte und Verbindungen (Regelwerk 11).
 */
export function toFlow(
  topology: Topology,
  catalog: Catalog,
  selection: Selection,
  drag: Record<string, Point> = {},
): {
  nodes: (ZoneFlowNode | DeviceFlowNode)[];
  edges: ConnectionFlowEdge[];
} {
  const nodes: (ZoneFlowNode | DeviceFlowNode)[] = [];
  // Zonen zuerst und mit stark negativem zIndex: sie liegen hinter Geräten und Kanten
  for (const zone of topology.zones) {
    const selected = selection?.kind === "zone" && selection.id === zone.id;
    const count = containedNodes(zone, topology.nodes, NODE_SIZE).length;
    nodes.push({
      id: zone.id,
      type: "zone",
      position: drag[zone.id] ?? { x: zone.area.x, y: zone.area.y },
      width: zone.area.w,
      height: zone.area.h,
      // Die Größe steht fest; der Anfasser rechnet damit (T-716)
      measured: { width: zone.area.w, height: zone.area.h },
      zIndex: zone.kind ? KIND_Z[zone.kind] : -2000,
      selected,
      domAttributes: { "aria-roledescription": "Zone" },
      ariaLabel: `${zone.kind ? KIND_NAME[zone.kind] : "Zone"}: ${zone.label ?? "ohne Namen"}, ${isOwn(zone.tone) ? "eigene Farbe" : TONE_NAME[zone.tone]}, ${zone.shape === "ellipse" ? "Ellipse, " : ""}${String(count)} Geräte${selected ? ", ausgewählt" : ""}`,
      data: { zone },
    });
  }
  const multi = new Set(selection?.kind === "multi" ? selection.ids : []);
  for (const node of topology.nodes) {
    const device = catalog.deviceTypes.find((d) => d.id === node.type);
    if (!device) continue;
    const title = deviceName(topology, catalog, node.id);
    const selected =
      selection?.kind === "multi"
        ? multi.has(node.id)
        : selection?.kind === "node" && selection.id === node.id;
    nodes.push({
      id: node.id,
      type: "device",
      position: drag[node.id] ?? node.position,
      initialWidth: NODE_SIZE.width,
      initialHeight: NODE_SIZE.height,
      selected,
      domAttributes: { "aria-roledescription": "Gerät" },
      ariaLabel: `${device.abbr}: ${title}${node.fault ? ", gestört" : ""}${selected ? ", ausgewählt" : ""}`,
      data: {
        node,
        device,
        ...tileText(topology, catalog, node),
        category: catalog.categories.find((c) => c.id === device.category),
      },
    });
  }

  const paths = corridorPaths(
    {
      ...topology,
      nodes: topology.nodes.map((n) => {
        const position = drag[n.id];
        return position ? { ...n, position } : n;
      }),
      zones: topology.zones.map((z) => ({
        ...z,
        area: { ...z.area, ...drag[z.id] },
      })),
    },
    NODE_SIZE,
  );
  const edges: ConnectionFlowEdge[] = topology.edges.map(
    (edge): ConnectionFlowEdge => {
      const selected = selection?.kind === "edge" && selection.id === edge.id;
      const { kind, label, description } = describeEdge(
        edge,
        topology,
        catalog,
        selected,
      );
      const [a, b] = edge.ends;
      const degree = (id: string) =>
        topology.edges.filter((e) => e.ends.some((x) => x.node === id)).length;
      return {
        id: edge.id,
        type: "connection",
        source: a.node,
        target: b.node,
        selected,
        domAttributes: { "aria-roledescription": "Verbindung" },
        ariaLabel: description,
        data: {
          kind,
          label: edge.label ?? label,
          fault: edge.fault,
          hub: degree(b.node) >= degree(a.node) ? "b" : "a",
          waypoints: edge.waypoints ?? [],
          // Funk läuft nicht durch den Flur
          via: kind === "wlan" ? [] : (paths.get(edge.id) ?? []),
        },
      };
    },
  );
  return { nodes, edges };
}
