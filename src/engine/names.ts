import type { Catalog, Node, Topology } from "../schema";

type Nodes = Pick<Topology, "nodes">;
type Types = Pick<Catalog, "deviceTypes">;

/** „ 2“, sobald es mehrere gleichartige Geräte ohne eigenen Namen gibt, sonst leer. */
function numberOf({ nodes }: Nodes, node: Node) {
  const twins = nodes.filter((n) => n.type === node.type && !n.label);
  return !node.label && twins.length > 1
    ? ` ${String(twins.findIndex((n) => n.id === node.id) + 1)}`
    : "";
}

/** Name eines Geräts, überall gleich (#560). Interne IDs erscheinen nie. */
export function deviceName(topology: Nodes, catalog: Types, id: string) {
  const node = topology.nodes.find((n) => n.id === id);
  if (!node) return "Gerät";
  const type = catalog.deviceTypes.find((d) => d.id === node.type);
  return node.label ?? `${type?.name ?? "Gerät"}${numberOf(topology, node)}`;
}

/** Kurzname in einer Zeile für enge Stellen, etwa „eHealth-KT AP-1“. */
export function shortName(topology: Nodes, catalog: Types, id: string) {
  const node = topology.nodes.find((n) => n.id === id);
  if (!node) return "Gerät";
  const { title, sub } = tileText(topology, catalog, node);
  return `${title} ${sub}`.trim();
}

/** Zeilen der Kachel: Kurzname, darunter der Rest des Namens, etwa der Arbeitsplatz (#561). */
export function tileText(topology: Nodes, catalog: Types, node: Node) {
  const type = catalog.deviceTypes.find((d) => d.id === node.type);
  const abbr = type?.abbr ?? "Gerät";
  const label = node.label ?? "";
  const known = [type?.name ?? abbr, abbr].find((x) =>
    `${label} `.startsWith(`${x} `),
  );
  return {
    title: `${abbr}${numberOf(topology, node)}`,
    sub: label.slice(known?.length ?? 0).trim(),
  };
}
