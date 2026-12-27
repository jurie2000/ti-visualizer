import {
  configVariantOf,
  configVariants,
  type Catalog,
  type Node,
  type Topology,
} from "../schema";

type Config = NonNullable<Node["config"]>;

const NET = "192.168.10.";
// Regelwerk 8: das TI-Gateway hat kein SIS.
const WITHOUT_SIS = new Set(["gateway"]);

const lastOctet = (ip: string | undefined) =>
  ip?.startsWith(NET) ? Number(ip.slice(NET.length)) : NaN;

/** Router .1, Konnektor .2, sonst das erste freie ab .10 (Regelwerk 8). */
function freeIp(variant: string, topology: Topology) {
  const used = new Set(topology.nodes.map((n) => lastOctet(n.config?.ip)));
  const wanted = variant === "router" ? 1 : variant === "konnektor" ? 2 : 10;
  if (!used.has(wanted)) return `${NET}${String(wanted)}`;
  for (let i = 10; i < 255; i++) if (!used.has(i)) return `${NET}${String(i)}`;
  return undefined;
}

export const hasCapability = (
  type: string,
  catalog: Catalog,
  capability: string,
) =>
  catalog.deviceTypes
    .find((d) => d.id === type)
    ?.capabilities.includes(capability) ?? false;
/** Kartenterminal mit Arbeitsplatzwahl (nicht CardLink, nicht mobiles KT). */
export const isTerminal = (type: string, catalog: Catalog) =>
  hasCapability(type, catalog, "cardSlots") &&
  hasCapability(type, catalog, "netConfig:terminal");

/** Arbeitsplätze eines Geräts: eigener beim Rechner, zugeordnete beim Kartenterminal (#519). */
export const workplacesOf = (node: Pick<Node, "config">) =>
  [node.config?.workplace ?? []].flat().filter((w) => w !== "");

export const apNumber = (id: string | undefined) => {
  const m = /^AP-(\d+)$/.exec(id ?? "");
  return m ? Number(m[1]) : 0;
};

/** Nächste Arbeitsplatz-ID: höchste vergebene Nummer + 1, gelöschte Nummern kehren nicht zurück (Regelwerk 8). */
export function nextWorkplace(topology: Topology) {
  const max = Math.max(
    0,
    ...topology.nodes.flatMap(workplacesOf).map(apNumber),
  );
  return `AP-${String(max + 1)}`;
}

/** Kleinster Arbeitsplatz eines Rechners, dem noch kein Terminal zugeordnet ist. */
function freeWorkplace(topology: Topology, catalog: Catalog) {
  const taken = new Set(
    topology.nodes
      .filter((n) => isTerminal(n.type, catalog))
      .flatMap(workplacesOf),
  );
  return topology.nodes
    .filter((n) => hasCapability(n.type, catalog, "workplace"))
    .flatMap(workplacesOf)
    .filter((w) => !taken.has(w))
    .sort((a, b) => apNumber(a) - apNumber(b))[0];
}

/** Standardwerte für ein neues Gerät (FR-17). Ohne `netConfig:`-Fähigkeit: `undefined`. */
export function defaultConfig(
  type: string,
  topology: Topology,
  catalog: Catalog,
): Config | undefined {
  const device = catalog.deviceTypes.find((d) => d.id === type);
  const variant = device && configVariantOf(device.capabilities);
  if (!variant) return undefined;

  const fields = Object.keys(configVariants[variant].shape);
  const config: Record<string, string | number | boolean> = {};
  for (const d of catalog.configDefaults)
    if (fields.includes(d.field) && d.default !== null)
      config[d.field] = d.default;
  if (WITHOUT_SIS.has(type)) delete config["sis"];

  const ip = freeIp(variant, topology);
  if (ip) config["ip"] = ip;
  if (fields.includes("lastTimeSync"))
    config["lastTimeSync"] = topology.simDate;

  // Gateway und DNS der Clients (nicht von Zugang und Router selbst): Reihe
  // der Zugang, Parallel der Router; DNS immer der Zugang. Mehrere Zugänge:
  // der erste, der Nutzer ändert es im Formular.
  const zugaenge = topology.nodes.filter((n) =>
    catalog.deviceTypes
      .find((d) => d.id === n.type)
      ?.capabilities.includes("zugang"),
  );
  const zugang = zugaenge[0];
  if (variant !== "konnektor" && variant !== "router") {
    const router = topology.nodes.find((n) => n.type === "router");
    const gateway = zugang?.config?.mode === "parallel" ? router : zugang;
    if (gateway?.config?.ip) config["gateway"] = gateway.config.ip;
    if (zugang?.config?.ip) config["dns"] = zugang.config.ip;
  }
  if (hasCapability(type, catalog, "workplace"))
    config["workplace"] = nextWorkplace(topology);
  else if (isTerminal(type, catalog)) {
    const free = freeWorkplace(topology, catalog);
    if (free) config["workplace"] = free;
  }
  if (variant === "terminal" && zugaenge.length === 1 && zugang)
    config["pairedWith"] = zugang.id;

  return config;
}

/** Name von PC, Tablet und Kartenterminal trägt den Arbeitsplatz, ab vier nur den ersten und die Zahl der weiteren; sonst `undefined` (Standardname). */
export function workplaceLabel(
  type: string,
  catalog: Catalog,
  config: Node["config"],
) {
  const all = workplacesOf({ config });
  const places =
    all.length > 3
      ? `${all[0] ?? ""} und ${String(all.length - 1)} weitere`
      : all.join(", ");
  const name = catalog.deviceTypes.find((d) => d.id === type)?.name;
  return places &&
    name &&
    (isTerminal(type, catalog) || hasCapability(type, catalog, "workplace"))
    ? `${name} ${places}`
    : undefined;
}
