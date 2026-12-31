import {
  Background,
  ReactFlow,
  SelectionMode,
  useReactFlow,
  type EdgeTypes,
  type NodeChange,
  type NodeTypes,
  type OnEdgesChange,
  type OnNodesChange,
  type ReactFlowProps,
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
  openDropped,
  shownTopology,
  simLocked,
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
import { DeviceNode } from "./DeviceNode";
import { Overview } from "./Overview";
import { UndoTools } from "./UndoTools";
import { ZoneTools } from "./ZoneTools";
import { ZoneNode } from "./ZoneNode";
import { FloorBar, FloorLinks } from "./Floors";
import { TutorialCard } from "../panels/TutorialCard";
import { GuideCard } from "./GuideCard";
import { ScenarioCard } from "./ScenarioCard";
import { SecurityBadge } from "./SecurityBadge";
import { ViewFit, ZoomBar } from "./ZoomBar";
import { SimPacket } from "./SimPacket";
import { SimPlayer } from "./SimPlayer";
import type { BoundStep } from "../engine/simulation";
import { containedNodes, containedZones, placeOf } from "../engine/zones";
import { DRAG_TYPE, NODE_SIZE } from "./deviceStyle";
import {
  toFlow,
  type DeviceFlowNode,
  type ConnectionFlowEdge,
  type ZoneFlowNode,
} from "./toFlow";
import { MultiSelectBar } from "./MultiSelect";
import { fitPadding, outsideOf } from "./fit";
import { useChase, useFollow } from "./follow";
import { useConnecting } from "./useConnecting";
import { useContextMenu } from "./useContextMenu";
import "./canvas.css";

/** Die 3D-Bibliothek lädt erst beim Öffnen der Ansicht (R-1). */
const SpaceView = lazy(() => import("./space/SpaceView"));

const nodeTypes: NodeTypes = {
  device: DeviceNode,
  zone: ZoneNode,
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
 *
 * `viewOnly` zeigt nur Plan oder 3D und das Paket (H-1): nichts lässt sich wählen,
 * verschieben oder verbinden, Leisten und Karten fehlen.
 */
export function Canvas({ viewOnly = false }: { viewOnly?: boolean }) {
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
  const { space } = view;
  const multi = useUi((s) => s.multi);
  const tutorial = useUi((s) => s.tutorial);
  // Beides sperrt das Verschieben, die Leiste hätte keinen Sinn
  useEffect(() => {
    if (multi && (locked || space)) useUi.getState().setMulti(false);
  }, [multi, locked, space]);
  // Positionen während des Ziehens: erst beim Loslassen geht ein Schritt in den Verlauf
  const [drag, setDrag] = useState<Record<string, Point>>({});
  // Gemessene Größen von React Flow. Ohne sie verlieren neu gebaute Knoten ihre
  // Maße, und React Flow blendet die Kanten aus (z. B. während des Ziehens).
  const [sizes, setSizes] = useState<
    Record<string, { width: number; height: number }>
  >({});

  const marquee = useRef(false);

  // Teilstrecke des Pakets im aktuellen Schritt, -1 ohne Paket
  // Sie gilt nur für den Schritt, der sie gemeldet hat: sonst zählte beim Wechsel kurz die alte (#495)
  const [reached, setReached] = useState<{
    step: BoundStep | undefined;
    hop: number;
  }>({
    step: undefined,
    hop: -1,
  });
  const setHop = useCallback((hop: number) => {
    const { sim, steps } = useSim.getState();
    setReached({ step: steps[sim.step], hop });
  }, []);
  const hop =
    reached.step === simSteps[sim.step]
      ? reached.hop
      : sim.status === "running"
        ? 0
        : -1;

  const connecting = useConnecting();
  const menu = useContextMenu();

  const wasSpace = useRef(space);
  useEffect(() => {
    if (wasSpace.current === space) return;
    wasSpace.current = space;
    connecting.cancelClick();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur der Wechsel zählt
  }, [space]);

  const flow = useMemo(
    () => toFlow(topology, catalog, selection, drag),
    [topology, catalog, selection, drag],
  );
  // Aktueller Schritt der Simulation: Kanten, Knoten und das Gerät eines E-Schritts
  const lit =
    sim.status === "idle" || sim.status === "cancelled"
      ? undefined
      : simSteps[sim.step];
  // Grundriss (B-7, B-18): nur das gewählte Stockwerk oder Gebäude mit seinem Inhalt
  const chosen = topology.zones.find((z) => z.id === view.floor);
  const moving = sim.status === "running" && !reduceMotion;
  // Zwischen zwei Stockwerken zeigt der Plan das ganze Haus, sonst liefe das Paket durchs Leere (B-11)
  const crossing = useMemo(() => {
    if (!moving || space || !chosen) return false;
    const [a, b] = [lit?.nodes[hop], lit?.nodes[hop + 1]].map(
      (id) => id && placeOf(id, chosen, topology, NODE_SIZE)?.id,
    );
    return a !== undefined && b !== undefined && a !== b;
  }, [moving, space, chosen, lit, hop, topology]);
  const floor = crossing ? undefined : chosen;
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
  // In der Ansicht steht nach dem Ablauf wieder der ganze Plan da (H-4)
  const followed = viewOnly && sim.status === "done" ? undefined : lit;
  const chase = useChase(followed, viewOnly);
  useFollow(followed, floor?.id, chase !== undefined);
  const steered = useUi((s) => s.steered);
  // Geräte des Schritts außerhalb des Gebäudes gehören beim Abspielen zum Grundriss (B-11)
  const outside = useMemo(
    () => (floor && !space ? outsideOf(lit, floor, topology) : []),
    [floor, space, lit, topology],
  );
  // Außerhalb des gewählten Stockwerks ausgeblendet
  const off = useCallback(
    (...ids: string[]) =>
      onFloor !== undefined &&
      !ids.every((id) => onFloor.has(id) || outside.includes(id)),
    [onFloor, outside],
  );
  // Im Grundriss folgt die Ansicht dem Paket (B-11): unterwegs dem zuletzt erreichten
  // Gerät, von außen kommend dem nächsten im Haus, im Stand und ohne Paket
  // (reduzierte Bewegung) dem Ziel des Schritts
  useEffect(() => {
    const { view, setView } = useUi.getState();
    if (!lit || !view.floor) return;
    const t = shownTopology();
    const shown = t.zones.find((z) => z.id === view.floor);
    const ahead = lit.nodes.slice(moving ? Math.max(hop, 0) : -1);
    if (ahead.length === 0 && lit.anchor) ahead.push(lit.anchor);
    const next = ahead
      .map((id) => placeOf(id, shown, t, NODE_SIZE))
      .find((z) => z !== undefined);
    if (next && next.id !== view.floor) setView({ floor: next.id });
  }, [lit, hop, moving]);

  // Auf leerer Fläche bliebe das Einpassen bis zum ersten Element offen, es spränge dann in die Mitte (#419)
  const [filled] = useState(
    topology.nodes.length > 0 || topology.zones.length > 0,
  );

  const edges = useMemo(
    () =>
      flow.edges.map((e) => {
        if (!view.edges || off(e.source, e.target))
          return { ...e, hidden: true };
        const active = lit?.edges.includes(e.id);
        // Unverändertes behält seine Identität, sonst zeichnet React Flow alles neu
        if (!active) return e;
        return {
          ...e,
          className: lit?.edges[hop] === e.id ? "is-sim is-hop" : "is-sim",
          ariaLabel: `${e.ariaLabel ?? ""}, aktueller Schritt`,
        };
      }),
    [flow.edges, lit, hop, view.edges, off],
  );
  const resize = useUi((s) => s.zoneResize);
  const namedId = useUi((u) => u.naming?.id);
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
        if ((n.type === "zone" && !view.zones) || off(n.id))
          return { ...n, hidden: true };
        // Der Name, der gerade bearbeitet wird, liegt sonst unter den Geräten (B-24)
        if (n.id === namedId)
          return {
            ...n,
            zIndex: 2000,
            style: { pointerEvents: "none" as const },
          };
        const measured = n.type === "zone" ? undefined : sizes[n.id];
        return measured ? { ...n, measured } : n;
      }),
    [flow.nodes, sizes, resize, view.zones, off, namedId],
  );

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

  const marked = useUi((s) => s.marked);
  // Quelle einer Verbindung per Tastatur: gestrichelter Rahmen (CSS `.is-source`)
  const shown = useMemo(() => {
    const litNodes = new Set([
      ...(lit?.nodes ?? []),
      ...(lit?.anchor ? [lit.anchor] : []),
    ]);
    return nodes.map((n) =>
      litNodes.has(n.id)
        ? {
            ...n,
            className: "is-sim",
            ariaLabel: `${n.ariaLabel ?? ""}, aktueller Schritt`,
          }
        : n.id === connecting.source
          ? { ...n, className: "is-source" }
          : marked.includes(n.id)
            ? { ...n, className: "is-marked" }
            : n,
    );
  }, [nodes, lit, connecting.source, marked]);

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
    if (locked || space) {
      toast.show(
        locked
          ? "Während der Simulation ist die Topologie gesperrt."
          : "In der 3D-Ansicht lässt sich nichts ablegen. Wechsle zum Plan.",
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

  const editing: Partial<
    ReactFlowProps<DeviceFlowNode | ZoneFlowNode, ConnectionFlowEdge>
  > = {
    onConnect: connecting.onConnect,
    onConnectEnd: connecting.onConnectEnd,
    onClickConnectStart: connecting.onClickConnectStart,
    onClickConnectEnd: connecting.onClickConnectEnd,
    onNodeClick: connecting.onNodeClick,
    isValidConnection: connecting.isValidConnection,
    onKeyDown: (e) => {
      if (!locked && !space) connecting.onKeyDown(e);
      menu.onKeyDown(e);
    },
    onNodeContextMenu: menu.onNodeContextMenu,
    onEdgeContextMenu: menu.onEdgeContextMenu,
    onPaneClick: () => {
      connecting.cancelClick();
      select(undefined);
    },
    onDragOver: (e) => {
      const t = e.dataTransfer.types;
      if (!t.includes(DRAG_TYPE) && !t.includes("Files")) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
    },
    onDrop,
  };

  return (
    <>
      <ReactFlow
        nodes={shown}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        className={
          [
            reduceMotion && "is-reduced-motion",
            !view.handles && "is-no-handles",
            space && "is-space",
            lit && !steered && !reduceMotion && !space && !chase && "is-follow",
            viewOnly && "is-view-only",
          ]
            .filter(Boolean)
            .join(" ") || undefined
        }
        selectionMode={SelectionMode.Partial}
        selectionKeyCode={viewOnly ? null : "Shift"}
        // Der Beginn des Ziehens nähme das Gerät sonst aus der Mehrfachauswahl (M-12)
        selectNodesOnDrag={!multi}
        // Bereich aufziehen: Umschalt+Ziehen (React-Flow-Standard); Ziehen allein verschiebt die Ansicht
        // Neuer Bereich beginnt ohne die alte Auswahl
        onSelectionStart={() => {
          marquee.current = true;
          select(undefined);
        }}
        onSelectionEnd={() => {
          marquee.current = false;
        }}
        nodesDraggable={!viewOnly && !locked && !space}
        nodesConnectable={!viewOnly && !locked && !space}
        elementsSelectable={!viewOnly}
        nodesFocusable={!viewOnly}
        edgesFocusable={!viewOnly}
        {...(!viewOnly && editing)}
        onMove={(e) => {
          // Ohne Ereignis bewegt die App selbst
          if (e) useUi.getState().setSteered(true);
        }}
        deleteKeyCode={null}
        fitView={filled}
        // Auf dem Handy passt das Klinikum erst kleiner ganz ins Bild
        minZoom={viewOnly ? 0.05 : 0.2}
        maxZoom={2}
        fitViewOptions={{ maxZoom: 1, padding: fitPadding() }}
        elevateEdgesOnSelect={false}
        ariaLabelConfig={ariaLabelConfig}
      >
        <Background />
        {!reduceMotion && !space && (
          <SimPacket hop={hop} onHop={setHop} onMove={chase} />
        )}
        {!viewOnly && (
          <>
            <ZoneTools />
            <UndoTools />
          </>
        )}
        {space ? (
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
              viewOnly={viewOnly}
            />
          </Suspense>
        ) : viewOnly ? (
          <ViewFit />
        ) : multi ? (
          <MultiSelectBar />
        ) : (
          <ZoomBar />
        )}
        {!viewOnly && <FloorBar />}
        {floor && !space && view.edges && (
          <FloorLinks
            floor={floor}
            edges={flow.edges}
            list={outside.length === 0}
          />
        )}
        {!viewOnly && (
          <>
            <SecurityBadge />
            {/* Vor den anderen Karten, ihre Pillen rücken neben seinen Knopf */}
            <ScenarioCard />
            {tutorial && <TutorialCard />}
            <GuideCard />
            {view.minimap && !space && <Overview />}
          </>
        )}
      </ReactFlow>
      {!viewOnly && (
        <>
          <SimPlayer />
          {menu.element}
          <ExclusionDialog
            open={connecting.exclusion !== undefined}
            reason={connecting.exclusion ?? ""}
            onClose={connecting.closeExclusion}
          />
          <PortPicker
            pair={connecting.picking}
            onClose={connecting.closePicking}
          />
        </>
      )}
    </>
  );
}
