import type { AnyCard, Catalog, Node, Topology } from "../../schema";
import { deviceOf } from "./devices";

export type CardKind = AnyCard["kind"];
export type CardResult =
  { ok: true; topology: Topology } | { ok: false; message: string };

/** `plugged` ist false bei `none`, `expired` und `revoked`: abgelaufen (K-3) und gesperrt (K-12) zählen als nicht gesteckt. */
export interface CardState {
  state: "none" | "expired" | "revoked" | "blocked" | "locked" | "ready";
  plugged: boolean;
  card?: AnyCard;
  message?: string;
  /** Nur eGK (K-7): Meldung, wenn die PIN für den Medikationsplan nicht zur Verfügung steht. */
  empMessage?: string;
}

export const MESSAGES = {
  // K-8
  noSlot:
    "Smartcards werden in ein Kartenterminal gesteckt, die eGK liest auch ein NFC-Gerät oder ein Standardkartenleser. In Konnektor, Primärsystem oder Fachdienst gehören sie nie.",
  // K-6
  nfcOnlyEgk: (gerät: string, ohnePin: boolean) =>
    `${gerät} liest per NFC nur die eGK${ohnePin ? ", ohne PIN" : ""}. HBA und SMC-B gehören in ein stationäres Kartenterminal.`,
  // K-13
  readerOnlyEgk: (gerät: string) =>
    `${gerät} liest nur die eGK. HBA und SMC-B gehören in ein eHealth-Kartenterminal.`,
  // K-10
  hsmOnly: "Das HSM-B steckt nur im TI-Gateway.",
  gatewayOnlyHsm: "Im TI-Gateway steckt nur das HSM-B.",
  // K-2
  full: "Alle Kartenarten stecken bereits in diesem Kartenterminal.",
  // K-9
  elsewhere:
    "Diese Karte steckt bereits in einem anderen Kartenterminal. Entferne sie dort zuerst.",
  // K-7
  emp: "Für den Medikationsplan ist die PIN der eGK nötig.",
} as const;

export const CARD_NAMES: Record<CardKind, string> = {
  egk: "eGK",
  hba: "HBA",
  smcb: "SMC-B",
  hsmb: "HSM-B",
};

const germanDate = (iso: string) => iso.split("-").reverse().join(".");

/** Stecken (K-1, K-2, K-6, K-8, K-9). Liefert eine neue Topologie, die alte bleibt unverändert. */
export function plugCard(
  topology: Topology,
  nodeId: string,
  card: AnyCard,
  catalog: Catalog,
): CardResult {
  const node = topology.nodes.find((n) => n.id === nodeId);
  if (!node) return { ok: false, message: "Gerät nicht gefunden." };
  const type = deviceOf(node.type, catalog);
  const caps = type?.capabilities ?? [];
  const slots = caps.includes("cardSlots");
  // K-10: HSM-B nur im TI-Gateway, dort nur das HSM-B
  const hsm = caps.includes("hsmSlot");
  if (card.kind === "hsmb" && !hsm)
    return { ok: false, message: MESSAGES.hsmOnly };
  if (hsm && card.kind !== "hsmb")
    return { ok: false, message: MESSAGES.gatewayOnlyHsm };
  const reader = caps.includes("egkReader");
  if (!slots && !hsm && !reader && !caps.includes("nfcCard"))
    return { ok: false, message: MESSAGES.noSlot };
  if (!slots && !hsm && card.kind !== "egk")
    return {
      ok: false,
      message: reader
        ? MESSAGES.readerOnlyEgk(type?.name ?? node.type)
        : MESSAGES.nfcOnlyEgk(
            type?.name ?? node.type,
            node.type === "cardlink",
          ),
    };
  // K-6: der Medikationsplan braucht ein Kartenterminal, daher nie Einwilligung per NFC oder Kartenleser (K-7, Vereinfachung).
  if (!slots && card.kind === "egk") card = { ...card, pinActive: false };
  const cards = node.cards ?? [];
  if (cards.some((c) => c.kind === card.kind))
    return { ok: false, message: MESSAGES.full };
  if (
    card.id !== undefined &&
    topology.nodes.some((n) => n.cards?.some((c) => c.id === card.id))
  )
    return { ok: false, message: MESSAGES.elsewhere };
  return {
    ok: true,
    topology: {
      ...topology,
      nodes: topology.nodes.map((n) =>
        n.id === nodeId ? { ...n, cards: [...cards, card] } : n,
      ),
    },
  };
}

/** Ziehen (K-2): entfernt die Karte der Art. Ohne Karte bleibt der Inhalt gleich. */
export function unplugCard(
  topology: Topology,
  nodeId: string,
  kind: CardKind,
): Topology {
  return {
    ...topology,
    nodes: topology.nodes.map((n) =>
      n.id === nodeId && n.cards
        ? { ...n, cards: n.cards.filter((c) => c.kind !== kind) }
        : n,
    ),
  };
}

/** Zustand der Karte einer Art im Gerät, gemessen am `simDate` (K-3, K-4, K-7, K-11, K-12). */
export function cardState(
  topology: Topology,
  nodeId: string,
  kind: CardKind,
): CardState {
  const card = topology.nodes
    .find((n) => n.id === nodeId)
    ?.cards?.find((c) => c.kind === kind);
  if (!card) return { state: "none", plugged: false };
  if (card.expires < topology.simDate)
    return {
      state: "expired",
      plugged: false,
      card,
      message: `${CARD_NAMES[kind]} ist seit ${germanDate(card.expires)} abgelaufen.`,
    };
  if (card.revoked)
    return {
      state: "revoked",
      plugged: false,
      card,
      message: `${CARD_NAMES[kind]} ist gesperrt, OCSP meldet das Zertifikat als ungültig.`,
    };
  if (card.kind === "egk")
    return {
      state: "ready",
      plugged: true,
      card,
      ...(card.pinActive === false && { empMessage: MESSAGES.emp }),
    };
  if (card.kind !== "hsmb" && card.pinBlocked)
    return {
      state: "blocked",
      plugged: true,
      card,
      message: `${CARD_NAMES[kind]}: Die PIN ist nach drei Fehlversuchen gesperrt. In Wirklichkeit entsperrt sie die PUK. Stecke hier die Karte neu, ohne „PIN gesperrt“ zu wählen.`,
    };
  if (card.kind !== "hsmb" && !card.unlocked)
    return {
      state: "locked",
      plugged: true,
      card,
      message: `${CARD_NAMES[kind]} ist nicht freigeschaltet. Stecke die Karte neu und wähle „per PIN freigeschaltet“.`,
    };
  return { state: "ready", plugged: true, card };
}

const ALL: CardKind[] = ["egk", "hba", "smcb"];
const HSM: CardKind[] = ["hsmb"];

/** Kartenarten, die ein Gerät noch aufnimmt (K-2). K-6, K-13: NFC-Geräte und Kartenleser lesen nur die eGK, K-10: das TI-Gateway nur das HSM-B. */
export function missingKinds(
  node: Node | undefined,
  device: Catalog["deviceTypes"][number] | undefined,
) {
  const hsm = device?.capabilities.includes("hsmSlot") ?? false;
  const egkOnly = !hsm && !device?.capabilities.includes("cardSlots");
  const candidates = hsm ? HSM : egkOnly ? ALL.slice(0, 1) : ALL;
  return {
    hsm,
    egkOnly,
    candidates,
    free: candidates.filter((k) => !node?.cards?.some((c) => c.kind === k)),
  };
}
