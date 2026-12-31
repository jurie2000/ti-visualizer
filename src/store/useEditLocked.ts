import { simLocked, useSim } from "./simStore";
import { useUi } from "./uiStore";

/** Lage ist gesperrt: während der Simulation und in der 3D-Ansicht (R-1). */
export function useEditLocked() {
  const sim = useSim((s) => s.sim);
  const space = useUi((s) => s.view.space);
  return simLocked(sim) || space;
}
