import { Check, Circle, CreditCard, KeyRound } from "lucide-react";
import { useState, type ReactNode, type SyntheticEvent } from "react";
import { CARD_NAMES } from "../canvas/CardChip";
import type { CardKind } from "../engine/cards";
import type { AnyCard, Catalog, Node } from "../schema";
import { useCatalog, useTopology, useUi } from "../store";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { Select } from "../ui/Select";
import { deviceName } from "../engine/names";
import { useToast } from "../ui/Toast";

/** Name des Dialogs in `useUi.dialog`; so öffnet ihn der Knopf am Terminal. */
export const plugCardDialog = (nodeId: string) => `plugCard:${nodeId}`;

type DeviceType = Catalog["deviceTypes"][number];

const ALL: CardKind[] = ["egk", "hba", "smcb"];
const HSM: CardKind[] = ["hsmb"];

/** Kartenarten, die ein Gerät noch aufnimmt (K-2). K-6, K-13: NFC-Geräte und Kartenleser lesen nur die eGK, K-10: das TI-Gateway nur das HSM-B. */
export function missingKinds(
  node: Node | undefined,
  device: DeviceType | undefined,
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

/** Karte stecken (K-2): Kartenart, Ablaufdatum (K-3), PIN-Status (K-4, K-7, K-11), Sperrstatus (K-12). */
export function PlugCardDialog() {
  const dialog = useUi((s) => s.dialog);
  const close = () => {
    useUi.getState().openDialog(undefined);
  };
  const nodeId = dialog?.startsWith("plugCard:") ? dialog.slice(9) : undefined;
  return (
    <Dialog open={nodeId !== undefined} title="Karte stecken" onClose={close}>
      {nodeId !== undefined && <Form nodeId={nodeId} onDone={close} />}
    </Dialog>
  );
}

function Option({
  checked,
  onChange,
  disabled = false,
  bad = false,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  /** Angekreuzt heißt gesperrt: Farbe eines Fehlers statt der Freigabe. */
  bad?: boolean;
  children: ReactNode;
}) {
  return (
    <label className={`tiv-plug__pin${bad ? " tiv-plug__pin--bad" : ""}`}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => {
          onChange(e.target.checked);
        }}
      />
      {checked ? (
        <Check size={16} aria-hidden="true" />
      ) : (
        <Circle size={16} aria-hidden="true" />
      )}
      {children}
    </label>
  );
}

function Form({ nodeId, onDone }: { nodeId: string; onDone: () => void }) {
  const simDate = useTopology((s) => s.topology.simDate);
  const plug = useTopology((s) => s.plugCard);
  const toast = useToast();
  const node = useTopology((s) =>
    s.topology.nodes.find((n) => n.id === nodeId),
  );
  const device = useCatalog((s) =>
    s.catalog.deviceTypes.find((d) => d.id === node?.type),
  );
  // K-2: nur Arten anbieten, die noch fehlen; steckt alles, bleibt die Auswahl
  // voll und die Engine meldet die Belegung.
  const { hsm, egkOnly, candidates, free } = missingKinds(node, device);
  const kinds = free.length ? free : candidates;
  const catalog = useCatalog((s) => s.catalog);
  const { deviceTypes } = catalog;
  const [kind, setKind] = useState<CardKind>(kinds[0] ?? "egk");
  // Zieldatum: simDate + 3 Jahre, 29.02. wird zum 28.02.
  const [expires, setExpires] = useState(
    `${String(Number(simDate.slice(0, 4)) + 3)}${simDate.slice(4)}`.replace(
      /-02-29$/,
      "-02-28",
    ),
  );
  const [pin, setPin] = useState(true);
  const [pinBlocked, setPinBlocked] = useState(false);
  const [revoked, setRevoked] = useState(false);
  // K-10: das HSM-B gehört einer Software, die erste ist vorbelegt
  const topology = useTopology((s) => s.topology);
  const software = topology.nodes.filter(
    (n) => deviceTypes.find((d) => d.id === n.type)?.category === "primary",
  );
  // K-14: ohne Angabe schränkt die Karte nichts ein
  const institutions = useCatalog((s) => s.catalog.institutions.types);
  const [institutionId, setInstitutionId] = useState("");
  const institution = institutions.find((t) => t.id === institutionId)?.id;
  const [owner, setOwner] = useState(software[0]?.id ?? "");

  const submit = (e: SyntheticEvent) => {
    e.preventDefault();
    // K-6: bei NFC gibt es keine PIN-Auswahl; die Engine setzt `pinActive` dort selbst.
    const base = { expires, ...(revoked && { revoked }) };
    const card: AnyCard =
      kind === "egk"
        ? { kind, ...base, ...(!egkOnly && { pinActive: pin }) }
        : kind === "hsmb"
          ? {
              kind,
              ...base,
              software: owner,
              ...(institution && { institution }),
            }
          : {
              kind,
              ...base,
              unlocked: pin && !pinBlocked,
              ...(pinBlocked && { pinBlocked }),
              ...(kind === "smcb" && institution && { institution }),
            };
    const r = plug(nodeId, card);
    // Der Toast liegt außerhalb des modalen Dialogs: erst schließen, dann melden.
    onDone();
    if (!r.ok) toast.show(r.reason);
  };

  return (
    <form className="tiv-plug" onSubmit={submit}>
      <p className="tiv-plug__lead">
        {egkOnly || hsm
          ? "Wähle die Karte, ihr Ablaufdatum und den Sperrstatus."
          : "Wähle die Karte, ihr Ablaufdatum, den PIN-Status und den Sperrstatus."}
      </p>
      <fieldset className="tiv-plug__kinds">
        <legend>Kartenart</legend>
        {kinds.map((k) => {
          const Icon = k === "hba" ? KeyRound : CreditCard;
          return (
            <label key={k} className="tiv-plug__kind">
              <input
                type="radio"
                name="kind"
                value={k}
                checked={kind === k}
                onChange={() => {
                  setKind(k);
                }}
              />
              <Icon size={18} aria-hidden="true" />
              <span>
                <strong>{CARD_NAMES[k]}</strong>
                <span>{deviceTypes.find((d) => d.id === k)?.name}</span>
              </span>
            </label>
          );
        })}
      </fieldset>
      <label className="tiv-plug__field">
        Ablaufdatum
        <input
          type="date"
          required
          value={expires}
          onChange={(e) => {
            setExpires(e.target.value);
          }}
        />
      </label>
      {hsm && software.length > 0 && (
        <div className="tiv-plug__field">
          <label htmlFor="plug-software">Software</label>
          <Select
            id="plug-software"
            value={owner}
            options={software.map((n) => ({
              value: n.id,
              label: deviceName(topology, catalog, n.id),
            }))}
            onChange={setOwner}
          />
        </div>
      )}
      {(kind === "smcb" || kind === "hsmb") && (
        <div className="tiv-plug__field">
          <label htmlFor="plug-institution">Einrichtungsart</label>
          <Select
            id="plug-institution"
            value={institutionId}
            options={[
              { value: "", label: "Keine Angabe" },
              ...institutions.map((t) => ({ value: t.id, label: t.name })),
            ]}
            onChange={setInstitutionId}
          />
        </div>
      )}
      {!egkOnly && !hsm && (
        <Option
          checked={pin && !(pinBlocked && kind !== "egk")}
          disabled={pinBlocked && kind !== "egk"}
          onChange={setPin}
        >
          {kind === "egk" ? "PIN aktiv" : "per PIN freigeschaltet"}
        </Option>
      )}
      {!egkOnly && !hsm && kind !== "egk" && (
        <Option bad checked={pinBlocked} onChange={setPinBlocked}>
          PIN gesperrt (drei Fehlversuche)
        </Option>
      )}
      <Option bad checked={revoked} onChange={setRevoked}>
        Karte gesperrt (OCSP)
      </Option>
      {hsm && software.length === 0 && (
        <p role="alert">
          Das HSM-B gehört einer Software. Lege zuerst eine Software an.
        </p>
      )}
      <Button
        type="submit"
        variant="primary"
        disabled={hsm && software.length === 0}
      >
        Stecken
      </Button>
    </form>
  );
}
