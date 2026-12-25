import {
  getViewportForBounds,
  useReactFlow,
  useReactFlowStoreApi,
  type FitViewOptions,
} from "@xyflow/react";
import { useCallback } from "react";
import {
  GUIDE_MIN_WIDTH,
  shownTopology,
  simLocked,
  useSim,
  useUi,
} from "../store";
import {
  ACCESS_SIZE,
  BUILDING_NAME_HEIGHT,
  FLOOR_NAME_WIDTH,
  LINKS_WIDTH,
} from "./deviceStyle";

/** Rand beim Einpassen wie vor React Flow 13 (dort `0.1`), Zahlen gelten jetzt als Pixel (#257). */
const FIT_PADDING = "4.5454%";

/** Rand beim Einpassen; die offene Begleitkarte bleibt links frei, sonst liegt sie auf den Geräten ihrer Aufgaben (#363). */
export const fitPadding = (): NonNullable<FitViewOptions["padding"]> =>
  useUi.getState().guide?.view === "open" && window.innerWidth > GUIDE_MIN_WIDTH
    ? {
        x: FIT_PADDING,
        y: FIT_PADDING,
        left: "384px",
      }
    : FIT_PADDING;

/** Passt die sichtbare Fläche ein, bei gewähltem Stockwerk oder Gebäude nur dieses (B-7, B-18). */
export function useFit() {
  const { fitView, setViewport } = useReactFlow();
  const { viewportStore } = useReactFlowStoreApi();
  return useCallback(() => {
    const { floor } = useUi.getState().view;
    const { zones } = shownTopology();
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
    const { width, height } = viewportStore.getState();
    void setViewport(
      getViewportForBounds(bounds, width, height, 0.2, 2, padding),
    );
  }, [fitView, setViewport, viewportStore]);
}

/** Lage ist gesperrt: während der Simulation und in der 3D-Ansicht (R-1). */
export function useEditLocked() {
  const sim = useSim((s) => s.sim);
  const space = useUi((s) => s.view.space);
  return simLocked(sim) || space;
}
