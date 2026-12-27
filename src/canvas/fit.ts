import {
  getViewportForBounds,
  useReactFlow,
  useReactFlowStoreApi,
  type FitViewOptions,
  type Node as FlowNode,
} from "@xyflow/react";
import { useCallback } from "react";
import {
  cardOpen,
  GUIDE_MIN_WIDTH,
  shownTopology,
  simLocked,
  useSim,
  useUi,
} from "../store";
import type { BoundStep } from "../engine/simulation";
import { placeOf } from "../engine/zones";
import type { Topology, Zone } from "../schema";
import {
  ACCESS_SIZE,
  BUILDING_NAME_HEIGHT,
  FLOOR_NAME_WIDTH,
  LINKS_WIDTH,
  NODE_SIZE,
} from "./deviceStyle";

/** Rand beim Einpassen wie vor React Flow 13 (dort `0.1`), Zahlen gelten jetzt als Pixel (#257). */
const FIT_PADDING = "4.5454%";

/** Rand beim Einpassen; die offene Begleitkarte bleibt links frei, sonst liegt sie auf den Geräten ihrer Aufgaben (#363). */
export const fitPadding = (): NonNullable<FitViewOptions["padding"]> =>
  cardOpen() && window.innerWidth > GUIDE_MIN_WIDTH
    ? {
        x: FIT_PADDING,
        y: FIT_PADDING,
        left: "384px",
      }
    : FIT_PADDING;

/**
 * Geräte des Schritts außerhalb der Gebäude, die auf seinem Weg direkt an die gezeigte
 * Fläche anschließen: der Grundriss zeigt sie beim Abspielen mit (B-11).
 */
export function outsideOf(
  step: BoundStep | undefined,
  shown: Zone,
  t: Pick<Topology, "nodes" | "zones">,
): string[] {
  const found: string[] = [];
  let run: string[] = [];
  let near = false;
  for (const id of step?.nodes ?? []) {
    const place = placeOf(id, shown, t, NODE_SIZE);
    if (!place) {
      run.push(id);
      continue;
    }
    const here = place.id === shown.id;
    if (near || here) found.push(...run);
    run = [];
    near = here;
  }
  return near ? [...found, ...run] : found;
}

/** Passt die sichtbare Fläche ein, bei gewähltem Stockwerk oder Gebäude nur dieses (B-7, B-18). */
export function useFit() {
  const { fitView, setViewport, getNodesBounds } = useReactFlow();
  const { viewportStore } = useReactFlowStoreApi();
  return useCallback(() => {
    const { floor } = useUi.getState().view;
    const topology = shownTopology();
    const { zones } = topology;
    const shown = zones.find((z) => z.id === floor);
    const padding = fitPadding();
    if (!shown) {
      void fitView({ padding });
      return;
    }
    const { area } = shown;
    const building = shown.kind === "gebaeude";
    // Treppenhaus und Fahrstuhl ragen rechts über ihr Stockwerk hinaus (B-15)
    const access = zones.some((z) => z.access) ? ACCESS_SIZE : 0;
    // Links oder beim Gebäude oben steht der Name, rechts stehen die Verweise (B-7, B-8, B-18)
    const [left, top] = building
      ? [0, BUILDING_NAME_HEIGHT]
      : [FLOOR_NAME_WIDTH, 0];
    const bounds = {
      x: area.x - left,
      y: area.y - top,
      width: left + area.w + (building ? 0 : access) + LINKS_WIDTH,
      height: top + area.h,
    };
    const { sim, steps } = useSim.getState();
    const outside = simLocked(sim)
      ? outsideOf(steps[sim.step], shown, topology)
      : [];
    if (outside.length > 0) {
      const box = getNodesBounds(outside);
      const right = Math.max(bounds.x + bounds.width, box.x + box.width);
      const bottom = Math.max(bounds.y + bounds.height, box.y + box.height);
      bounds.x = Math.min(bounds.x, box.x);
      bounds.y = Math.min(bounds.y, box.y);
      bounds.width = right - bounds.x;
      bounds.height = bottom - bounds.y;
    }
    const { width, height } = viewportStore.getState();
    void setViewport(
      getViewportForBounds(bounds, width, height, 0.2, 2, padding),
    );
  }, [fitView, setViewport, getNodesBounds, viewportStore]);
}

/** Gemessene Kachelgrößen (Kartenmarken, Anschlüsse, Namenszeilen). */
export const measuredSizes = (nodes: readonly FlowNode[]) =>
  new Map(
    nodes.flatMap(({ id, measured: m }) =>
      m?.width && m.height ? [[id, { width: m.width, height: m.height }]] : [],
    ),
  );

/** Lage ist gesperrt: während der Simulation und in der 3D-Ansicht (R-1). */
export function useEditLocked() {
  const sim = useSim((s) => s.sim);
  const space = useUi((s) => s.view.space);
  return simLocked(sim) || space;
}
