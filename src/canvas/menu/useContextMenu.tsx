import type { Edge as FlowEdge, Node as FlowNode } from "@xyflow/react";
import { useState, type KeyboardEvent, type MouseEvent } from "react";
import { deviceName } from "../../engine/network/names";
import { simLocked, useCatalog, useSim, useTopology, useUi } from "../../store";
import { useToast } from "../../ui/Toast";
import { KIND_NAME } from "../../engine/plan/zones";
import { ContextMenu, type MenuEntry } from "./ContextMenu";

type Target = {
  kind: "node" | "edge" | "zone";
  id: string;
  x: number;
  y: number;
  /** Einziger Eintrag am Haus der 3D-Ansicht. */
  house?: MenuEntry;
};

/** Kontextmenü an Gerät, Verbindung und Zone (FR-6, FR-7, FR-18, B-12): Rechtsklick, Menütaste, Umschalt+F10. */
export function useContextMenu() {
  const topology = useTopology((s) => s.topology);
  const toggleFault = useTopology((s) => s.toggleFault);
  const setWaypoints = useTopology((s) => s.setWaypoints);
  const removeZone = useTopology((s) => s.removeZone);
  const locked = simLocked(useSim((s) => s.sim));
  const catalog = useCatalog((s) => s.catalog);
  const toast = useToast();
  const [target, setTarget] = useState<Target>();

  const entries = (t: Target): MenuEntry[] => {
    if (t.house) return [t.house];
    const fault = (label: string): MenuEntry => ({
      id: "fault",
      label,
      onSelect: () => {
        toggleFault(t.id);
      },
    });
    if (t.kind === "edge") {
      const e = topology.edges.find((x) => x.id === t.id);
      return [
        fault(e?.fault ? "Verbindung wiederherstellen" : "Verbindung trennen"),
        // L-9: nur mit Gelenkpunkten, ein Rückgängig-Schritt
        ...(e?.waypoints?.length
          ? [
              {
                id: "reset-route",
                label: "Linienführung zurücksetzen",
                onSelect: () => {
                  setWaypoints(t.id, []);
                  toast.show("Linienführung zurückgesetzt.");
                },
              },
            ]
          : []),
      ];
    }
    if (t.kind === "zone") {
      const kind = topology.zones.find((z) => z.id === t.id)?.kind;
      const remove = (label: string, withContents: boolean): MenuEntry => ({
        id: withContents ? "remove-all" : "remove",
        label,
        ...(locked && { disabledReason: "Während der Simulation gesperrt." }),
        onSelect: () => {
          removeZone(t.id, withContents);
          useUi.getState().select(undefined);
        },
      });
      return [
        remove(`${kind ? KIND_NAME[kind] : "Zone"} entfernen`, false),
        ...(kind ? [remove("Samt Inhalt entfernen", true)] : []),
      ];
    }
    const node = topology.nodes.find((x) => x.id === t.id);
    if (!node) return [];
    return [
      {
        id: "details",
        label: "Details",
        onSelect: () => {
          useUi.getState().select({ kind: "node", id: node.id });
          useUi.getState().openMenu("Auswahl");
        },
      },
      fault(node.fault ? "Wieder in Betrieb nehmen" : "Ausfall simulieren"),
    ];
  };

  const open = (
    item: "node" | "edge",
    id: string,
    x: number,
    y: number,
    house?: MenuEntry,
  ) => {
    const has = (list: { id: string }[]) => list.some((e) => e.id === id);
    // Für React Flow ist auch eine Zone ein Knoten
    const kind =
      item === "node" && has(topology.zones) ? ("zone" as const) : item;
    if (
      kind === "zone" ||
      has(item === "node" ? topology.nodes : topology.edges)
    )
      setTarget({ kind, id, x, y, ...(house && { house }) });
  };

  // Tastatur-Menü (und `contextmenu` ohne Maus) öffnet am Rand des Elements.
  const openAt = (el: Element, kind: "node" | "edge", id: string) => {
    const r = el.getBoundingClientRect();
    open(kind, id, r.left, r.bottom);
  };

  const onMouse =
    (kind: "node" | "edge") => (e: MouseEvent, item: FlowNode | FlowEdge) => {
      e.preventDefault();
      if (e.button === 2) open(kind, item.id, e.clientX, e.clientY);
      else openAt(e.currentTarget, kind, item.id);
    };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "ContextMenu" && !(e.shiftKey && e.key === "F10")) return;
    const el = e.target as HTMLElement;
    const kind = el.classList.contains("react-flow__node")
      ? "node"
      : el.classList.contains("react-flow__edge")
        ? "edge"
        : undefined;
    const id = el.dataset["id"];
    if (!kind || !id) return;
    e.preventDefault();
    openAt(el, kind, id);
  };

  const close = () => {
    setTarget(undefined);
  };

  const element = target && (
    <ContextMenu
      x={target.x}
      y={target.y}
      title={
        target.kind === "edge"
          ? "Verbindung"
          : (topology.zones.find((z) => z.id === target.id)?.label ??
            deviceName(topology, catalog, target.id))
      }
      entries={entries(target)}
      onClose={close}
    />
  );

  return {
    element,
    onNodeContextMenu: onMouse("node"),
    onEdgeContextMenu: onMouse("edge"),
    onKeyDown,
    /** Menü eines beliebigen Elements, für die 3D-Ansicht. */
    openFor: (id: string, x: number, y: number, house?: MenuEntry) => {
      const edge = topology.edges.some((e) => e.id === id);
      open(edge ? "edge" : "node", id, x, y, house);
    },
  };
}
