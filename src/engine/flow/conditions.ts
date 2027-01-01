import type { Catalog, Expr, Node, Topology } from "../../schema";
import { CARD_NAMES, cardState, type CardKind } from "../network/cards";
import { tunnelGrund } from "../network/checksBetrieb";
import { capsOf, deviceOf, hasCapability } from "../network/devices";
import { deviceName, shortName } from "../network/names";
import { resolvePath, type PathResult } from "../network/paths";
import { hsmbGateways, mixedHosting, ownIds } from "../network/software";
import { unassignedTerminals } from "../network/systems";
import { workplacesOf } from "../network/config";
import { mailFor, rezeptFor } from "./tokens";

type Cat = Pick<Catalog, "deviceTypes" | "actions">;
export type ActionCat = Cat & Pick<Catalog, "institutions" | "flows">;

export interface Ctx {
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
  /** Nicht gepairte Terminals des Zugangs: ihre Karten sind unsichtbar (P-30). */
  unpaired: Node[];
  /** „Gerät vorhanden“ hat gegriffen: seine Verbindung zeigt erst der Ablauf (#500). */
  present?: boolean;
}

const typeName = (c: Cat, id: string) => deviceOf(id, c)?.name ?? id;

export function nameOf(topology: Topology, catalog: Cat, id: string): string {
  if (topology.nodes.some((x) => x.id === id))
    return deviceName(topology, catalog, id);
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
      hasCapability(n.type, ctx.catalog, "zugang"),
    )
      ? "Konnektor oder TI-Gateway ist nicht erreichbar."
      : "Im Netz fehlt ein Konnektor oder TI-Gateway.";
  return reach(
    ctx,
    ctx.trigger.id,
    [ctx.zugang],
    "Konnektor oder TI-Gateway ist nicht erreichbar.",
  );
}

/** Bekannte Ursache hinter „nicht erreichbar“, beim Namen genannt (#671). */
export function causeOf(
  topology: Topology,
  catalog: Cat,
  trigger: Node,
): string | undefined {
  const name = (id: string) => shortName(topology, catalog, id);
  const used = ownIds(topology, trigger, catalog);
  const mixed = mixedHosting(topology, catalog).find((h) =>
    used.includes(h.software.id),
  );
  if (mixed)
    return `${name(mixed.software.id)} läuft in der Cloud und zugleich auf ${name(mixed.machine.id)}. Entferne „läuft auf“ zu ${name(mixed.machine.id)}.`;
  const places = workplacesOf(trigger);
  const lost = unassignedTerminals(topology, catalog).find((k) =>
    workplacesOf(k).some((w) => places.includes(w)),
  );
  return (
    lost &&
    `${name(lost.id)} ist mit keinem Konnektor oder TI-Gateway gekoppelt. Wähle eines unter „Pairing mit“.`
  );
}

const canHold = (ctx: Ctx) =>
  ctx.terminals.length > 0 ||
  capsOf(ctx.trigger.type, ctx.catalog).some(
    (c) => c === "cardSlots" || c === "nfcCard",
  );

/** Standardkartenleser, die per USB direkt am Auslöser hängen (K-13). */
const readersOf = (ctx: Ctx) =>
  ctx.topology.nodes.filter(
    (n) =>
      hasCapability(n.type, ctx.catalog, "egkReader") &&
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
export function unmet(ctx: Ctx, e: Expr): string | undefined {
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
          weg ?? (zugang && tunnelGrund(zugang, ctx.topology, ctx.catalog))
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
          hasCapability(n.type, ctx.catalog, "hsmSlot"),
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
        // Regelwerk 6.1: auf dem KIM-Fachdienst liegt eine Nachricht für dieses System (#256, #639)
        return mailFor(ctx.topology, ctx.trigger, ctx.catalog)
          ? undefined
          : "Keine KIM-Nachricht für dieses System auf dem KIM-Fachdienst.";
      }
      case "zuweisung":
        return rezeptFor(ctx.topology, ctx.trigger, ctx.catalog)
          ? undefined
          : "Kein zugewiesenes E-Rezept. Hole zuerst die KIM-Nachricht mit der Zuweisung ab.";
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

/** Meldung, wenn alle SMC-B und HSM-B des Auslösers eine nicht zugelassene Einrichtungsart tragen (K-14). */
export function notAdmitted(ctx: Ctx, action: string): string | undefined {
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
