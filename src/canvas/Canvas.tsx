import {
  Background,
  MiniMap,
  ReactFlow,
  SelectionMode,
  useReactFlow,
  type EdgeTypes,
  type NodeChange,
  type NodeTypes,
  type OnEdgesChange,
  type OnNodesChange,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
} from "react";
import type { Point } from "../schema";
import {
  isoActive,
  openDropped,
  shownTopology,
  simLocked,
  spatial,
  useCatalog,
  useSettings,
  useShownTopology,
  useSim,
  useTopology,
  useUi,
} from "../store";
import type { Selection } from "../store/uiStore";
import { useToast } from "../ui/Toast";
import { ExclusionDialog } from "../dialogs/ExclusionDialog";
import { PortPicker } from "../dialogs/PortPicker";
import { ConnectionEdge } from "./ConnectionEdge";
import { DeviceNode, IsoLabel } from "./DeviceNode";
import { UndoTools } from "./UndoTools";
import { ZoneTools } from "./ZoneTools";
import { ZoneNode } from "./ZoneNode";
import { FloorBar, FloorLinks } from "./Floors";
import { GuideCard } from "./GuideCard";
import { SecurityBadge } from "./SecurityBadge";
import { ZoomBar } from "./ZoomBar";
import { SimPacket } from "./SimPacket";
import { SimPlayer } from "./SimPlayer";
import {
  autoGap,
  containedNodes,
  containedZones,
  floorsOf,
  placeOf,
  stackOf,
} from "../engine/zones";
import { DRAG_TYPE, NODE_SIZE, categoryColor } from "./deviceStyle";
import {
  toFlow,
  type DeviceFlowNode,
  type ConnectionFlowEdge,
  type ZoneFlowNode,
} from "./toFlow";
import {
  fitPadding,
  IsoViewport,
  isoNodes,
  labelOwner,
  stackEdges,
  stackNodes,
} from "./iso";
import { useConnecting } from "./useConnecting";
import { useContextMenu } from "./useContextMenu";
import "./canvas.css";

/** Die 3D-Bibliothek lädt erst beim Öffnen der Ansicht (R-1). */
const SpaceView = lazy(() => import("./space/SpaceView"));

const nodeTypes: NodeTypes = {
  device: DeviceNode,
  zone: ZoneNode,
  isoLabel: IsoLabel,
};
const edgeTypes: EdgeTypes = {
  connection: ConnectionEdge,
};

const ariaLabelConfig = {
  "node.a11yDescription.default":
    "Enter oder Leertaste wählt das Gerät oder die Zone, danach verschieben die Pfeiltasten es. Mit Umschalt geht es in größeren Schritten. Die Taste V wählt ein Gerät als Quelle einer Verbindung, V am Zielgerät verbindet.",
  "node.a11yDescription.keyboardDisabled":
    "Enter oder Leertaste wählt das Gerät.",
  "node.a11yDescription.ariaLiveMessage": ({
    direction,
    x,
    y,
  }: {
    direction: string;
    x: number;
    y: number;
  }) =>
    `Nach ${{ up: "oben", down: "unten", left: "links", right: "rechts" }[direction] ?? direction} verschoben, neue Position x ${String(x)}, y ${String(y)}`,
  "edge.a11yDescription.default": "Enter oder Leertaste wählt die Verbindung.",
  "minimap.ariaLabel": "Übersichtskarte",
  "handle.ariaLabel": "Anschlusspunkt",
};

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

/**
 * Die Canvas zeigt die Topologie aus dem Store und schreibt Änderungen nur über
 * Store-Aktionen zurück.
 *
 * Braucht einen `ReactFlowProvider` darüber (App-Shell, damit die Palette
 * dieselbe Ansicht kennt). Drop aus der Palette: `onDrop` unten.
 *
 * Erweiterungspunkte:
 * Verbinden (T-204) steckt in `useConnecting`, das Kontextmenü (T-404) in `useContextMenu`.
 */
export function Canvas() {
  const topology = useShownTopology();
  const moveNodes = useTopology((s) => s.moveNodes);
  const moveZone = useTopology((s) => s.moveZone);
  const addNode = useTopology((s) => s.addNode);
  const { screenToFlowPosition } = useReactFlow();
  const toast = useToast();
  const catalog = useCatalog((s) => s.catalog);
  const selection = useUi((s) => s.selection);
  const sim = useSim((s) => s.sim);
  const simSteps = useSim((s) => s.steps);
  const reduceMotion = useSettings((s) => s.reduceMotion);
  const locked = simLocked(sim);
  const select = useUi((s) => s.select);
  const view = useUi((s) => s.view);
  const iso = useUi(isoActive);
  const away = useUi(spatial);
  // Positionen während des Ziehens: erst beim Loslassen geht ein Schritt in den Verlauf
  const [drag, setDrag] = useState<Record<string, Point>>({});
  // Gemessene Größen von React Flow. Ohne sie verlieren neu gebaute Knoten ihre
  // Maße, und React Flow blendet die Kanten aus (z. B. während des Ziehens).
  const [sizes, setSizes] = useState<
    Record<string, { width: number; height: number }>
  >({});

  const marquee = useRef(false);

  // Teilstrecke des Pakets im aktuellen Schritt, -1 ohne Paket
  const [hop, setHop] = useState(-1);

  const connecting = useConnecting();
  const menu = useContextMenu();

  const wasIso = useRef(view.iso);
  useEffect(() => {
    if (wasIso.current === view.iso) return;
    wasIso.current = view.iso;
    connecting.cancelClick();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur der Wechsel zählt
  }, [view.iso]);

  const flow = useMemo(
    () => toFlow(topology, catalog, selection, drag),
    [topology, catalog, selection, drag],
  );
  // Grundriss (B-7, B-18): nur das gewählte Stockwerk oder Gebäude mit seinem Inhalt
  const floor = topology.zones.find((z) => z.id === view.floor);
  const onFloor = useMemo(
    () =>
      floor &&
      new Set([
        floor.id,
        ...containedZones(floor, topology.zones).map((z) => z.id),
        ...containedNodes(floor, topology.nodes, NODE_SIZE).map((n) => n.id),
      ]),
    [floor, topology],
  );
  // Außerhalb des gewählten Stockwerks: flach ausgeblendet, isometrisch blass (B-10)
  const off = useCallback(
    (...ids: string[]) =>
      onFloor !== undefined && !ids.every((id) => onFloor.has(id)),
    [onFloor],
  );
  // Aktueller Schritt der Simulation: Kanten, Knoten und das Gerät eines E-Schritts
  const lit =
    sim.status === "idle" || sim.status === "cancelled"
      ? undefined
      : simSteps[sim.step];
  // Im Grundriss folgt die Ansicht dem Paket (B-11): unterwegs dem zuletzt erreichten
  // Gerät, im Stand und ohne Paket (reduzierte Bewegung) dem Ziel des Schritts
  const at =
    sim.status === "running" && !reduceMotion
      ? lit?.nodes[Math.max(hop, 0)]
      : lit?.nodes.at(-1);
  const simNode = at ?? lit?.anchor;
  useEffect(() => {
    const { view, setView } = useUi.getState();
    if (!simNode || !view.floor || view.iso) return;
    const t = shownTopology();
    const shown = t.zones.find((z) => z.id === view.floor);
    const next = placeOf(simNode, shown, t, NODE_SIZE);
    if (next && next.id !== view.floor) setView({ floor: next.id });
  }, [simNode]);
  // Gestapeltes Gebäude (B-9). Beim Zurückkippen liegt der Plan sofort wieder flach,
  // damit das Einpassen stimmt (I-3).
  const stack = useMemo(
    () =>
      view.iso && floorsOf(topology.zones).length > 0
        ? stackOf(topology.zones, view.floorGap ?? autoGap(topology.zones))
        : undefined,
    [topology.zones, view.iso, view.floorGap],
  );

  const edges = useMemo(
    () =>
      flow.edges.map((e) => {
        const away = off(e.source, e.target);
        if (!view.edges || (!iso && away)) return { ...e, hidden: true };
        const active = lit?.edges.includes(e.id);
        // Labels im Gebäude nur, wo sie nichts verdecken oder gebraucht werden (B-10, B-13)
        const quiet =
          stack && !active && !e.selected && (away || !e.data?.fault);
        // Unverändertes behält seine Identität, sonst zeichnet React Flow alles neu
        if (!quiet && !active && !away) return e;
        return {
          ...e,
          ...(quiet && e.data && { data: { ...e.data, quiet } }),
          ...(active
            ? {
                className:
                  lit?.edges[hop] === e.id ? "is-sim is-hop" : "is-sim",
                ariaLabel: `${e.ariaLabel ?? ""}, aktueller Schritt`,
              }
            : away && { className: "is-dim" }),
        };
      }),
    [flow.edges, lit, hop, view.edges, iso, off, stack],
  );
  const resize = useUi((s) => s.zoneResize);
  const nodes = useMemo(
    () =>
      flow.nodes.map((n) => {
        // Zone mit gezogenem Anfasser: vorläufige Lage und Größe bis zum Loslassen (T-716)
        if (resize?.id === n.id)
          return {
            ...n,
            position: { x: resize.x, y: resize.y },
            width: resize.w,
            height: resize.h,
            measured: { width: resize.w, height: resize.h },
          };
        if (
          (n.type === "zone" && !view.zones) ||
          (!iso && off(n.id)) ||
          // Isometrisch liegen die Stockwerke übereinander, der Umriss im Plan passt dann nicht mehr
          (iso && n.type === "zone" && n.data.zone.kind === "gebaeude")
        )
          return { ...n, hidden: true };
        const measured = n.type === "zone" ? undefined : sizes[n.id];
        if (!measured && !stack)
          return off(n.id) ? { ...n, className: "is-dim" } : n;
        const m = {
          ...n,
          ...(measured && { measured }),
          // Etikett im Gebäude nur auf dem gewählten Stockwerk ausführlich (B-13)
          ...(n.type === "device" &&
            stack && { data: { ...n.data, brief: !floor || off(n.id) } }),
        } as typeof n;
        return off(n.id) ? { ...m, className: "is-dim" } : m;
      }),
    [flow.nodes, sizes, resize, view.zones, iso, off, stack, floor],
  );

  const onNodesChange: OnNodesChange<DeviceFlowNode | ZoneFlowNode> = (
    changes,
  ) => {
    const dropped: Record<string, Point> = {};
    const picked = selectionFrom(
      changes.toArray(),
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
      } else if (c.type === "dimensions" && c.dimensions && !labelOwner(c.id)) {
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
    if (marquee.current) return;
    for (const c of changes)
      if (c.type === "select" && c.selected) select({ kind: "edge", id: c.id });
  };

  // Quelle einer Verbindung per Tastatur: gestrichelter Rahmen (CSS `.is-source`)
  const shown = useMemo(() => {
    const litNodes = new Set([
      ...(lit?.nodes ?? []),
      ...(lit?.anchor ? [lit.anchor] : []),
    ]);
    const marked = nodes.map((n) =>
      litNodes.has(n.id)
        ? {
            ...n,
            className: "is-sim",
            ariaLabel: `${n.ariaLabel ?? ""}, aktueller Schritt`,
          }
        : n.id === connecting.source
          ? { ...n, className: "is-source" }
          : n,
    );
    return iso ? isoNodes(stack ? stackNodes(marked, stack) : marked) : marked;
  }, [nodes, lit, connecting.source, iso, stack]);
  const shownEdges = useMemo(
    () => (stack ? stackEdges(edges, topology.nodes, stack) : edges),
    [edges, topology.nodes, stack],
  );

  // Drop aus der Palette: Mauszeiger ist die Mitte des neuen Geräts
  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    const type = e.dataTransfer.getData(DRAG_TYPE);
    if (!type) {
      // Datei von außen (Palette-Geräte tragen DRAG_TYPE): öffnen statt Gerät anlegen
      const file = e.dataTransfer.files.item(0);
      if (!file) return;
      e.preventDefault();
      void openDropped(e.dataTransfer.items[0], file).then((reason) => {
        if (reason) toast.show(reason, "error");
      });
      return;
    }
    e.preventDefault();
    if (locked || away) {
      toast.show(
        locked
          ? "Während der Simulation ist die Topologie gesperrt."
          : "In der räumlichen Ansicht lässt sich nichts ablegen. Wechsle zum Plan.",
      );
      return;
    }
    const p = screenToFlowPosition({ x: e.clientX, y: e.clientY });
    const result = addNode(type, {
      x: Math.round(p.x - NODE_SIZE.width / 2),
      y: Math.round(p.y - NODE_SIZE.height / 2),
    });
    if (!result.ok) toast.show(result.reason);
  };

  return (
    <>
      <ReactFlow
        nodes={shown}
        edges={shownEdges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        className={
          [
            reduceMotion && "is-reduced-motion",
            !view.handles && "is-no-handles",
            iso && "is-iso",
            view.space && "is-space",
          ]
            .filter(Boolean)
            .join(" ") || undefined
        }
        selectionMode={SelectionMode.Partial}
        selectionKeyCode={iso ? null : "Shift"}
        // Bereich aufziehen: Umschalt+Ziehen (React-Flow-Standard); Ziehen allein verschiebt die Ansicht
        // Neuer Bereich beginnt ohne die alte Auswahl
        onSelectionStart={() => {
          marquee.current = true;
          select(undefined);
        }}
        onSelectionEnd={() => {
          marquee.current = false;
        }}
        nodesDraggable={!locked && !away}
        nodesConnectable={!locked && !away}
        onConnect={connecting.onConnect}
        onConnectEnd={connecting.onConnectEnd}
        onClickConnectStart={connecting.onClickConnectStart}
        onClickConnectEnd={connecting.onClickConnectEnd}
        onNodeClick={(e, n) => {
          // Klick auf ein Etikett der isometrischen Ansicht wählt sein Gerät
          const owner = labelOwner(n.id);
          if (owner) select({ kind: "node", id: owner });
          else connecting.onNodeClick(e, n);
        }}
        isValidConnection={connecting.isValidConnection}
        onKeyDown={(e) => {
          if (!locked && !away) connecting.onKeyDown(e);
          menu.onKeyDown(e);
        }}
        onNodeContextMenu={menu.onNodeContextMenu}
        onEdgeContextMenu={menu.onEdgeContextMenu}
        onPaneClick={() => {
          connecting.cancelClick();
          select(undefined);
        }}
        onDragOver={(e) => {
          const t = e.dataTransfer.types;
          if (!t.includes(DRAG_TYPE) && !t.includes("Files")) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
        }}
        onDrop={onDrop}
        deleteKeyCode={null}
        fitView
        minZoom={0.2}
        maxZoom={2}
        fitViewOptions={{ maxZoom: 1, padding: fitPadding() }}
        elevateEdgesOnSelect={false}
        ariaLabelConfig={ariaLabelConfig}
      >
        <Background />
        {iso && <IsoViewport iso={view.iso} />}
        {!reduceMotion && !view.space && <SimPacket hop={hop} onHop={setHop} />}
        <ZoneTools />
        <UndoTools />
        {view.space ? (
          <Suspense
            fallback={
              <p className="tiv-canvas__loading" role="status">
                3D-Ansicht lädt …
              </p>
            }
          >
            <SpaceView
              onMenu={menu.openFor}
              lit={lit}
              hop={hop}
              onHop={setHop}
            />
          </Suspense>
        ) : (
          <ZoomBar />
        )}
        <FloorBar />
        {floor && !iso && !view.space && view.edges && (
          <FloorLinks floor={floor} edges={flow.edges} />
        )}
        <SecurityBadge />
        <GuideCard />
        {view.minimap && !iso && !view.space && (
          <MiniMap
            pannable
            zoomable
            nodeColor={(n) => {
              if (n.type === "zone") return "transparent";
              const device = (n as DeviceFlowNode).data.device;
              return categoryColor(device.category);
            }}
          />
        )}
      </ReactFlow>
      <SimPlayer />
      {menu.element}
      <ExclusionDialog
        open={connecting.exclusion !== undefined}
        reason={connecting.exclusion ?? ""}
        onClose={connecting.closeExclusion}
      />
      <PortPicker pair={connecting.picking} onClose={connecting.closePicking} />
    </>
  );
}
