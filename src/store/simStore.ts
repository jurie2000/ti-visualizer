import { useEffect } from "react";
import { create } from "zustand";
import type { BoundStep } from "../engine/flow/bindFlow";
import { IDLE, simStep, type Sim, type SimEvent } from "../engine/flow/player";
import { useCatalog } from "./catalogStore";
import { useTopology } from "./topologyStore";
import { useUi } from "./uiStore";

/** Laufende oder pausierte Simulation: die Topologie ist gesperrt (Regelwerk 7). */
export const simLocked = (sim: Sim) =>
  sim.status === "running" || sim.status === "paused";

/** Schritt, an dem die Simulation wegen eines Ausfalls stehen bleibt (#652). */
export const haltAt = (steps: BoundStep[]) => {
  const i = steps.findIndex((s) => s.problem?.kind === "ausgefallen");
  return i < 0 ? undefined : i;
};

/** Flüchtiger Zustand der Simulation (nicht gespeichert, nicht im Verlauf). */
export const useSim = create<{
  sim: Sim;
  steps: BoundStep[];
  name: string;
  /** Gerät, das die Aktion ausgelöst hat; dorthin kehrt der Fokus zurück. */
  nodeId: string;
  /** Laufzeit des Pakets im aktuellen Schritt des Plans in ms, 0 ohne Paket. */
  travel: number;
  setTravel: (travel: number) => void;
  begin: (name: string, nodeId: string, steps: BoundStep[]) => void;
  send: (ev: SimEvent) => void;
  close: () => void;
}>((set, get) => ({
  sim: IDLE,
  steps: [],
  name: "",
  nodeId: "",
  travel: 0,
  setTravel: (travel) => {
    set({ travel });
  },
  begin: (name, nodeId, steps) => {
    set({
      name,
      nodeId,
      steps,
      sim: simStep({ ...IDLE, tempo: get().sim.tempo }, "start", steps.length),
    });
  },
  send: (ev) => {
    set((s) => ({
      sim: simStep(s.sim, ev, s.steps.length, haltAt(s.steps)),
    }));
  },
  close: () => {
    set({ sim: { ...IDLE, tempo: get().sim.tempo }, steps: [] });
  },
}));

/** Merkt Aktionen, die der Player ohne Problem bis zum Ende abspielte (Tutorial und Begleitkarte). */
export function useMarkPlayed() {
  useEffect(
    () =>
      useSim.subscribe((s, prev) => {
        if (s.sim.status !== "done" || prev.sim.status === "done") return;
        if (s.steps.some((b) => b.problem)) return;
        const id = useCatalog
          .getState()
          .catalog.actions.find((a) => a.name === s.name)?.id;
        if (!id) return;
        useUi.getState().markPlayed(id);
        // Begleitkarten unterscheiden, über welchen Zugang die Aktion lief (#648).
        const nodes = useTopology.getState().topology.nodes;
        for (const step of s.steps)
          for (const n of step.nodes) {
            const type = nodes.find((x) => x.id === n)?.type;
            if (type) useUi.getState().markPlayed(`${id}@${type}`);
          }
      }),
    [],
  );
}
