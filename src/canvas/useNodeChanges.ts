import type { NodeChange, OnEdgesChange, OnNodesChange } from "@xyflow/react";
import { useRef, useState } from "react";
import { NODE_SIZE } from "../engine/plan/sizes";
import { containedNodes, containedZones } from "../engine/plan/zones";
import type { Point, Topology } from "../schema";
import { useTopology, useUi } from "../store";
import type { Selection } from "../store/uiStore";
import type {
  ConnectionFlowEdge,
  DeviceFlowNode,
  ZoneFlowNode,
} from "./toFlow";

/**
 * Auswahl nach einer Änderungsliste von React Flow, `"keep"` ohne Auswahländerung.
 * Eine Zone zählt nur, wenn sie allein gewählt wird: ein aufgezogener Bereich
 * überlappt oft Zonen und soll nur Geräte erfassen (Issue #220).
 */
export function selectionFrom(
  changes: NodeChange[],
  current: Selection,
  zoneIds: ReadonlySet<string>,
): Selection | "keep" {
  const picks = changes.filter((c) => c.type === "select");
  if (picks.length === 0) return "keep";
  const ids = new Set<string>();
  if (current?.kind === "multi") for (const id of current.ids) ids.add(id);
  else if (current?.kind === "node") ids.add(current.id);
  let zone: string | undefined;
  let added = 0;
  for (const c of picks) {
    if (!c.selected) ids.delete(c.id);
    else if (zoneIds.has(c.id)) zone = c.id;
    else {
      ids.add(c.id);
      added++;
    }
  }
  if (added === 0 && zone) return { kind: "zone", id: zone };
  const list = [...ids];
  if (list.length > 1) return { kind: "multi", ids: list };
  const [only] = list;
  if (only) return { kind: "node", id: only };
  // Abgewählt bis nichts mehr übrig ist; eine Kante oder Zone bleibt davon unberührt
  return current?.kind === "node" || current?.kind === "multi"
    ? undefined
    : "keep";
}

/** Verschieben, Messen und Wählen: Änderungen von React Flow in den Store. */
export function useNodeChanges(topology: Topology) {
  const moveNodes = useTopology((s) => s.moveNodes);
  const moveZone = useTopology((s) => s.moveZone);
  const select = useUi((s) => s.select);
  const multi = useUi((s) => s.multi);
  // Positionen während des Ziehens: erst beim Loslassen geht ein Schritt in den Verlauf
  const [drag, setDrag] = useState<Record<string, Point>>({});
  // Gemessene Größen von React Flow. Ohne sie verlieren neu gebaute Knoten ihre
  // Maße, und React Flow blendet die Kanten aus (z. B. während des Ziehens).
  const [sizes, setSizes] = useState<
    Record<string, { width: number; height: number }>
  >({});

  const marquee = useRef(false);

  const onNodesChange: OnNodesChange<DeviceFlowNode | ZoneFlowNode> = (
    changes,
  ) => {
    const dropped: Record<string, Point> = {};
    const picked = selectionFrom(
      // Neben ein Gerät getippt träfe sonst oft die Zone und ersetzte die Auswahl (M-12)
      changes
        .toArray()
        .filter(
          (c) =>
            !multi ||
            c.type !== "select" ||
            topology.nodes.some((n) => n.id === c.id),
        ),
      useUi.getState().selection,
      new Set(topology.zones.map((z) => z.id)),
    );
    if (picked !== "keep") select(picked);
    for (const c of changes) {
      // Der Anfasser einer Zone meldet Lage und Größe selbst (ZoneNode), nicht als Verschieben
      if (
        (c.type === "position" || c.type === "dimensions") &&
        useUi.getState().zoneResize?.id === c.id
      )
        continue;
      if (c.type === "position" && c.position) {
        const position = {
          x: Math.round(c.position.x),
          y: Math.round(c.position.y),
        };
        const zone = topology.zones.find((z) => z.id === c.id);
        if (zone) {
          // Mit `withContents` ziehen die Geräte in der Zone mit (FR-15), der Store bucht alles als einen Schritt
          const inside = zone.withContents
            ? [
                ...containedNodes(zone, topology.nodes, NODE_SIZE),
                ...containedZones(zone, topology.zones).map((z) => ({
                  id: z.id,
                  position: { x: z.area.x, y: z.area.y },
                })),
              ]
            : [];
          if (c.dragging) {
            const dx = position.x - zone.area.x;
            const dy = position.y - zone.area.y;
            setDrag((d) => ({
              ...d,
              [c.id]: position,
              ...Object.fromEntries(
                inside.map((n) => [
                  n.id,
                  { x: n.position.x + dx, y: n.position.y + dy },
                ]),
              ),
            }));
          } else {
            moveZone(c.id, position);
            const gone = new Set([c.id, ...inside.map((n) => n.id)]);
            setDrag((d) =>
              Object.fromEntries(
                Object.entries(d).filter(([id]) => !gone.has(id)),
              ),
            );
          }
        } else if (c.dragging) setDrag((d) => ({ ...d, [c.id]: position }));
        else dropped[c.id] = position;
      } else if (c.type === "dimensions" && c.dimensions) {
        const size = c.dimensions;
        setSizes((m) => ({ ...m, [c.id]: size }));
      }
    }
    const ids = Object.keys(dropped);
    if (ids.length === 0) return;
    moveNodes(dropped);
    setDrag((d) =>
      Object.fromEntries(Object.entries(d).filter(([id]) => !ids.includes(id))),
    );
  };

  const onEdgesChange: OnEdgesChange<ConnectionFlowEdge> = (changes) => {
    // Ein aufgezogener Bereich wählt nur Geräte, auch wenn er Kanten kreuzt (Issue #220)
    if (marquee.current || multi) return;
    for (const c of changes)
      if (c.type === "select" && c.selected) select({ kind: "edge", id: c.id });
  };

  return {
    drag,
    sizes,
    onNodesChange,
    onEdgesChange,
    // Neuer Bereich beginnt ohne die alte Auswahl
    onSelectionStart: () => {
      marquee.current = true;
      select(undefined);
    },
    onSelectionEnd: () => {
      marquee.current = false;
    },
  };
}
