import type { Catalog, Node, Topology } from "../../schema";
import { HIDDEN_FIELDS, workplacesOf } from "./config";
import { hasCapability, type DeviceCatalog } from "./devices";

// Prüfregeln des Regelwerks 9, Teil Betrieb. Die Prädikate
// stehen hier einmal und gelten für `runChecks` wie für `availableActions`
// (Regeln, die den Pfad unterbrechen). `checks.ts` importiert diese Datei,
// nicht umgekehrt; `Rule` ist daher strukturell zu `checks.ts` kompatibel. Ungesetzte Felder gelten als Standardwert, nicht als
// Verstoß (Regelwerk 8).

type Rule = (x: {
  t: Topology;
  c: Catalog;
  zugaenge: Node[];
  terminals: Node[];
}) => {
  subject: string;
  nodes: string[];
  severity?: Catalog["checks"][number]["severity"];
}[];

const DAY = 86_400_000;
const NTP_MAX_TIMEDIFFERENCE = 3600;
const NTP_WARN_PERIOD = 30;
const NTP_GRACE_PERIOD = 50;
const CERT_WARN_DAYS = 180;

// Ohne Betriebsart steht der Zugang außerhalb des lokalen Netzes (#643).
const ausserHaus = (z: Node) =>
  HIDDEN_FIELDS[z.type]?.includes("mode") ?? false;
const parallel = (z: Node) => !ausserHaus(z) && z.config?.mode === "parallel";
export const sorted = (xs: Iterable<string>) =>
  [...xs].sort((a, b) => a.localeCompare(b));
const standard = (c: Catalog, field: string) =>
  String(c.configDefaults.find((d) => d.field === field)?.default ?? "");

/**
 * Geräte im selben Segment wie `start`: über Switches und Access Points, mit
 * `viaFw` auch über Firewalls, nie über Router. Grenzgeräte (Zugang, Router)
 * zählen als Mitglied, die Suche endet dort.
 */
function segment(
  start: string,
  t: Topology,
  c: DeviceCatalog,
  viaFw = false,
): Node[] {
  const byId = new Map(t.nodes.map((n) => [n.id, n]));
  const seen = new Set([start]);
  for (const id of seen) {
    const n = byId.get(id);
    if (
      !n ||
      (id !== start &&
        !(
          hasCapability(n.type, c, "netConfig:infra") &&
          (viaFw || n.type !== "fw")
        ))
    )
      continue;
    for (const e of t.edges) {
      const [a, b] = e.ends;
      const other = a.node === id ? b.node : b.node === id ? a.node : undefined;
      if (other !== undefined && byId.has(other)) seen.add(other);
    }
  }
  seen.delete(start);
  return [...seen].map((id) => byId.get(id) as Node);
}

const zugaengeIm = (n: Node, t: Topology, c: DeviceCatalog) =>
  segment(n.id, t, c).filter((x) => hasCapability(x.type, c, "zugang"));

const tageSeitSync = (z: Node, t: Topology) =>
  z.config?.lastTimeSync === undefined
    ? 0
    : Math.floor(
        (Date.parse(t.simDate) - Date.parse(z.config.lastTimeSync)) / DAY,
      );

/** Router, die der Zugang erreicht (auch hinter einer Firewall), mit gesperrtem IPsec. Das TI-Gateway baut keinen IPsec-Tunnel auf (#241). */
const ipsecGesperrt = (z: Node, t: Topology, c: DeviceCatalog) =>
  z.type === "gateway"
    ? []
    : segment(z.id, t, c, true).filter(
        (r) => r.type === "router" && r.config?.ipsecAllowed === false,
      );

/** Grund, warum der Zugang keinen VPN-Tunnel aufbaut (P-16, P-17, P-17a ab 50 Tagen, P-21). */
export function tunnelGrund(
  z: Node,
  t: Topology,
  c: DeviceCatalog,
): string | undefined {
  if (z.config?.updateOk === false)
    return "Ein kritisches Update fehlt. Der Zugang baut keinen VPN-Tunnel auf (P-16).";
  if (Math.abs(z.config?.timeOffset ?? 0) > NTP_MAX_TIMEDIFFERENCE)
    return "Die Uhr des Zugangs weicht um mehr als eine Stunde ab (P-17).";
  if (tageSeitSync(z, t) >= NTP_GRACE_PERIOD)
    return "Die Uhr des Zugangs wurde seit 50 Tagen nicht abgeglichen (P-17a).";
  if (ipsecGesperrt(z, t, c).length > 0)
    return "Die Router-Firewall blockiert IPsec (P-21).";
  return undefined;
}

export const BETRIEB: Record<string, Rule> = {
  "P-16": ({ zugaenge }) =>
    zugaenge
      .filter((z) => z.config?.updateOk === false)
      .map((z) => ({ subject: z.id, nodes: [z.id] })),

  "P-17": ({ zugaenge }) =>
    zugaenge
      .filter(
        (z) => Math.abs(z.config?.timeOffset ?? 0) > NTP_MAX_TIMEDIFFERENCE,
      )
      .map((z) => ({ subject: z.id, nodes: [z.id] })),

  // Eine Regel, zwei Schweren: Warnung ab 30, Fehler ab 50 Tagen.
  "P-17a": ({ t, zugaenge }) =>
    zugaenge
      .filter((z) => tageSeitSync(z, t) >= NTP_WARN_PERIOD)
      .map((z) => ({
        subject: z.id,
        nodes: [z.id],
        ...(tageSeitSync(z, t) >= NTP_GRACE_PERIOD && {
          severity: "Fehler" as const,
        }),
      })),

  // Steht der Zugang außer Haus, schützt nichts das lokale Netz hinter dem Router.
  "P-19": ({ t, zugaenge }) => {
    const has = (type: string) => t.nodes.some((n) => n.type === type);
    return has("fw")
      ? []
      : zugaenge
          .filter((z) => parallel(z) || (ausserHaus(z) && has("router")))
          .map((z) => ({ subject: z.id, nodes: [z.id] }));
  },

  "P-20": ({ t, zugaenge }) =>
    t.nodes.some((n) => n.type === "router")
      ? []
      : zugaenge
          .filter(parallel)
          .map((z) => ({ subject: z.id, nodes: [z.id] })),

  "P-21": ({ t, c, zugaenge }) => {
    const byRouter = new Map<string, Set<string>>();
    for (const z of zugaenge)
      for (const r of ipsecGesperrt(z, t, c))
        byRouter.set(r.id, (byRouter.get(r.id) ?? new Set()).add(z.id));
    return [...byRouter].map(([router, zs]) => ({
      subject: router,
      nodes: sorted([router, ...zs]),
    }));
  },

  // Terminals und Clients: gleiches VLAN wie mindestens ein Zugang im Segment.
  "P-24": ({ t, c }) => {
    const vlan = (n: Node) => n.config?.vlan ?? standard(c, "vlan");
    return t.nodes
      .filter(
        (n) =>
          hasCapability(n.type, c, "netConfig:client") ||
          hasCapability(n.type, c, "netConfig:terminal"),
      )
      .flatMap((n) => {
        const z = zugaengeIm(n, t, c);
        return z.length > 0 && !z.some((x) => vlan(x) === vlan(n))
          ? [{ subject: n.id, nodes: sorted([n.id, ...z.map((x) => x.id)]) }]
          : [];
      });
  },

  // Nur wenn es überhaupt ein Kartenterminal gibt, sonst fehlt nur das Gerät.
  "P-29": ({ t, c, terminals }) => {
    const plaetze = new Set(terminals.flatMap(workplacesOf));
    return terminals.length === 0
      ? []
      : t.nodes
          .filter(
            (n) =>
              hasCapability(n.type, c, "workplace") &&
              !workplacesOf(n).some((w) => plaetze.has(w)),
          )
          .map((n) => ({ subject: n.id, nodes: [n.id] }));
  },

  "P-30": ({ terminals }) =>
    terminals
      .filter((k) => k.config?.paired === false)
      .map((k) => ({ subject: k.id, nodes: [k.id] })),

  // Gegenstück zu P-29; nur wenn es überhaupt einen Arbeitsplatz-Rechner gibt.
  "P-34": ({ t, c, terminals }) => {
    const rechner = t.nodes.filter((n) =>
      hasCapability(n.type, c, "workplace"),
    );
    const plaetze = new Set(rechner.flatMap(workplacesOf));
    return rechner.length === 0
      ? []
      : terminals
          .filter((k) => !workplacesOf(k).some((w) => plaetze.has(w)))
          .map((k) => ({ subject: k.id, nodes: [k.id] }));
  },

  // Vorstufe zu P-18: abgelaufene Zertifikate meldet nur P-18. Das TI-Gateway hat keine gSMC-K.
  "P-36": ({ t, c, zugaenge }) =>
    zugaenge
      .filter((z) => {
        const tage =
          (Date.parse(z.config?.certExpires ?? standard(c, "certExpires")) -
            Date.parse(t.simDate)) /
          DAY;
        return z.type !== "gateway" && tage >= 0 && tage < CERT_WARN_DAYS;
      })
      .map((z) => ({ subject: z.id, nodes: [z.id] })),

  "P-37": ({ zugaenge }) =>
    zugaenge
      .filter((z) => z.config?.tlsClients === false)
      .map((z) => ({ subject: z.id, nodes: [z.id] })),
};
