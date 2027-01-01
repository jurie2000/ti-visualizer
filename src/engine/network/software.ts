import type { Node, Topology } from "../../schema";
import { cardState } from "./cards";
import { deviceOf, hasCapability, type DeviceCatalog } from "./devices";
import { roleOf } from "./systems";

/** Software läuft auf einem Cloud-Server (Kante „läuft auf“ zu einem `cloud`). */
export function isCloudHosted(
  topology: Topology,
  id: string,
  catalog: DeviceCatalog,
): boolean {
  const cloud = new Set(
    topology.nodes
      .filter((n) => roleOf(n, catalog) === "cloud")
      .map((n) => n.id),
  );
  return topology.edges.some(
    (e) =>
      isHostEdge(e, topology, catalog) &&
      e.ends.some((x) => x.node === id) &&
      e.ends.some((x) => cloud.has(x.node)),
  );
}

/** Kante „läuft auf“: beide Enden sind `host`-Anschlüsse. */
export function isHostEdge(
  e: Topology["edges"][number],
  topology: Topology,
  catalog: DeviceCatalog,
): boolean {
  return e.ends.every((end) => {
    const node = topology.nodes.find((n) => n.id === end.node);
    return (
      deviceOf(node?.type, catalog)?.ports.find((p) => p.id === end.port)
        ?.kind === "host"
    );
  });
}

/**
 * Software, die ein Rechner nutzt: die auf ihm selbst läuft („läuft
 * auf“) und, wenn er ein Arbeitsplatz ist (Fähigkeit `workplace`), die auf
 * Servern läuft, die er über Netzgeräte erreicht. Ausgefallene Geräte und
 * Kanten trennen die Verbindung (P-1, P-2). Eigene zuerst, `own` trennt sie
 * von der Software auf Servern.
 */
export function softwareOn(
  topology: Topology,
  machine: string,
  catalog: DeviceCatalog,
): { node: Node; own: boolean }[] {
  const byId = new Map(topology.nodes.map((n) => [n.id, n]));
  const type = (n: Node) => deviceOf(n.type, catalog);
  const neighbours = (id: string) =>
    topology.edges.flatMap((e) => {
      if (e.fault) return [];
      const [a, b] = e.ends;
      const other = a.node === id ? b.node : b.node === id ? a.node : undefined;
      const n = other === undefined ? undefined : byId.get(other);
      return n && !n.fault
        ? [{ n, host: isHostEdge(e, topology, catalog) }]
        : [];
    });
  const found: { node: Node; own: boolean }[] = [];
  const take = (id: string, own: boolean) => {
    for (const { n, host } of neighbours(id))
      if (host && !found.some((f) => f.node === n))
        found.push({ node: n, own });
  };
  const start = byId.get(machine);
  if (!start || type(start)?.category !== "computer") return found;
  take(machine, true);
  if (!type(start)?.capabilities.includes("workplace")) return found;
  const seen = new Set([machine]);
  const queue = [machine];
  for (const id of queue)
    for (const { n, host } of neighbours(id)) {
      if (host || seen.has(n.id)) continue;
      seen.add(n.id);
      const t = type(n);
      if (t?.category === "lan") queue.push(n.id);
      // Über das Internet nur Cloud-Server, nicht weiter in fremde Netze (#221).
      else if (t?.id === "internet") {
        for (const c of neighbours(n.id))
          if (c.n.type === "cloud") take(c.n.id, false);
      }
      // Server: Rechner ohne Arbeitsplatz
      else if (
        t?.category === "computer" &&
        !t.capabilities.includes("workplace")
      )
        take(n.id, false);
    }
  return found;
}

/** Auslöser und die Software darauf: so erkennt der Fachdienst „eigene“ Einträge. */
export const ownIds = (
  topology: Topology,
  trigger: Node,
  catalog: DeviceCatalog,
) => [
  trigger.id,
  ...softwareOn(topology, trigger.id, catalog).map((s) => s.node.id),
];

/** TI-Gateways mit gültigem HSM-B, das einer Software des Auslösers zugeordnet ist (K-10). */
export function hsmbGateways(
  topology: Topology,
  trigger: Node,
  catalog: DeviceCatalog,
): Node[] {
  const software = ownIds(topology, trigger, catalog);
  return topology.nodes.filter((n) => {
    const { plugged, card } = cardState(topology, n.id, "hsmb");
    return (
      plugged &&
      hasCapability(n.type, catalog, "hsmSlot") &&
      card?.kind === "hsmb" &&
      card.software !== undefined &&
      software.includes(card.software)
    );
  });
}

/** Software, die in der Cloud und zugleich auf einem eigenen Rechner „läuft“ (P-38, #671). */
export function mixedHosting(topology: Topology, catalog: DeviceCatalog) {
  const byId = new Map(topology.nodes.map((n) => [n.id, n]));
  const hosts = topology.edges
    .filter((e) => isHostEdge(e, topology, catalog))
    .flatMap((edge) => {
      const [a, b] = edge.ends.map((x) => byId.get(x.node));
      if (!a || !b) return [];
      return deviceOf(a.type, catalog)?.category === "computer"
        ? [{ software: b, machine: a, edge }]
        : [{ software: a, machine: b, edge }];
    });
  const inCloud = new Set(
    hosts.filter((h) => h.machine.type === "cloud").map((h) => h.software),
  );
  return hosts.filter(
    (h) => h.machine.type !== "cloud" && inCloud.has(h.software),
  );
}
