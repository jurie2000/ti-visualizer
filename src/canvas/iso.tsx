import {
  getViewportForBounds,
  useReactFlow,
  useReactFlowStoreApi,
  useUpdateNodeInternals,
  type Node,
  type FitViewOptions,
  type Rect,
  type ViewportHelperFunctionOptions,
} from "@xyflow/react";
import { useCallback, useLayoutEffect, useRef } from "react";
import { floorsOf, stackOf } from "../engine/zones";
import type { Node as TopoNode, Point } from "../schema";
import {
  ACCESS_SIZE,
  BUILDING_NAME_HEIGHT,
  FLOOR_NAME_WIDTH,
  LINKS_WIDTH,
  NODE_SIZE,
} from "./deviceStyle";
import type { ConnectionFlowEdge } from "./toFlow";
import {
  GUIDE_MIN_WIDTH,
  isoActive,
  simLocked,
  useSettings,
  useSim,
  shownTopology,
  useTopology,
  useUi,
} from "../store";

/** Kippung `t` von 0 (flach) bis 1 (isometrisch, I-2): Höhe stauchen, um 45° drehen. */
export const tilt = (t: number) =>
  `scaleY(${String(1 - t / 2)}) rotate(${String(45 * t)}deg)`;

/** Gegenstück zu `tilt`: hebt die Projektion für Beschriftungen auf, sie stehen aufrecht (I-8). */
export const untilt = (t: number) =>
  `rotate(${String(-45 * t)}deg) scaleY(${String(1 / (1 - t / 2))})`;

const setTilt = (dom: HTMLElement, t: number) => {
  dom.style.setProperty("--tiv-iso", tilt(t));
  dom.style.setProperty("--tiv-unrot", untilt(t));
};

/** Etiketten liegen über allen Quadern (die Tiefe der Quader zählt von 0 aufwärts, Zonen darunter). */
const LABEL_Z = 10_000;
const LABEL_SUFFIX = "~label";

/**
 * Tiefensortierung (I-7): Geräte mit größerem x+y liegen näher am Betrachter und
 * werden darüber gezeichnet. Jedes Gerät bekommt zusätzlich einen Etikettknoten
 * (I-8) über allen Quadern. Zonen behalten ihren zIndex.
 */
export function isoNodes<N extends Node>(nodes: N[]): N[] {
  const depth = (n: N) => n.position.x + n.position.y;
  const rank = new Map(
    nodes
      .filter((n) => n.type === "device")
      .sort((a, b) => depth(a) - depth(b))
      .map((n, i) => [n.id, i]),
  );
  return nodes.flatMap((n) => {
    const z = rank.get(n.id);
    if (z === undefined) return [n];
    const band = n.zIndex ?? 0;
    const label = {
      ...n,
      id: `${n.id}${LABEL_SUFFIX}`,
      type: "isoLabel",
      zIndex: band + LABEL_Z + z,
      selectable: false,
      draggable: false,
      connectable: false,
      focusable: false,
      ariaLabel: undefined,
      domAttributes: undefined,
    };
    return [{ ...n, zIndex: band + z }, label];
  });
}

type Stack = ReturnType<typeof stackOf>;
const middle = (n: Pick<Node, "position" | "width" | "height">): Point => ({
  x: n.position.x + (n.width ?? NODE_SIZE.width) / 2,
  y: n.position.y + (n.height ?? NODE_SIZE.height) / 2,
});

/** Stapelt Geräte und Zonen übereinander (B-9); ihre Mitte entscheidet über das Stockwerk (B-3). */
export const stackNodes = <N extends Node>(nodes: N[], stack: Stack): N[] =>
  nodes.map((n) => {
    const s = stack(middle(n));
    return {
      ...n,
      position: { x: n.position.x + s.x, y: n.position.y + s.y },
      zIndex: (n.zIndex ?? 0) + s.band,
    };
  });

/** Kanten zum Stapel aus `stackNodes`: Zwischenpunkte wandern mit ihrem Stockwerk, `nodes` in Planlage. */
export function stackEdges(
  edges: ConnectionFlowEdge[],
  nodes: readonly TopoNode[],
  stack: Stack,
): ConnectionFlowEdge[] {
  const bands = new Map(
    nodes.map((n) => [n.id, stack(middle({ position: n.position })).band]),
  );
  const shift = (p: Point): Point => {
    const s = stack(p);
    return { x: p.x + s.x, y: p.y + s.y };
  };
  return edges.map((e) => ({
    ...e,
    zIndex: Math.max(bands.get(e.source) ?? 0, bands.get(e.target) ?? 0),
    ...(e.data && {
      data: {
        ...e.data,
        waypoints: e.data.waypoints.map(shift),
        via: e.data.via.map(shift),
      },
    }),
  }));
}

/** Gerät, zu dem ein Etikettknoten gehört (`undefined` bei jedem anderen Knoten). */
export const labelOwner = (id: string) =>
  id.endsWith(LABEL_SUFFIX) ? id.slice(0, -LABEL_SUFFIX.length) : undefined;

const TILT_MS = 400;
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

const COS = Math.SQRT1_2;

/** Begrenzungsrechteck von `rects` nach der Projektion `tilt(1)` (ohne Verschiebung und Zoom). */
export function isoBounds(...rects: Rect[]): Rect {
  const pts = rects
    .flatMap((r) => [
      [r.x, r.y],
      [r.x + r.width, r.y],
      [r.x, r.y + r.height],
      [r.x + r.width, r.y + r.height],
    ])
    .map(([x = 0, y = 0]) => ({
      x: (x - y) * COS,
      y: (x + y) * COS * 0.5,
    }));
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return {
    x,
    y,
    width: Math.max(...xs) - x,
    height: Math.max(...ys) - y,
  };
}

/** Rand beim Einpassen wie vor React Flow 13 (dort `0.1`), Zahlen gelten jetzt als Pixel (#257). */
const FIT_PADDING = "4.5454%";

const FLOOR_BAR_SPACE = "110px";

/** Rand beim Einpassen; die offene Begleitkarte bleibt links frei, sonst liegt sie auf den Geräten ihrer Aufgaben (#363). */
export const fitPadding = (): NonNullable<FitViewOptions["padding"]> =>
  useUi.getState().guide?.view === "open" && window.innerWidth > GUIDE_MIN_WIDTH
    ? {
        x: FIT_PADDING,
        y: FIT_PADDING,
        left: "384px",
      }
    : FIT_PADDING;

/** Passt die sichtbare Fläche ein, in der isometrischen Ansicht die projizierte (I-3). */
export function useFit() {
  const { fitView, getNodes, getNodesBounds, setViewport } = useReactFlow();
  const { viewportStore } = useReactFlowStoreApi();
  return useCallback(
    (options?: ViewportHelperFunctionOptions) => {
      const { iso, floor } = useUi.getState().view;
      const { zones } = shownTopology();
      const shownZone = zones.find((z) => z.id === floor);
      const area = shownZone?.area;
      const building = shownZone?.kind === "gebaeude";
      // Treppenhaus und Fahrstuhl ragen rechts über ihr Stockwerk hinaus (B-15)
      const access = zones.some((z) => z.access) ? ACCESS_SIZE : 0;
      let bounds: Rect;
      let padding = fitPadding();
      if (iso) {
        const shown = getNodes().filter((n) => !n.hidden);
        if (shown.length === 0) return;
        if (floorsOf(zones).length > 0) {
          // Gestapelte Stockwerke liegen in der Ebene schräg zueinander: je Knoten projizieren
          bounds = isoBounds(
            ...shown.map((n) => {
              const b = getNodesBounds([n]);
              return n.type === "zone" ? { ...b, width: b.width + access } : b;
            }),
          );
          // Die Stockwerkleiste und die Namen der obersten Räume brauchen oben Platz (B-13)
          padding = {
            ...(typeof padding === "object"
              ? padding
              : { x: padding, bottom: padding }),
            top: FLOOR_BAR_SPACE,
          };
        } else bounds = isoBounds(getNodesBounds(shown));
      } else if (area) {
        // Links oder beim Gebäude oben steht der Name, rechts stehen die Verweise (B-7, B-8, B-18)
        const [left, top] = building
          ? [0, BUILDING_NAME_HEIGHT]
          : [FLOOR_NAME_WIDTH, 0];
        bounds = {
          x: area.x - left,
          y: area.y - top,
          width: left + area.w + (building ? 0 : access) + LINKS_WIDTH,
          height: top + area.h,
        };
      } else {
        void fitView({ padding: fitPadding(), ...options });
        return;
      }
      const { width, height } = viewportStore.getState();
      void setViewport(
        getViewportForBounds(bounds, width, height, 0.2, 2, padding),
        options,
      );
    },
    [fitView, getNodes, getNodesBounds, setViewport, viewportStore],
  );
}

/**
 * Hängt Verschiebung und Zoom von React Flow vor die Projektion (CSS `.is-iso`).
 * Per Store-Abo statt Render, damit Schwenken ohne React-Arbeit läuft.
 */
export function IsoViewport({ iso }: { iso: boolean }) {
  const { optionsStore, viewportStore } = useReactFlowStoreApi();
  const fit = useFit();
  const updateNodeInternals = useUpdateNodeInternals();
  // Aktuelle Kippung, damit ein Umschalten mitten im Übergang von dort aus umkehrt (I-6)
  const current = useRef(useUi.getState().tilted ? 1 : 0);
  useLayoutEffect(() => {
    const dom = optionsStore.getState().domNode;
    const viewport = dom?.querySelector<HTMLElement>(".react-flow__viewport");
    if (!dom || !viewport) return;
    const write = (t: number[]) => {
      const [x = 0, y = 0, k = 1] = t;
      viewport.style.setProperty(
        "--tiv-vp",
        `translate(${String(x)}px, ${String(y)}px) scale(${String(k)})`,
      );
    };
    setTilt(dom, current.current);
    write(viewportStore.getState().transform);
    const off = viewportStore.subscribe((s, prev) => {
      if (s.transform !== prev.transform) write(s.transform);
    });
    return () => {
      off();
      dom.style.removeProperty("--tiv-iso");
      dom.style.removeProperty("--tiv-unrot");
      viewport.style.removeProperty("--tiv-vp");
      // Kein hängender Zustand, wenn die Ebene mitten in der Kippung verschwindet
      useUi.getState().setTilted(false);
    };
  }, [optionsStore, viewportStore]);

  // Kippt die Ebene und passt sie dabei ein (I-3, I-6)
  useLayoutEffect(() => {
    const dom = optionsStore.getState().domNode;
    if (!dom) return;
    const from = current.current;
    const to = iso ? 1 : 0;
    const ui = useUi.getState();
    if (iso) ui.setTilted(true);
    const reduced =
      useSettings.getState().reduceMotion ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ms = reduced ? 0 : TILT_MS * Math.abs(to - from);
    if (from !== to) fit({ duration: ms, ease, interpolate: "linear" });
    const finish = () => {
      current.current = to;
      setTilt(dom, to);
      if (to > 0) return;
      useUi.getState().setTilted(false);
      // Die Handle-Lagen wurden in der Projektion gemessen
      updateNodeInternals(
        useTopology.getState().topology.nodes.map((n) => n.id),
      );
    };
    if (ms === 0) {
      finish();
      return;
    }
    const start = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min((now - start) / ms, 1);
      if (p >= 1) {
        finish();
        return;
      }
      current.current = from + (to - from) * ease(p);
      setTilt(dom, current.current);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur der Wechsel zählt
  }, [iso]);
  return null;
}

/** Lage ist gesperrt: während der Simulation und in der isometrischen Ansicht (I-4). */
export function useEditLocked() {
  const sim = useSim((s) => s.sim);
  const iso = useUi(isoActive);
  return simLocked(sim) || iso;
}
