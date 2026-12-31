import { useMemo } from "react";
import type { Topology } from "../schema";
import type { Mode } from "../persistence";
import { useSettings } from "./settingsStore";
import { useTopology } from "./topologyStore";

/** Räume und Stockwerke gibt es nur in Erweitert (B-16), die gespeicherte Topologie behält sie. */
const shownIn = (mode: Mode, topology: Topology): Topology =>
  mode === "advanced" || !topology.zones.some((z) => z.kind)
    ? topology
    : { ...topology, zones: topology.zones.filter((z) => !z.kind) };

/** Topologie, wie die Fläche sie im aktuellen Modus zeigt. */
export const shownTopology = () =>
  shownIn(useSettings.getState().mode, useTopology.getState().topology);

export function useShownTopology() {
  const topology = useTopology((s) => s.topology);
  const mode = useSettings((s) => s.mode);
  return useMemo(() => shownIn(mode, topology), [mode, topology]);
}
