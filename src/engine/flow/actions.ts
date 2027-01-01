import type { Node, Topology } from "../../schema";
import { terminalFor } from "../network/paths";
import { isHostEdge, softwareOn } from "../network/software";
import { zugangOf } from "../network/systems";
import { bindFlow, bindRun, healed, problemText } from "./bindFlow";
import { targetsOf } from "./tokens";
import {
  causeOf,
  nameOf,
  notAdmitted,
  unmet,
  type ActionCat,
  type Ctx,
} from "./conditions";
import { deviceOf, matches, hasCapability } from "../network/devices";

export interface ActionState {
  id: string;
  name: string;
  category: string;
  enabled: boolean;
  /** Name des ausgefallenen Elements, an dem der Ablauf stehen bleibt (#652). */
  outage?: string;
  /** Erste nicht erfüllte Bedingung (Regelwerk 6.1). */
  disabledReason?: string;
  /** „Terminal wählen“: mehrere passende Terminals ohne Zuordnung (Regelwerk 6.0). */
  chooseTerminal?: string[];
  /** Das eine Terminal, in dem die Karten stecken; der Player bindet T daran (Issue #70). */
  terminal?: string;
  /** Mögliche Ziele im Plan; die Aktion läuft auch ohne Ziel (#631). */
  targets?: string[];
}

// Arbeitsplätze (PC, Tablet) bieten die Aktionen dieser Software an (Regelwerk 6.2, 6.7).
const HOSTS = ["pvs", "kis", "avs"];

/**
 * Wie `stateOf`, aber ein simulierter Ausfall auf dem Weg sperrt nicht: die
 * Aktion läuft bis dorthin (#652). Fehlendes sperrt weiter.
 */
export function availableActions(
  node: Node,
  topology: Topology,
  catalog: ActionCat,
): ActionState[] {
  const real = stateOf(node, topology, catalog);
  if (
    node.fault ||
    ![...topology.nodes, ...topology.edges].some((x) => x.fault)
  )
    return real;
  const intakt = healed(topology);
  const byId = new Map(real.map((a) => [a.id, a]));
  return stateOf({ ...node, fault: false }, intakt, catalog).flatMap((a) => {
    const now = byId.get(a.id);
    if (now?.enabled || !a.enabled) return now ?? [];
    const flowId = catalog.actions.find((x) => x.id === a.id)?.flow;
    const flow = catalog.flows.find((f) => f.id === flowId);
    const terminal = a.terminal ?? a.chooseTerminal?.[0];
    const fault =
      flow && bindRun(flow, node, topology, catalog, terminal).fault;
    return fault
      ? { ...a, outage: nameOf(topology, catalog, fault) }
      : (now ?? []);
  });
}

/**
 * Aktionen des Geräts mit `enabled` und Begründung (FR-6, FR-7). Der Katalog
 * führt PC und Tablet in keinem `offeredBy`, sie erben die Aktionen ihres
 * Primärsystems (Auslegung 2026-11-10, T-402).
 */
function stateOf(
  node: Node,
  topology: Topology,
  catalog: ActionCat,
): ActionState[] {
  const category = deviceOf(node.type, catalog)?.category;
  // Aktionen starten am Rechner, die Software ist Knoten im Ablauf (T-724b).
  if (
    topology.edges.some(
      (e) =>
        e.ends.some((end) => end.node === node.id) &&
        isHostEdge(e, topology, catalog),
    ) &&
    category !== "computer"
  )
    return [];
  // Rechner ohne Fähigkeit `trigger` (Cloud-Server) lösen nichts aus: der PC startet (T-724c).
  if (category === "computer" && !hasCapability(node.type, catalog, "trigger"))
    return [];
  const types =
    category === "computer"
      ? [
          // Eigene Software bietet ihre Aktionen an, von der auf Servern erbt der Arbeitsplatz nur HOSTS.
          ...new Set(
            softwareOn(topology, node.id, catalog)
              .filter((s) => s.own || HOSTS.includes(s.node.type))
              .map((s) => s.node.type),
          ),
        ]
      : [node.type];
  // Je Zugang eine Auswertung: Terminals nach `zugangOf` gruppiert (6.0, 6.1).
  const own = hasCapability(node.type, catalog, "cardSlots");
  const choice = own ? undefined : terminalFor(topology, node.id, catalog);
  const ids =
    choice?.status === "one"
      ? [choice.terminal]
      : choice?.status === "choose"
        ? choice.candidates
        : [];
  const groups = new Map<string | undefined, Node[]>();
  if (own) groups.set(zugangOf(topology, node.id, catalog), []);
  const unpairedIds = new Set<string>();
  for (const t of topology.nodes.filter((n) => ids.includes(n.id))) {
    const z = zugangOf(topology, t.id, catalog);
    if (t.config?.paired === false) unpairedIds.add(t.id);
    else groups.set(z, [...(groups.get(z) ?? []), t]);
  }
  const unpaired = topology.nodes.filter((n) => unpairedIds.has(n.id));
  if (groups.size === 0)
    for (const n of topology.nodes)
      if (hasCapability(n.type, catalog, "zugang")) groups.set(n.id, []);
  if (groups.size === 0) groups.set(undefined, []);

  // „… nicht erreichbar“ nennt die bekannte Ursache (#671)
  const explain = (reason: string) =>
    (/erreichbar\./.test(reason) && causeOf(topology, catalog, node)) || reason;

  return catalog.actions
    .filter((a) => types.some((t) => matches(a.offeredBy, t, catalog)))
    .map((a): ActionState => {
      const targets = targetsOf(a, node, topology, catalog);
      const base = {
        id: a.id,
        name: a.name,
        category: a.category,
        ...(targets.length > 0 && { targets }),
      };
      const results = [...groups].map(([zugang, terminals]) => {
        const ctx: Ctx = {
          topology,
          catalog,
          trigger: node,
          zugang,
          terminals,
          fits: [],
          unpaired,
        };
        // Die Einrichtungsart zuerst: Diesen Grund behebt kein anderer Schritt.
        const reason = notAdmitted(ctx, a.id) ?? unmet(ctx, a.requires);
        return {
          reason,
          fits: ctx.egk ? [ctx.egk] : ctx.fits,
          present: ctx.present,
        };
      });
      const ok = results.find((r) => !r.reason);
      if (!ok)
        return {
          ...base,
          enabled: false,
          disabledReason: explain(results[0]?.reason ?? ""),
        };
      const choose = [...new Set(ok.fits.filter((f) => f.length > 1).flat())];
      const all = new Set(ok.fits.flat());
      const [terminal] = all.size === 1 ? all : [];
      // Nur dann binden: Für alle Aktionen wäre die Prüfung mehrfach langsamer.
      const flow = ok.present && catalog.flows.find((f) => f.id === a.flow);
      const gescheitert =
        flow &&
        bindFlow(flow, node, topology, catalog, terminal).find(
          (s) => s.problem && s.problem.kind !== "terminal-waehlen",
        );
      if (gescheitert)
        return {
          ...base,
          enabled: false,
          disabledReason: problemText(gescheitert, (id) =>
            nameOf(topology, catalog, id),
          ),
        };
      return {
        ...base,
        enabled: true,
        ...(choose.length > 0
          ? { chooseTerminal: choose }
          : terminal && { terminal }),
      };
    });
}
