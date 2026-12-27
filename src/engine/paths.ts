import type { Catalog, Node, Selector, Topology } from "../schema";
import { cardState } from "./cards";
import { workplacesOf } from "./config";

// Pfadregel nach Regelwerk 6.0:
// Auslöser → LAN → Zugang → Router/Internet → VPN → Zentrales Netz → Dienst.
// TI-Gateway: Auslöser → LAN → Router → Gateway → (Zentrales Netz) → Dienst, ohne VPN (#241).
// TI 2.0: Auslöser → LAN → Router/Internet → ZETA Guard → VSDM 2.0, ohne VPN. Karten nur über den Zugang (#274).
// Die Suche läuft als Breitensuche über (Knoten, Phase). Die Phase erzwingt die
// Rollenfolge, deshalb kann kein Weg den Zugang oder das VPN auslassen.

/**
 * Wege nur über das Internet (Regelwerk 6.0): Auslöser und erlaubte Ziele.
 * Zusätzlich ist der PoPP-Service für jeden Auslöser über das Internet
 * erreichbar, CardLink erreicht seinen Zugang so.
 */
export const INTERNET_PAIRS: Record<string, string[]> = {
  erpapp: ["erp", "idp", "idpsek"],
  epaapp: ["epa", "idpsek"],
  timc: ["tim"],
};

/**
 * `ti`: Weg bis zum Dienst. `local`: nur bis zur eGK im Kartenterminal (NFDM/eMP).
 * `lan`: Cloud-Software zurück zum Arbeitsplatz, ohne Zugang (#229).
 */
export type PathKind = "ti" | "local" | "lan";

export type PathResult =
  | { ok: true; nodes: string[]; edges: string[]; zugang?: string }
  | { ok: false; reason: "kein-weg" }
  | {
      ok: false;
      reason: "ausgefallen";
      at: string;
      /** Der sonst gültige Weg, gestört oder nicht (für die Simulation). */
      nodes: string[];
      edges: string[];
    };

type Catalogue = Pick<Catalog, "deviceTypes">;

const LAN = 0; // vor dem Zugang
const POST = 1; // hinter dem Zugang: Router und Internet
const VPN = 2; // am VPN-Zugangsdienst
const ZENTRAL = 3; // im Zentralen Netz
const INET = 4; // reiner Internet-Weg ohne Zugang
const ZETA = 5; // am ZETA Guard (TI 2.0)

type Role =
  | "local"
  | "cloud"
  | "net"
  | "zugang"
  | "internet"
  | "vpn"
  | "zentral"
  | "zeta"
  | "end";

const HOME_ROLES: Role[] = ["local", "cloud", "net", "zugang"];
const SEPARATORS: Role[] = ["internet", "vpn", "zentral", "zeta"];

function roleOf(node: Node, catalog: Catalogue): Role {
  const t = catalog.deviceTypes.find((d) => d.id === node.type);
  if (!t) return "end";
  if (t.capabilities.includes("zugang")) return "zugang";
  if (
    t.id === "internet" ||
    t.id === "vpn" ||
    t.id === "zentral" ||
    t.id === "zeta"
  )
    return t.id;
  if (t.id === "cloud") return "cloud";
  if (t.category === "lan") return "net";
  return t.category === "primary" || t.category === "computer"
    ? "local"
    : "end";
}

/**
 * Das System eines oder mehrerer Geräte (Regelwerk 4.4, #229): alles, was über
 * Kanten zusammenhängt, nur über eigene Geräte (`HOME_ROLES`). Internet, VPN-Zugangsdienst,
 * Zentrales Netz und ZETA Guard trennen Systeme. Ausfälle zählen nicht.
 */
export function systemOf(
  topology: Topology,
  ids: string[],
  catalog: Catalogue,
): Set<string> {
  const byId = new Map(topology.nodes.map((n) => [n.id, n]));
  const adj = new Map<string, string[]>();
  for (const e of topology.edges) {
    const [a, b] = e.ends;
    for (const [x, y] of [
      [a.node, b.node],
      [b.node, a.node],
    ] as const) {
      const list = adj.get(x);
      if (list) list.push(y);
      else adj.set(x, [y]);
    }
  }
  const system = new Set(ids.filter((id) => byId.has(id)));
  for (const id of system) {
    const role = roleOf(byId.get(id) as Node, catalog);
    // Nicht `!HOME_ROLES`: ein Kartenterminal (Rolle end) als Startknoten läuft in sein System hinein.
    if (SEPARATORS.includes(role)) continue;
    for (const o of adj.get(id) ?? []) {
      const n = byId.get(o);
      if (n && HOME_ROLES.includes(roleOf(n, catalog))) system.add(o);
    }
  }
  return system;
}

/** Zugang, zu dem ein Kartenterminal gehört: `pairedWith`, sonst der direkt verbundene, sonst der einzige im System, danach auf der Canvas (Vereinfachung, nicht im Regelwerk 6.0). */
export function zugangOf(
  topology: Topology,
  terminalId: string,
  catalog: Catalogue,
): string | undefined {
  const byId = new Map(topology.nodes.map((n) => [n.id, n]));
  const isZugang = (id: string | undefined) => {
    const n = id ? byId.get(id) : undefined;
    return n !== undefined && roleOf(n, catalog) === "zugang";
  };
  const system = systemOf(topology, [terminalId], catalog);
  const inSystem = topology.nodes.filter(
    (n) => system.has(n.id) && roleOf(n, catalog) === "zugang",
  );
  const paired = byId.get(terminalId)?.config?.pairedWith;
  // Ein Pairing mit einem Zugang außerhalb des Systems gilt nicht, wenn das System einen eigenen hat (#229).
  if (paired !== undefined && !(inSystem.length > 0 && !system.has(paired)))
    return isZugang(paired) ? paired : undefined;
  for (const e of topology.edges) {
    const [a, b] = e.ends;
    if (a.node === terminalId && isZugang(b.node)) return b.node;
    if (b.node === terminalId && isZugang(a.node)) return a.node;
  }
  // Normalfall: nur ein Zugang im System des Terminals, sonst auf der ganzen Canvas (#229).
  const only =
    inSystem.length > 0
      ? inSystem
      : topology.nodes.filter((n) => roleOf(n, catalog) === "zugang");
  return only.length === 1 ? only[0]?.id : undefined;
}

function search(
  topology: Topology,
  trigger: string,
  target: string,
  catalog: Catalogue,
  kind: PathKind,
  ignoreFaults: boolean,
  origin: string,
): { nodes: string[]; edges: string[] } | undefined {
  const byId = new Map(topology.nodes.map((n) => [n.id, n]));
  const start = byId.get(trigger);
  const goal = byId.get(target);
  if (!start || !goal || trigger === target) return undefined;
  if (start.fault && !ignoreFaults) return undefined;
  // Primärsystem und Rechner gehen über den Router ins Internet: ZETA und PoPP ohne VPN (#274),
  // Cloud-Software mit Gateway im Rechenzentrum, auch für den Weg zum Terminal (#221).
  const lokal = kind !== "lan" && roleOf(start, catalog) === "local";
  // Eigene Praxis: Geräte, die der Auslöser ohne Internet erreicht. Hinter dem Gateway
  // führt das Internet nur dorthin zurück, nie in fremde Router (Regelwerk 6.0, #221).
  // Bei Cloud-Software gehört auch die Praxis des auslösenden Arbeitsplatzes dazu (`origin`, #226).
  const home = systemOf(topology, [trigger, origin], catalog);
  // Hat das System des Auslösers einen eigenen Zugang, läuft er nicht über das Gateway eines Rechenzentrums (#229).
  const lokalOhneZugang =
    lokal &&
    ![...home].some((id) => roleOf(byId.get(id) as Node, catalog) === "zugang");
  const capsOf = (n: Node) =>
    catalog.deviceTypes.find((d) => d.id === n.type)?.capabilities ?? [];
  // Ein Kartenterminal oder CardLink (Ziel bei `local`, Auslöser bei `ti`)
  // nutzt nur seinen Zugang.
  const hasSlots = (n: Node) =>
    capsOf(n).some((c) => c === "cardSlots" || c === "netConfig:terminal");
  const internetOnly =
    kind === "ti" &&
    (goal.type === "popp" ||
      (INTERNET_PAIRS[start.type]?.includes(goal.type) ?? false) ||
      (hasSlots(start) && roleOf(goal, catalog) === "zugang"));
  const viaCloud = internetOnly && hasSlots(start);
  const isNetTerminal = (n: Node) =>
    capsOf(n).includes("cardSlots") && capsOf(n).includes("netConfig:terminal");
  const terminal =
    kind === "local" ? goal : hasSlots(start) ? start : undefined;
  const fixedZugang = terminal
    ? zugangOf(topology, terminal.id, catalog)
    : undefined;
  if (terminal && fixedZugang === undefined) return undefined;
  // Ein Zugang als Auslöser steht schon hinter dem LAN.
  const startPhase =
    kind === "ti" && roleOf(start, catalog) === "zugang" ? POST : LAN;

  // Das TI-Gateway erreicht die TI ohne VPN-Zugangsdienst (#241).
  const direktTi = (phase: number, from: Node) =>
    phase === POST && from.type === "gateway";

  /** Phase nach dem Schritt auf `n`, oder -1, wenn die Rollenfolge es verbietet. */
  const next = (
    phase: number,
    n: Node,
    direct: boolean,
    from: Node,
  ): number => {
    const isGoal = n.id === target;
    switch (roleOf(n, catalog)) {
      case "local":
        // Ein Kartenterminal nimmt nur seinen Zugang als Gegenstelle an (#274).
        if (phase === LAN) return isNetTerminal(start) ? -1 : LAN;
        // Cloud-Software zeigt ihre Daten am Arbeitsplatz über das Internet an (#229).
        return kind === "lan" && phase === INET && isGoal && home.has(n.id)
          ? LAN
          : -1;
      case "cloud":
        // Cloud-Server im Rechenzentrum: ab hier LAN-Seite des TI-Gateways (#221).
        // Das Kartenterminal und der Rückweg zu ihm nutzen den Cloud-Server statt Gateway-WAN.
        if (phase === POST) return kind === "local" ? POST : -1;
        // LAN-Weg aus der Cloud: ohne Gateway über das Internet zum Router der eigenen Praxis (ZETA, PoPP).
        if (kind === "lan") return phase === LAN ? INET : -1;
        return phase === LAN ||
          (phase === INET && (lokalOhneZugang || viaCloud))
          ? LAN
          : -1;
      case "net":
        // Ein Kartenterminal kommt über das Internet nie in fremde Router, nur über Cloud-Server (#229).
        if (phase === INET && kind === "ti" && isNetTerminal(start)) return -1;
        if (
          ((phase === POST && lokal) || (phase === INET && kind === "lan")) &&
          !home.has(n.id)
        )
          return -1;
        return phase === LAN || phase === POST || phase === INET ? phase : -1;
      case "zugang":
        if (fixedZugang !== undefined && n.id !== fixedZugang) return -1;
        if (phase === LAN) return POST;
        // Cloud-Software erreicht ein Gateway, das nicht am Cloud-Server hängt, über das Internet (#229).
        if (phase === INET && cloudInternet && !cloudGateways.has(n.id))
          return POST;
        // Ein TI-Gateway im Rechenzentrum erreicht jedes System über Router und Internet, Smartphone wie Krankenhaus-PS (#254, #256). Nur über die WAN-Kante, nicht über das LAN-Netz einer Praxis.
        if (
          phase === INET &&
          n.type === "gateway" &&
          roleOf(from, catalog) === "internet"
        )
          return POST;
        return phase === INET && isGoal && internetOnly ? INET : -1;
      case "internet":
        // Der LAN-Weg endet am Router: über das Internet käme man in fremde Netze (#221).
        if (kind === "lan") return phase === INET ? INET : -1;
        if (phase === POST || phase === INET) return phase;
        return phase === LAN && (internetOnly || lokal) ? INET : -1;
      case "vpn":
        return phase === POST ? VPN : -1;
      case "zentral":
        return phase === VPN || direktTi(phase, from) ? ZENTRAL : -1;
      case "zeta":
        return phase === POST || (phase === INET && lokal) ? ZETA : -1;
      case "end":
        if (!isGoal) return -1;
        if (kind === "lan") return -1;
        if (kind === "local") return phase === POST ? phase : -1;
        if (direktTi(phase, from)) return ZENTRAL;
        if (phase === VPN || phase === ZENTRAL || phase === ZETA) return phase;
        // Internet-Wege laufen über das Internet. Eine direkte Kante vom Auslöser
        // ist die Vereinfachung aus Regelwerk 4.2 (z. B. E-Rezept-App ↔ E-Rezept-FD).
        if (!internetOnly) return -1;
        return phase === LAN && !direct ? -1 : phase;
    }
  };

  // Ein Gateway am Cloud-Server hat sein Internet über ihn, nicht über den eigenen WAN-Anschluss. Gilt für jede Wegart (#226).
  const cloudIds = new Set(
    topology.nodes
      .filter((n) => roleOf(n, catalog) === "cloud")
      .map((n) => n.id),
  );
  const cloudGateways = new Set(
    topology.edges.flatMap((e) => {
      const [x, y] = e.ends;
      const hit = (g: string, c: string) =>
        cloudIds.has(c) && roleOf(byId.get(g) as Node, catalog) === "zugang"
          ? [g]
          : [];
      return [...hit(x.node, y.node), ...hit(y.node, x.node)];
    }),
  );
  const isWan = (g: string, o: string) =>
    cloudGateways.has(g) && roleOf(byId.get(o) as Node, catalog) === "internet";

  const cloudInternet =
    kind !== "lan" &&
    lokalOhneZugang &&
    (isCloudHosted(topology, trigger, catalog) ||
      softwareOn(topology, trigger, catalog).some((s) =>
        isCloudHosted(topology, s.node.id, catalog),
      ));

  // Läuft Software auf mehreren Rechnern, zählt nur der auslösende (#518).
  const hostEdges = topology.edges.filter((e) =>
    isHostEdge(e, topology, catalog),
  );
  const ownSoftware = new Set(
    hostEdges.flatMap((e) => {
      const [a, b] = e.ends;
      return a.node === origin ? [b.node] : b.node === origin ? [a.node] : [];
    }),
  );
  const otherHosts = new Set(
    hostEdges.filter(
      ({ ends: [a, b] }) =>
        a.node !== origin &&
        b.node !== origin &&
        (ownSoftware.has(a.node) || ownSoftware.has(b.node)),
    ),
  );

  const key = (id: string, phase: number) => `${id}\0${String(phase)}`;
  const prev = new Map<string, { from: string; edge: string } | null>([
    [key(trigger, startPhase), null],
  ]);
  const queue: [string, number][] = [[trigger, startPhase]];
  for (let i = 0; i < queue.length; i++) {
    const [id, phase] = queue[i] as [string, number];
    if (id === target) {
      const nodes: string[] = [];
      const edges: string[] = [];
      let k: string | undefined = key(id, phase);
      while (k) {
        nodes.unshift(k.split("\0")[0] as string);
        const p: { from: string; edge: string } | null | undefined =
          prev.get(k);
        if (!p) break;
        edges.unshift(p.edge);
        k = p.from;
      }
      return { nodes, edges };
    }
    for (const e of topology.edges) {
      if (otherHosts.has(e) || (e.fault && !ignoreFaults)) continue;
      const [a, b] = e.ends;
      const other = a.node === id ? b.node : b.node === id ? a.node : undefined;
      const n = other === undefined ? undefined : byId.get(other);
      if (!n || (n.fault && !ignoreFaults)) continue;
      if (isWan(id, n.id) || isWan(n.id, id)) continue;
      const p = next(phase, n, id === trigger, byId.get(id) as Node);
      if (p < 0 || prev.has(key(n.id, p))) continue;
      prev.set(key(n.id, p), { from: key(id, phase), edge: e.id });
      queue.push([n.id, p]);
    }
  }
  return undefined;
}

/**
 * Kürzester TI-Pfad vom Auslöser zum Ziel nach Regelwerk 6.0. Ausgeblendete
 * Geräte zählen mit. Ausgefallene Geräte und Kanten unterbrechen den Pfad,
 * `reason: "ausgefallen"` nennt das erste ausgefallene Element des sonst
 * gültigen Weges.
 */
export function resolvePath(
  topology: Topology,
  trigger: string,
  target: string,
  catalog: Catalogue,
  kind: PathKind = "ti",
  origin: string = trigger,
): PathResult {
  const ok = search(topology, trigger, target, catalog, kind, false, origin);
  if (ok) {
    const zugang = ok.nodes.find((id) => {
      const n = topology.nodes.find((x) => x.id === id);
      return n !== undefined && roleOf(n, catalog) === "zugang";
    });
    return { ok: true, ...ok, ...(zugang ? { zugang } : {}) };
  }
  const ignoring = search(
    topology,
    trigger,
    target,
    catalog,
    kind,
    true,
    origin,
  );
  if (!ignoring) return { ok: false, reason: "kein-weg" };
  const faulty = new Set(
    [...topology.nodes, ...topology.edges]
      .filter((x) => x.fault)
      .map((x) => x.id),
  );
  // in Wegreihenfolge: Knoten, Kante, Knoten, ...
  const inOrder = ignoring.nodes.flatMap((n, i) => [n, ignoring.edges[i]]);
  const at = inOrder.find((id) => id !== undefined && faulty.has(id));
  return {
    ok: false,
    reason: "ausgefallen",
    at: at as string,
    ...ignoring,
  };
}

export type TerminalChoice =
  | { status: "none" }
  | { status: "one"; terminal: string }
  | { status: "choose"; candidates: string[] };

/**
 * Terminal des Auslösers (Regelwerk 6.0): das mit dem Arbeitsplatz unter seinen `workplace`. Ohne
 * Zuordnung entscheiden die Nutzer unter allen erreichbaren Terminals.
 * Karten bleiben unberücksichtigt: den Filter auf passende Karten (K-3, K-4)
 * setzt `availableActions` (T-402) darauf. `zugang` im Pfad ist bei mehreren
 * Zugängen der zuerst gefundene, T-402 muss für Karten den Zugang des Terminals
 * (`zugangOf`) verlangen.
 */
export function terminalFor(
  topology: Topology,
  trigger: string,
  catalog: Catalogue,
): TerminalChoice {
  const slots = new Set(
    catalog.deviceTypes
      .filter((t) => t.capabilities.includes("cardSlots"))
      .map((t) => t.id),
  );
  const terminals = topology.nodes.filter((n) => slots.has(n.type));
  // Software hat keinen eigenen Arbeitsplatz: es zählen die ihrer Rechner („läuft auf“).
  const hostIds = new Set(
    topology.edges
      .filter((e) => isHostEdge(e, topology, catalog))
      .flatMap((e) => {
        const [a, b] = e.ends;
        return a.node === trigger
          ? [b.node]
          : b.node === trigger
            ? [a.node]
            : [];
      }),
  );
  const wps = topology.nodes
    .filter((n) => n.id === trigger || hostIds.has(n.id))
    .flatMap(workplacesOf);
  // Ist dem Arbeitsplatz ein Terminal zugeordnet, zählt nur dieses (auch wenn es nicht erreichbar ist).
  const assigned = terminals.filter((n) =>
    workplacesOf(n).some((w) => wps.includes(w)),
  );
  const pick = (assigned.length > 0 ? assigned : terminals).filter(
    (n) => resolvePath(topology, trigger, n.id, catalog, "local").ok,
  );
  const [first] = pick;
  if (!first) return { status: "none" };
  return pick.length === 1
    ? { status: "one", terminal: first.id }
    : { status: "choose", candidates: pick.map((n) => n.id) };
}

/** Software läuft auf einem Cloud-Server (Kante „läuft auf“ zu einem `cloud`). */
export function isCloudHosted(
  topology: Topology,
  id: string,
  catalog: Catalogue,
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
  catalog: Catalogue,
): boolean {
  return e.ends.every((end) => {
    const node = topology.nodes.find((n) => n.id === end.node);
    return (
      catalog.deviceTypes
        .find((d) => d.id === node?.type)
        ?.ports.find((p) => p.id === end.port)?.kind === "host"
    );
  });
}

/**
 * Software, die ein Rechner nutzt (T-724b): die auf ihm selbst läuft („läuft
 * auf“) und, wenn er ein Arbeitsplatz ist (Fähigkeit `workplace`), die auf
 * Servern läuft, die er über Netzgeräte erreicht. Ausgefallene Geräte und
 * Kanten trennen die Verbindung (P-1, P-2). Eigene zuerst, `own` trennt sie
 * von der Software auf Servern.
 */
export function softwareOn(
  topology: Topology,
  machine: string,
  catalog: Catalogue,
): { node: Node; own: boolean }[] {
  const byId = new Map(topology.nodes.map((n) => [n.id, n]));
  const type = (n: Node) => catalog.deviceTypes.find((d) => d.id === n.type);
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
  catalog: Catalogue,
) => [
  trigger.id,
  ...softwareOn(topology, trigger.id, catalog).map((s) => s.node.id),
];

/** TI-Gateways mit gültigem HSM-B, das einer Software des Auslösers zugeordnet ist (K-10). */
export function hsmbGateways(
  topology: Topology,
  trigger: Node,
  catalog: Catalogue,
): Node[] {
  const software = ownIds(topology, trigger, catalog);
  return topology.nodes.filter((n) => {
    const { plugged, card } = cardState(topology, n.id, "hsmb");
    return (
      plugged &&
      offers({ capability: "hsmSlot" }, catalog, n.type) &&
      card?.kind === "hsmb" &&
      card.software !== undefined &&
      software.includes(card.software)
    );
  });
}

export const offers = (s: Selector, c: Catalogue, type: string) =>
  "types" in s
    ? s.types.includes(type)
    : (c.deviceTypes.find((d) => d.id === type)?.capabilities ?? []).includes(
        s.capability,
      );
