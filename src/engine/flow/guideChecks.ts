import type { Catalog, Topology } from "../../schema";
import { availableActions } from "./actions";
import { runChecks } from "../network/checks";

export type GuideTask = Catalog["guides"][number]["tasks"][number];

export interface GuideCtx {
  topology: Topology;
  catalog: Catalog;
  /** Aktionen, die im Player bis zum Ende ohne Problem durchliefen. */
  played: readonly string[];
}

/** Ist die Aufgabe einer Begleitkarte gerade erfüllt (#363)? Den bleibenden Haken setzt die Karte. */
export function taskDone({ done }: GuideTask, ctx: GuideCtx): boolean {
  const { topology, catalog, played } = ctx;
  if ("played" in done)
    return played.includes(
      done.via ? `${done.played}@${done.via}` : done.played,
    );
  const typeOf = (id: string | undefined) =>
    topology.nodes.find((n) => n.id === id)?.type;
  if ("removed" in done) return typeOf(done.removed) === undefined;
  if ("linked" in done)
    return topology.edges.some((e) => {
      const [a, b] = e.ends.map((end) => typeOf(end.node));
      const [x, y] = done.linked;
      return (a === x && b === y) || (a === y && b === x);
    });
  if ("paired" in done)
    return done.paired.every(
      (id) =>
        typeOf(topology.nodes.find((n) => n.id === id)?.config?.pairedWith) ===
        done.with,
    );
  if ("locked" in done) {
    const node = topology.nodes.find((n) => n.id === done.node);
    return (
      !!node &&
      availableActions(node, topology, catalog).some(
        // Ein Ausfall sperrt nicht, der Ablauf scheitert dann unterwegs (#652)
        (a) => a.id === done.locked && (!a.enabled || a.outage !== undefined),
      )
    );
  }
  if ("reported" in done)
    return runChecks(topology, catalog).some((f) => f.id === done.reported);
  return !runChecks(topology, catalog).some((f) => f.id === done.fixed);
}
