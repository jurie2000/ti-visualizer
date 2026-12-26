import type { Catalog, Expr, Node, Topology } from "../schema";
import { CARD_NAMES, cardState, type CardKind } from "./cards";
import { gatewayGrund, routeGrund, tunnelGrund } from "./checksBetrieb";
import {
  hsmbGateways,
  isHostEdge,
  offers,
  ownIds,
  resolvePath,
  softwareOn,
  terminalFor,
  zugangOf,
  type PathResult,
} from "./paths";
import { bindFlow, problemText } from "./simulation";

type Cat = Pick<Catalog, "deviceTypes" | "actions">;
type ActionCat = Cat & Pick<Catalog, "institutions" | "flows">;

export interface ActionState {
  id: string;
  name: string;
  category: string;
  section: "online" | "lokal";
  enabled: boolean;
  /** Erste nicht erfüllte Bedingung (Regelwerk 6.1). */
  disabledReason?: string;
  /** „Terminal wählen“: mehrere passende Terminals ohne Zuordnung (Regelwerk 6.0). */
  chooseTerminal?: string[];
  /** Das eine Terminal, in dem die Karten stecken; der Player bindet T daran (Issue #70). */
  terminal?: string;
}

interface Ctx {
  topology: Topology;
  catalog: ActionCat;
  trigger: Node;
  /** Zugang der Auswertung, `undefined` ohne Zugang im Netz. */
  zugang: string | undefined;
  /** Terminals dieses Zugangs, die für den Auslöser zählen (Regelwerk 6.0). */
  terminals: Node[];
  /** Je Karte die passenden Terminals; mehr als eins heißt: Nutzer wählen. */
  fits: string[][];
  /** Geräte mit der eGK, wenn auch ein Kartenleser zählt: nur sie bestimmen T, nicht die SMC-B. */
  egk?: string[];
  /** Modus Erweitert: Prüfregeln, die den Pfad unterbrechen, gelten mit. */
  advanced: boolean;
  /** Nicht gepairte Terminals des Zugangs: ihre Karten sind unsichtbar (P-30). */
  unpaired: Node[];
  /** „Gerät vorhanden“ hat gegriffen: seine Verbindung zeigt erst der Ablauf (#500). */
  present?: boolean;
}

// Arbeitsplätze (PC, Tablet) bieten die Aktionen dieser Software an (Regelwerk 6.2, 6.7).
const HOSTS = ["pvs", "kis", "avs"];

const caps = (c: Cat, n: Node) =>
  c.deviceTypes.find((d) => d.id === n.type)?.capabilities ?? [];
const typeName = (c: Cat, id: string) =>
  c.deviceTypes.find((d) => d.id === id)?.name ?? id;

function nameOf(topology: Topology, catalog: Cat, id: string): string {
  const n = topology.nodes.find((x) => x.id === id);
  if (n) return n.label ?? typeName(catalog, n.type);
  return topology.edges.find((e) => e.id === id)?.label ?? "Verbindung";
}

/** `undefined`, wenn ein Weg zu einem der Ziele besteht, sonst die Begründung. */
function reach(
  ctx: Ctx,
  from: string,
  targets: string[],
  fallback: string,
): string | undefined {
  const results: PathResult[] = targets.map((t) =>
    resolvePath(ctx.topology, from, t, ctx.catalog, "ti"),
  );
  if (results.some((r) => r.ok)) return undefined;
  for (const r of results)
    if (!r.ok && r.reason === "ausgefallen")
      return `${nameOf(ctx.topology, ctx.catalog, r.at)} ist ausgefallen.`;
  return fallback;
}

const ofType = (ctx: Ctx, type: string) =>
  ctx.topology.nodes.filter((n) => n.type === type).map((n) => n.id);

function needZugang(ctx: Ctx): string | undefined {
  if (!ctx.zugang)
    return ctx.topology.nodes.some((n) =>
      caps(ctx.catalog, n).includes("zugang"),
    )
      ? "Konnektor oder TI-Gateway ist nicht erreichbar."
      : "Im Netz fehlt ein Konnektor oder TI-Gateway.";
  return (
    reach(
      ctx,
      ctx.trigger.id,
      [ctx.zugang],
      "Konnektor oder TI-Gateway ist nicht erreichbar.",
    ) ??
    (ctx.advanced
      ? gatewayGrund(ctx.trigger, ctx.topology, ctx.catalog)
      : undefined)
  );
}

const canHold = (ctx: Ctx) =>
  ctx.terminals.length > 0 ||
  caps(ctx.catalog, ctx.trigger).some(
    (c) => c === "cardSlots" || c === "nfcCard",
  );

/** Standardkartenleser, die per USB direkt am Auslöser hängen (K-13). */
const readersOf = (ctx: Ctx) =>
  ctx.topology.nodes.filter(
    (n) =>
      caps(ctx.catalog, n).includes("egkReader") &&
      ctx.topology.edges.some(
        (e) =>
          e.ends.some((x) => x.node === n.id) &&
          e.ends.some((x) => x.node === ctx.trigger.id),
      ),
  );

/** Ohne Zugang ist kein Kartenterminal nutzbar (#274): dann nennt die Begründung den Zugang. */
const keinHalter = (ctx: Ctx) => (canHold(ctx) ? undefined : needZugang(ctx));

// Karte X (6.1): steckt im Auslöser selbst (NFC, mobiles KT) oder in einem
// Terminal des Zugangs. Karten dürfen auf verschiedene Terminals verteilt sein.
function needCard(
  ctx: Ctx,
  e: Extract<Expr, { card: string }>,
): string | undefined {
  const kind = e.card as CardKind;
  const readers = e.reader ? readersOf(ctx) : [];
  const nodes = !e.at
    ? [ctx.trigger, ...ctx.terminals, ...readers]
    : ctx.trigger.type === e.at
      ? [ctx.trigger]
      : ctx.topology.nodes.filter((n) => n.type === e.at);
  const holders = nodes.map((node) => ({
    node,
    state: cardState(ctx.topology, node.id, kind),
  }));
  const plugged = holders.filter((h) => h.state.plugged);
  if (plugged.length === 0) {
    const msg = holders.find((h) => h.state.message)?.state.message;
    if (msg) return msg;
    if (e.at) return `Keine ${CARD_NAMES[kind]} am CardLink.`;
    const hidden = ctx.unpaired.find(
      (k) => cardState(ctx.topology, k.id, kind).plugged,
    );
    if (hidden)
      return `${nameOf(ctx.topology, ctx.catalog, hidden.id)} hat kein Pairing, die ${CARD_NAMES[kind]} ist deshalb unsichtbar (P-30).`;
    if (readers.length > 0) return `Keine ${CARD_NAMES[kind]} gesteckt.`;
    return (
      keinHalter(ctx) ??
      (canHold(ctx)
        ? `Keine ${CARD_NAMES[kind]} gesteckt.`
        : "Kein Kartenterminal erreichbar.")
    );
  }
  const fits = plugged.filter(
    (h) =>
      !(e.unlocked && ["locked", "blocked"].includes(h.state.state)) &&
      !(e.pin && h.state.empMessage), // K-7
  );
  const [first] = fits;
  if (!first) return plugged[0]?.state.message ?? plugged[0]?.state.empMessage;
  // Am CardLink steckt nichts im Terminal T, das bestimmt allein die SMC-B
  if (!e.at && !fits.some((h) => h.node === ctx.trigger)) {
    const ids = fits.map((h) => h.node.id);
    ctx.fits.push(ids);
    if (e.reader) ctx.egk = ids;
  }
  return undefined;
}

/** Erste nicht erfüllte Bedingung, `undefined` wenn alles erfüllt ist. */
function unmet(ctx: Ctx, e: Expr): string | undefined {
  if ("all" in e) {
    for (const x of e.all) {
      const r = unmet(ctx, x);
      if (r) return r;
    }
    return undefined;
  }
  if ("any" in e) {
    // Mehrdeutige Terminals zählen nur aus dem ersten erfüllten Zweig.
    const outer = ctx.fits;
    const branches = e.any.map((x) => {
      ctx.fits = [];
      return { reason: unmet(ctx, x), fits: ctx.fits };
    });
    ctx.fits = outer;
    const ok = branches.find((b) => !b.reason);
    if (ok) outer.push(...ok.fits);
    return ok
      ? undefined
      : [...new Set(branches.map((b) => b.reason))].join(" Oder: ");
  }
  if ("card" in e) return needCard(ctx, e);
  if ("present" in e) {
    // Vereinfachung, Regelwerk 6.1 „Gerät vorhanden“
    const ids = ofType(ctx, e.present);
    if (ctx.topology.nodes.some((n) => ids.includes(n.id) && !n.fault)) {
      ctx.present = true;
      return undefined;
    }
    return `${typeName(ctx.catalog, e.present)} ${ids.length > 0 ? "ist ausgefallen" : "fehlt in der Topologie"}.`;
  }
  if ("service" in e) {
    const name = typeName(ctx.catalog, e.service);
    const targets = ofType(ctx, e.service);
    return targets.length === 0
      ? `${name} fehlt in der Topologie.`
      : reach(ctx, ctx.trigger.id, targets, `${name} ist nicht erreichbar.`);
  }
  if ("need" in e) {
    switch (e.need) {
      case "zugang":
        return needZugang(ctx);
      case "ti": {
        const r = needZugang(ctx);
        if (r || !ctx.zugang) return r;
        const zugang = ctx.topology.nodes.find((n) => n.id === ctx.zugang);
        const vpn = ofType(ctx, "vpn");
        // Das TI-Gateway erreicht die TI direkt, ohne VPN-Zugangsdienst (Regelwerk 6.0, #241).
        const weg =
          zugang?.type === "gateway"
            ? undefined
            : vpn.length === 0
              ? "Kein VPN-Zugangsdienst im Netz."
              : reach(
                  ctx,
                  ctx.zugang,
                  vpn,
                  "Der Konnektor hat keinen Weg zum VPN-Zugangsdienst.",
                );
        return (
          weg ??
          (ctx.advanced && zugang
            ? (tunnelGrund(zugang, ctx.topology, ctx.catalog) ??
              routeGrund(ctx.trigger, ctx.topology, ctx.catalog))
            : undefined)
        );
      }
      case "zetaToken":
        // Regelwerk 6.1
        return ctx.topology.tokens?.zeta === ctx.topology.simDate
          ? undefined
          : "Kein gültiger ZETA-Token für diesen Simulationstag.";
      case "poppToken": {
        // Regelwerk 6.1: irgendeine eGK am Auslöser, Terminal oder Kartenleser genügt
        const issued = ctx.topology.tokens?.popp ?? [];
        return [ctx.trigger, ...ctx.terminals, ...readersOf(ctx)].some((n) =>
          n.cards?.some(
            (c) =>
              c.kind === "egk" && c.id !== undefined && issued.includes(c.id),
          ),
        )
          ? undefined
          : (keinHalter(ctx) ?? "Kein PoPP-Token für diese eGK ausgestellt.");
      }
      case "hsmb": {
        // Regelwerk 6.1: HSM-B im TI-Gateway, der Software zugeordnet, Gateway erreichbar (K-10, #254)
        const holders = ctx.topology.nodes.filter((n) =>
          caps(ctx.catalog, n).includes("hsmSlot"),
        );
        const states = holders.map((n) =>
          cardState(ctx.topology, n.id, "hsmb"),
        );
        if (!states.some((x) => x.plugged))
          return (
            states.find((x) => x.message)?.message ??
            "Kein HSM-B im TI-Gateway gesteckt."
          );
        const gateways = hsmbGateways(ctx.topology, ctx.trigger, ctx.catalog);
        return gateways.length === 0
          ? "Das HSM-B ist keiner Software dieses Geräts zugeordnet."
          : reach(
              ctx,
              ctx.trigger.id,
              gateways.map((n) => n.id),
              "Das TI-Gateway mit HSM-B ist nicht erreichbar.",
            );
      }
      case "kimNachricht": {
        // Regelwerk 6.1: auf dem KIM-Fachdienst liegt eine Nachricht eines anderen Absenders (#256)
        return fremdeKim(ctx.topology, ctx.trigger, ctx.catalog)
          ? undefined
          : "Keine KIM-Nachricht für dieses System auf dem KIM-Fachdienst.";
      }
      case "pruefungsnachweis":
        return unmet(ctx, {
          all: [
            { need: "ti" },
            { card: "egk" },
            { card: "smcb", unlocked: true },
            { service: "vsdm" },
          ],
        });
      case "befugnis":
        return unmet(ctx, {
          any: [{ need: "pruefungsnachweis" }, { service: "popp" }],
        });
    }
  }
  return "Diese Bedingung ist nicht prüfbar.";
}

/** Erste KIM-Nachricht eines Absenders, den es im Plan gibt und der nicht der Auslöser ist (verwaiste IDs zählen nicht). */
const fremdeKim = (topology: Topology, trigger: Node, catalog: Cat) => {
  const own = ownIds(topology, trigger, catalog);
  return topology.tokens?.kim?.find(
    (s) => !own.includes(s) && topology.nodes.some((n) => n.id === s),
  );
};

/** Meldung, wenn alle SMC-B und HSM-B des Auslösers eine nicht zugelassene Einrichtungsart tragen (K-14). */
function notAdmitted(ctx: Ctx, action: string): string | undefined {
  const { types, limits } = ctx.catalog.institutions;
  const limit = limits.find((l) => l.actions.includes(action));
  if (!limit) return undefined;
  const cards = [
    ...[ctx.trigger, ...ctx.terminals].map((n) =>
      cardState(ctx.topology, n.id, "smcb"),
    ),
    ...hsmbGateways(ctx.topology, ctx.trigger, ctx.catalog).map((n) =>
      cardState(ctx.topology, n.id, "hsmb"),
    ),
  ].flatMap(({ plugged, card }) =>
    plugged && (card?.kind === "smcb" || card?.kind === "hsmb") ? [card] : [],
  );
  const [first] = cards;
  if (
    !first ||
    cards.some((c) => !c.institution || limit.allowed.includes(c.institution))
  )
    return undefined;
  const art = types.find((t) => t.id === first.institution)?.name;
  const at = limit.refs?.map((r) => r.at).join(", ");
  return `${CARD_NAMES[first.kind]} „${art ?? ""}“ ist für ${limit.subject} nicht zugelassen (${at ?? ""}).`;
}

/**
 * Aktionen des Geräts mit `enabled` und Begründung (FR-6, FR-7). Der Katalog
 * führt PC und Tablet in keinem `offeredBy`, sie erben die Aktionen ihres
 * Primärsystems (Auslegung 2026-11-10, T-402).
 */
export function availableActions(
  node: Node,
  topology: Topology,
  catalog: ActionCat,
  mode: "simple" | "advanced" = "simple",
): ActionState[] {
  const advanced = mode === "advanced";
  const category = catalog.deviceTypes.find(
    (d) => d.id === node.type,
  )?.category;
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
  if (category === "computer" && !caps(catalog, node).includes("trigger"))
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
  const own = caps(catalog, node).includes("cardSlots");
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
    if (advanced && t.config?.paired === false) unpairedIds.add(t.id);
    else groups.set(z, [...(groups.get(z) ?? []), t]);
  }
  const unpaired = topology.nodes.filter((n) => unpairedIds.has(n.id));
  if (groups.size === 0)
    for (const n of topology.nodes)
      if (caps(catalog, n).includes("zugang")) groups.set(n.id, []);
  if (groups.size === 0) groups.set(undefined, []);

  return catalog.actions
    .filter((a) => types.some((t) => offers(a.offeredBy, catalog, t)))
    .map((a): ActionState => {
      const base = {
        id: a.id,
        name: a.name,
        category: a.category,
        section: a.section,
      };
      const results = [...groups].map(([zugang, terminals]) => {
        const ctx: Ctx = {
          topology,
          catalog,
          trigger: node,
          zugang,
          terminals,
          fits: [],
          advanced,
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
          disabledReason: results[0]?.reason ?? "",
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

/**
 * Topologie nach einem Ablauf, der einen Token ausstellt (Regelwerk 6.2): ZETA am
 * `simDate`, PoPP für die eGK des Auslösers oder Terminals (ohne `id` bekommt sie eine).
 * KIM legt die Nachricht der ersten Software des Auslösers ab bzw. holt die erste fremde (#256).
 */
export function issueToken(
  issues: NonNullable<Catalog["actions"][number]["issues"]>,
  trigger: Node,
  topology: Topology,
  catalog: Cat,
  terminal?: string,
): Topology {
  if (issues === "kimAblegen" || issues === "kimAbholen") {
    const kim = topology.tokens?.kim ?? [];
    return {
      ...topology,
      tokens: {
        ...topology.tokens,
        kim:
          issues === "kimAblegen"
            ? [
                ...new Set([
                  ...kim,
                  ownIds(topology, trigger, catalog)[1] ?? trigger.id,
                ]),
              ]
            : kim.filter((s) => s !== fremdeKim(topology, trigger, catalog)),
      },
    };
  }
  if (issues === "zeta")
    return {
      ...topology,
      tokens: { ...topology.tokens, zeta: topology.simDate },
    };
  const choice = terminalFor(topology, trigger.id, catalog);
  const holders = [
    trigger.id,
    terminal ?? (choice.status === "one" ? choice.terminal : undefined),
  ];
  const holder = topology.nodes.find(
    (n) => holders.includes(n.id) && cardState(topology, n.id, "egk").plugged,
  );
  const egk = holder?.cards?.find((c) => c.kind === "egk");
  if (!holder || !egk) return topology;
  let id = egk.id;
  if (id === undefined) {
    const used = new Set(
      topology.nodes.flatMap((n) => n.cards ?? []).map((c) => c.id),
    );
    let n = 1;
    while (used.has(`egk-${String(n)}`)) n++;
    id = `egk-${String(n)}`;
  }
  return {
    ...topology,
    nodes: topology.nodes.map((x) =>
      x === holder
        ? { ...x, cards: x.cards?.map((c) => (c === egk ? { ...c, id } : c)) }
        : x,
    ),
    tokens: {
      ...topology.tokens,
      popp: [...new Set([...(topology.tokens?.popp ?? []), id])],
    },
  };
}
