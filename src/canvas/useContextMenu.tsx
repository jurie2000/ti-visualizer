import type { Edge as FlowEdge, Node as FlowNode } from "@xyflow/react";
import { useState, type KeyboardEvent, type MouseEvent } from "react";
import { TerminalDialog } from "../dialogs/TerminalDialog";
import { availableActions } from "../engine/actions";
import {
  simLocked,
  useCatalog,
  useSettings,
  useSim,
  useTopology,
  useUi,
} from "../store";
import { useToast } from "../ui/Toast";
import { KIND_NAME } from "./toFlow";
import { ContextMenu, type MenuEntry } from "./ContextMenu";

type Target = {
  kind: "node" | "edge" | "zone";
  id: string;
  x: number;
  y: number;
  /** Klein am Zeiger, nur mit dem, was gerade geht (3D-Ansicht). */
  compact?: boolean;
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
  const mode = useSettings((s) => s.mode);
  const toast = useToast();
  const [target, setTarget] = useState<Target>();
  const [choosing, setChoosing] = useState<{
    nodeId: string;
    actionId: string;
    name: string;
    terminals: string[];
  }>();

  const nameOf = (id: string) => {
    const n = topology.nodes.find((x) => x.id === id);
    return n
      ? (n.label ??
          catalog.deviceTypes.find((d) => d.id === n.type)?.name ??
          n.type)
      : id;
  };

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
    const actions = availableActions(node, topology, catalog, mode).map(
      (a): MenuEntry => ({
        id: `action-${a.id}`,
        label: a.name,
        group: a.category,
        section: a.section,
        ...(!a.enabled && {
          disabledReason: a.disabledReason || "Nicht ausführbar.",
        }),
        onSelect: () => {
          if (a.chooseTerminal) {
            setChoosing({
              nodeId: node.id,
              actionId: a.id,
              name: a.name,
              terminals: a.chooseTerminal,
            });
            return;
          }
          useUi.getState().startAction({
            nodeId: node.id,
            actionId: a.id,
            ...(a.terminal && { terminal: a.terminal }),
          });
          toast.show(`„${a.name}“ gewählt.`);
        },
      }),
    );
    const locks = actions.filter((a) => a.disabledReason).length;
    const shown = t.compact
      ? actions
          .filter((a) => !a.disabledReason)
          .map(({ id, label, onSelect }) => ({ id, label, onSelect }))
      : actions;
    return [
      {
        id: "details",
        label: "Details",
        onSelect: () => {
          useUi.getState().select({ kind: "node", id: node.id });
        },
      },
      ...shown,
      ...(t.compact && locks > 0
        ? [
            {
              id: "all",
              label: `Alle Aktionen, auch ${String(locks)} gesperrte`,
              onSelect: () => {
                setTarget({ ...t, compact: false });
              },
            },
          ]
        : []),
      fault(node.fault ? "Wieder in Betrieb nehmen" : "Ausfall simulieren"),
    ];
  };

  const open = (
    item: "node" | "edge",
    id: string,
    x: number,
    y: number,
    extra?: Pick<Target, "compact" | "house">,
  ) => {
    const has = (list: { id: string }[]) => list.some((e) => e.id === id);
    // Für React Flow ist auch eine Zone ein Knoten
    const kind =
      item === "node" && has(topology.zones) ? ("zone" as const) : item;
    if (
      kind === "zone" ||
      has(item === "node" ? topology.nodes : topology.edges)
    )
      setTarget({ kind, id, x, y, ...extra });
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

  const element = (
    <>
      {target && (
        <ContextMenu
          key={target.compact ? "klein" : "gross"}
          x={target.x}
          y={target.y}
          title={
            target.kind === "edge"
              ? "Verbindung"
              : (topology.zones.find((z) => z.id === target.id)?.label ??
                nameOf(target.id))
          }
          compact={target.compact ?? false}
          entries={entries(target)}
          onClose={close}
        />
      )}
      <TerminalDialog
        options={(choosing?.terminals ?? []).map((id) => ({
          id,
          name: nameOf(id),
        }))}
        onClose={() => {
          setChoosing(undefined);
        }}
        onChoose={(terminal) => {
          if (choosing)
            useUi.getState().startAction({
              nodeId: choosing.nodeId,
              actionId: choosing.actionId,
              terminal,
            });
          setChoosing(undefined);
          if (choosing) toast.show(`„${choosing.name}“ gewählt.`);
        }}
      />
    </>
  );

  return {
    element,
    onNodeContextMenu: onMouse("node"),
    onEdgeContextMenu: onMouse("edge"),
    onKeyDown,
    /** Menü eines beliebigen Elements, für die 3D-Ansicht. */
    openFor: (id: string, x: number, y: number, house?: MenuEntry) => {
      const edge = topology.edges.some((e) => e.id === id);
      open(edge ? "edge" : "node", id, x, y, {
        compact: true,
        ...(house && { house }),
      });
    },
  };
}
