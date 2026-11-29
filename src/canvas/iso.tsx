import {
  getViewportForBounds,
  useReactFlow,
  useStoreApi,
  type Rect,
} from "@xyflow/react";
import { useCallback, useLayoutEffect } from "react";
import { simLocked, useSim, useUi } from "../store";

/** Isometrie (I-2): um 45° drehen, dann die Höhe halbieren. Gilt für die ganze Ebene. */
export const ISO = "scaleY(0.5) rotate(45deg)";

const COS = Math.SQRT1_2;

/** Begrenzungsrechteck von `r` nach der Projektion `ISO` (ohne Verschiebung und Zoom). */
export function isoBounds(r: Rect): Rect {
  const pts = [
    [r.x, r.y],
    [r.x + r.width, r.y],
    [r.x, r.y + r.height],
    [r.x + r.width, r.y + r.height],
  ].map(([x = 0, y = 0]) => ({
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

/** Passt die sichtbare Fläche ein, in der isometrischen Ansicht die projizierte (I-3). */
export function useFit() {
  const { fitView, getNodes, getNodesBounds, setViewport } = useReactFlow();
  const store = useStoreApi();
  return useCallback(() => {
    if (!useUi.getState().view.iso) {
      void fitView();
      return;
    }
    const shown = getNodes().filter((n) => !n.hidden);
    if (shown.length === 0) return;
    const { width, height } = store.getState();
    void setViewport(
      getViewportForBounds(
        isoBounds(getNodesBounds(shown)),
        width,
        height,
        0.2,
        2,
        0.1,
      ),
    );
  }, [fitView, getNodes, getNodesBounds, setViewport, store]);
}

/**
 * Hängt Verschiebung und Zoom von React Flow vor die Projektion (CSS `.is-iso`).
 * Per Store-Abo statt Render, damit Schwenken ohne React-Arbeit läuft.
 */
export function IsoViewport() {
  const store = useStoreApi();
  useLayoutEffect(() => {
    const dom = store.getState().domNode;
    if (!dom) return;
    const write = (t: number[]) => {
      const [x = 0, y = 0, k = 1] = t;
      dom.style.setProperty(
        "--tiv-vp",
        `translate(${String(x)}px, ${String(y)}px) scale(${String(k)})`,
      );
    };
    dom.style.setProperty("--tiv-iso", ISO);
    write(store.getState().transform);
    const off = store.subscribe((s, prev) => {
      if (s.transform !== prev.transform) write(s.transform);
    });
    return () => {
      off();
      dom.style.removeProperty("--tiv-iso");
      dom.style.removeProperty("--tiv-vp");
    };
  }, [store]);
  return null;
}

/** Lage ist gesperrt: während der Simulation und in der isometrischen Ansicht (I-4). */
export function useEditLocked() {
  const sim = useSim((s) => s.sim);
  const iso = useUi((s) => s.view.iso);
  return simLocked(sim) || iso;
}
