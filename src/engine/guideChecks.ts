import type { Catalog, Topology } from "../schema";
import { availableActions } from "./actions";
import { runChecks } from "./checks";

export type GuideTask = Catalog["guides"][number]["tasks"][number];

export interface GuideCtx {
  topology: Topology;
  catalog: Catalog;
  mode: "simple" | "advanced";
  /** Aktionen, die im Player bis zum Ende ohne Problem durchliefen. */
  played: readonly string[];
}

/** Ist die Aufgabe einer Begleitkarte gerade erfüllt (#363)? Den bleibenden Haken setzt die Karte. */
export function taskDone({ done }: GuideTask, ctx: GuideCtx): boolean {
  const { topology, catalog, mode, played } = ctx;
  if ("played" in done) return played.includes(done.played);
  if ("locked" in done) {
    const node = topology.nodes.find((n) => n.id === done.node);
    return (
      !!node &&
      availableActions(node, topology, catalog, mode).some(
        (a) => a.id === done.locked && !a.enabled,
      )
    );
  }
  if ("reported" in done)
    return runChecks(topology, mode, catalog).some(
      (f) => f.id === done.reported,
    );
  // Immer mit allen Regeln: im Modus Einfach wäre eine Erweitert-Regel sonst nur stumm, nicht behoben.
  return !runChecks(topology, "advanced", catalog).some(
    (f) => f.id === done.fixed,
  );
}
