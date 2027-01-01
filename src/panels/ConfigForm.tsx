import { useState } from "react";
import {
  configVariantOf,
  configVariants,
  type Catalog,
  type Node,
} from "../schema";
import {
  apNumber,
  HIDDEN_FIELDS,
  isTerminal,
  workplacesOf,
} from "../engine/network/config";
import { deviceName } from "../engine/network/names";
import { simLocked, useCatalog, useSim, useTopology } from "../store";
import { deviceOf, hasCapability } from "../engine/network/devices";

type Kind = "text" | "number" | "date" | "bool" | "radio";
type Entry = Catalog["configDefaults"][number];

const KIND: Record<string, Kind> = {
  vlan: "text",
  workplace: "radio",
  timeOffset: "number",
  certExpires: "date",
  lastTimeSync: "date",
  sis: "bool",
  paired: "bool",
  updateOk: "bool",
  tlsClients: "bool",
  ipsecAllowed: "bool",
  mode: "radio",
  pairedWith: "radio",
};

const FORMAT: Record<string, string> = {
  vlan: "höchstens 32 Zeichen",
  timeOffset: "ganze Zahl in Sekunden",
  certExpires: "Datum, JJJJ-MM-TT",
  lastTimeSync: "Datum, JJJJ-MM-TT",
};

const show = (v: string | number | boolean) =>
  typeof v === "boolean" ? (v ? "ja" : "nein") : String(v);

/** Standard aus dem Katalog; bei abgeleiteten Feldern (`default` null) steht die Beschreibung in `rule`. */
const hintOf = (e: Entry) =>
  e.default === null
    ? `Standard: ${e.rule}`
    : `Standard: ${show(e.default)}${e.rule === "keine" ? "" : ` · ${e.rule}`}`;

const valueOf = (node: Node, field: string) =>
  (node.config as Record<string, string | number | boolean> | undefined)?.[
    field
  ];

/** Texteingabe: übernimmt erst bei Verlassen oder Enter (ein Rückgängig-Schritt, kein Verlust bei Tippfehlern). */
function InputField({
  node,
  entry,
  kind,
  id,
}: {
  node: Node;
  entry: Entry;
  kind: "text" | "number" | "date";
  id: string;
}) {
  const setConfig = useTopology((s) => s.setConfig);
  const stored = valueOf(node, entry.field);
  const storedText = stored === undefined ? "" : String(stored);
  const [draft, setDraft] = useState(storedText);
  const [error, setError] = useState<string>();
  // Folgt dem gespeicherten Wert (Rückgängig), ohne das Feld neu einzuhängen: der Fokus bleibt.
  const [seen, setSeen] = useState(storedText);
  if (seen !== storedText) {
    setSeen(storedText);
    setDraft(storedText);
    setError(undefined);
  }
  const commit = (badInput = false) => {
    const raw = draft.trim();
    // Unvollständiges Datum liefert "": nicht als Löschen werten, sonst geht der Wert verloren.
    if (badInput) {
      setError(`${entry.name}: unvollständiges Datum.`);
      return;
    }
    if (raw === storedText) {
      setError(undefined);
      return;
    }
    const r = setConfig(node.id, {
      [entry.field]:
        raw === ""
          ? undefined
          : kind === "number" && /^-?\d+$/.test(raw)
            ? Number(raw)
            : raw,
    });
    setError(r.ok ? undefined : r.reason);
  };
  const format = FORMAT[entry.field];
  return (
    <div className="tiv-config__field">
      <label htmlFor={id}>{entry.name}</label>
      <input
        id={id}
        type={kind === "date" ? "date" : "text"}
        inputMode={kind === "number" ? "numeric" : undefined}
        value={draft}
        maxLength={kind === "date" ? undefined : 100}
        aria-invalid={error !== undefined}
        aria-describedby={`${id}-hint${error ? ` ${id}-err` : ""}`}
        onChange={(e) => {
          setDraft(e.target.value);
        }}
        onBlur={(e) => {
          commit(e.currentTarget.validity.badInput);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit(e.currentTarget.validity.badInput);
        }}
      />
      <p id={`${id}-hint`} className="tiv-config__hint">
        {hintOf(entry)}
      </p>
      {error && (
        <p id={`${id}-err`} role="alert" className="tiv-config__error">
          Fehler: {error}
          {format ? ` Erwartet: ${format}.` : ""}
        </p>
      )}
    </div>
  );
}

function BoolField({
  node,
  entry,
  id,
}: {
  node: Node;
  entry: Entry;
  id: string;
}) {
  const setConfig = useTopology((s) => s.setConfig);
  return (
    <div className="tiv-config__field">
      <label>
        <input
          type="checkbox"
          checked={valueOf(node, entry.field) === true}
          aria-describedby={`${id}-hint`}
          onChange={(e) => {
            setConfig(node.id, { [entry.field]: e.target.checked });
          }}
        />{" "}
        {entry.name}
      </label>
      <p id={`${id}-hint`} className="tiv-config__hint">
        {hintOf(entry)}
      </p>
    </div>
  );
}

function RadioField({
  node,
  entry,
  id,
  options,
}: {
  node: Node;
  entry: Entry;
  id: string;
  options: { value: string; label: string }[];
}) {
  const setConfig = useTopology((s) => s.setConfig);
  const current = valueOf(node, entry.field);
  return (
    <fieldset className="tiv-config__field" aria-describedby={`${id}-hint`}>
      <legend>{entry.name}</legend>
      <div className="tiv-seg">
        {options.map((o) => (
          <label key={o.value}>
            <input
              type="radio"
              name={id}
              checked={(current ?? "") === o.value}
              onChange={() => {
                setConfig(node.id, { [entry.field]: o.value || undefined });
              }}
            />{" "}
            {o.label}
          </label>
        ))}
      </div>
      <p id={`${id}-hint`} className="tiv-config__hint">
        {hintOf(entry)}
      </p>
    </fieldset>
  );
}

function WorkplaceField({
  node,
  entry,
  id,
  terminal,
}: {
  node: Node;
  entry: Entry;
  id: string;
  terminal: boolean;
}) {
  const setConfig = useTopology((s) => s.setConfig);
  const catalog = useCatalog((s) => s.catalog);
  const topology = useTopology((s) => s.topology);
  const current = workplacesOf(node);
  if (!terminal)
    return (
      <div className="tiv-config__field">
        <span>{entry.name}</span>
        <p id={`${id}-value`}>{current[0] ?? "nicht vergeben"}</p>
        <p className="tiv-config__hint">{hintOf(entry)}</p>
      </div>
    );
  const places = topology.nodes
    .filter((n) => hasCapability(n.type, catalog, "workplace"))
    .flatMap((n) =>
      workplacesOf(n).map((wp) => ({
        wp,
        name: deviceName(topology, catalog, n.id),
      })),
    )
    .sort((a, b) => apNumber(a.wp) - apNumber(b.wp));
  // Zuordnungen ohne Rechner bleiben sichtbar, damit sie sich abwählen lassen.
  const options = [
    ...current
      .filter((w) => !places.some((p) => p.wp === w))
      .map((w) => ({ wp: w, name: w })),
    ...places,
  ];
  return (
    <fieldset className="tiv-config__field" aria-describedby={`${id}-hint`}>
      <legend>{entry.name}</legend>
      {options.length === 0 && <p>Noch kein PC oder Tablet vorhanden.</p>}
      {options.map(({ wp, name }) => (
        <label key={wp}>
          <input
            type="checkbox"
            checked={current.includes(wp)}
            onChange={(e) => {
              const next = options
                .map((o) => o.wp)
                .filter((w) =>
                  w === wp ? e.target.checked : current.includes(w),
                );
              setConfig(node.id, {
                workplace: next.length > 1 ? next : next[0],
              });
            }}
          />{" "}
          {name.includes(wp) ? name : `${wp}: ${name}`}
        </label>
      ))}
      <p id={`${id}-hint`} className="tiv-config__hint">
        {hintOf(entry)}
      </p>
    </fieldset>
  );
}

/** Formular Geräteeinstellungen (Regelwerk 8). */
export function ConfigForm({ node }: { node: Node }) {
  const catalog = useCatalog((s) => s.catalog);
  const topology = useTopology((s) => s.topology);
  const locked = simLocked(useSim((s) => s.sim));
  const type = deviceOf(node.type, catalog);
  const variant = type && configVariantOf(type.capabilities);
  if (!variant) return null;
  const terminal = isTerminal(node.type, catalog);
  const hasWorkplace = hasCapability(node.type, catalog, "workplace");
  const fields = Object.keys(configVariants[variant].shape).filter(
    (f) =>
      !HIDDEN_FIELDS[node.type]?.includes(f) &&
      (f !== "workplace" || terminal || hasWorkplace),
  );
  const zugaenge = topology.nodes.filter((n) =>
    hasCapability(n.type, catalog, "zugang"),
  );
  return (
    <fieldset className="tiv-config" disabled={locked}>
      <legend>Geräteeinstellungen</legend>
      {locked && <p>Während der Simulation gesperrt.</p>}
      {catalog.configDefaults
        .filter((e) => fields.includes(e.field) && e.field in KIND)
        .map((e) => {
          const kind = KIND[e.field] ?? "text";
          const id = `cfg-${node.id}-${e.field}`;
          if (e.field === "workplace")
            return (
              <WorkplaceField
                key={id}
                node={node}
                entry={e}
                id={id}
                terminal={terminal}
              />
            );
          if (kind === "bool")
            return <BoolField key={id} node={node} entry={e} id={id} />;
          if (kind === "radio")
            return (
              <RadioField
                key={id}
                node={node}
                entry={e}
                id={id}
                options={
                  e.field === "mode"
                    ? [
                        { value: "reihe", label: "Reihe" },
                        { value: "parallel", label: "Parallel" },
                      ]
                    : [
                        { value: "", label: "keiner" },
                        ...zugaenge.map((z) => ({
                          value: z.id,
                          label: deviceName(topology, catalog, z.id),
                        })),
                      ]
                }
              />
            );
          return (
            <InputField key={id} node={node} entry={e} kind={kind} id={id} />
          );
        })}
    </fieldset>
  );
}
