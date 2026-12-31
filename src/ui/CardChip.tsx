import { AlertTriangle, CreditCard, Lock } from "lucide-react";
import { cardState, type CardKind } from "../engine/cards";
import type { AnyCard } from "../schema";
import { useTopology } from "../store";

export const CARD_NAMES: Record<CardKind, string> = {
  egk: "eGK",
  hba: "HBA",
  smcb: "SMC-B",
  hsmb: "HSM-B",
};

/** Zustandstext und -symbol einer Karte; gemeinsam für Marke und Chip (K-3, K-4). */
function useCardView(nodeId: string, card: AnyCard) {
  const topology = useTopology((s) => s.topology);
  const { state, empMessage } = cardState(topology, nodeId, card.kind);
  const status =
    state === "expired"
      ? "abgelaufen"
      : state === "locked"
        ? "nicht freigeschaltet"
        : state === "blocked"
          ? "PIN gesperrt"
          : state === "revoked"
            ? "gesperrt"
            : empMessage
              ? "PIN aus"
              : "";
  return { state, name: CARD_NAMES[card.kind], status };
}

function CardIcon({ state, size }: { state: string; size: number }) {
  return state === "expired" || state === "revoked" ? (
    <AlertTriangle size={size} aria-hidden="true" />
  ) : state === "locked" || state === "blocked" ? (
    <Lock size={size} aria-hidden="true" />
  ) : (
    <CreditCard size={size} aria-hidden="true" />
  );
}

/**
 * Kleine Marke am Gerät wie im Mockup (T-718): nur Kurzname, Zustand im Text
 * und Symbol (D10). Stecken und Ziehen laufen über das Detailpanel.
 */
export function CardMark({ nodeId, card }: { nodeId: string; card: AnyCard }) {
  const { state, name, status } = useCardView(nodeId, card);
  return (
    <span className={`tiv-mark tiv-mark--${state}`}>
      {status && <CardIcon state={state} size={14} />}
      {status ? `${name} ${status}` : name}
    </span>
  );
}

/**
 * Karte im Terminal (K-2, K-3, K-4). Zustand steht im Text und im Symbol,
 * nie nur in der Farbe. „ziehen“ ist ein eigener Knopf (kein Ziehen mit der Maus).
 */
export function CardChip({
  nodeId,
  card,
  nfc,
  owner,
  software,
  institution,
}: {
  nodeId: string;
  card: AnyCard;
  nfc: boolean;
  /** Name des Geräts, in dem die Karte steckt (für den Namen des Knopfs). */
  owner: string;
  /** Name der Software, der ein HSM-B gehört (K-10). */
  software?: string | undefined;
  /** Name der Einrichtungsart von SMC-B oder HSM-B (K-14). */
  institution?: string | undefined;
}) {
  const unplug = useTopology((s) => s.unplugCard);
  const { state, name, status } = useCardView(nodeId, card);
  const way =
    card.kind === "hsmb"
      ? `im TI-Gateway${software ? ` · für ${software}` : ""}`
      : nfc
        ? "NFC · ISO 14443, CAN"
        : "gesteckt · ISO 7816";
  return (
    <span className={`tiv-chip tiv-chip--${state} nodrag nopan`}>
      <CardIcon state={state} size={12} />
      <span>
        {name}
        {status && ` (${status})`} · {way}
        {institution && ` · ${institution}`}
      </span>
      <button
        type="button"
        className="tiv-chip__unplug"
        aria-label={`${name} aus ${owner} ziehen`}
        onClick={() => {
          unplug(nodeId, card.kind);
        }}
      >
        ×
      </button>
    </span>
  );
}
