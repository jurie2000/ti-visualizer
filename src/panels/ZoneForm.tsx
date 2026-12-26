import { useEffect, useRef, useState } from "react";
import { ACCESS_NAME, KIND_NAME, TONE_NAME } from "../canvas/toFlow";
import { DEFAULT_DOOR } from "../engine/zones";
import { LIMITS, Tone, type Zone } from "../schema";
import {
  simLocked,
  useSettings,
  useSim,
  useTopology,
  useUi,
  type ActionResult,
} from "../store";

/** Eingabe, die erst bei Verlassen oder Enter übernommen wird (ein Rückgängig-Schritt je Änderung). */
export function Field({
  id,
  label,
  stored,
  hint,
  multiline,
  onCommit,
  onLeave,
  onDelete,
}: {
  id: string;
  label: string;
  stored: string;
  hint: string;
  /** Mehrzeiliges Feld: Enter macht einen Umbruch, übernommen wird beim Verlassen. */
  multiline?: boolean;
  onCommit: (raw: string) => ActionResult;
  onLeave?: () => void;
  /** Entf, solange nichts getippt wurde. */
  onDelete?: (() => void) | undefined;
}) {
  const [draft, setDraft] = useState(stored);
  const [seen, setSeen] = useState(stored);
  const [error, setError] = useState<string>();
  // Folgt dem gespeicherten Wert (Rückgängig), ohne das Feld neu einzuhängen: der Fokus bleibt.
  if (seen !== stored) {
    setSeen(stored);
    setDraft(stored);
    setError(undefined);
  }
  const commit = () => {
    const r = draft === stored ? undefined : onCommit(draft);
    setError(r && !r.ok ? r.reason : undefined);
  };
  const describedBy = `${id}-hint${error ? ` ${id}-err` : ""}`;
  return (
    <div className="tiv-config__field">
      <label htmlFor={id}>{label}</label>
      {multiline ? (
        <textarea
          id={id}
          rows={4}
          value={draft}
          aria-invalid={error !== undefined}
          aria-describedby={describedBy}
          onChange={(e) => {
            setDraft(e.target.value);
          }}
          onBlur={commit}
        />
      ) : (
        <input
          id={id}
          type="text"
          value={draft}
          aria-invalid={error !== undefined}
          aria-describedby={describedBy}
          onChange={(e) => {
            setDraft(e.target.value);
          }}
          onBlur={() => {
            commit();
            onLeave?.();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "Delete" && draft === stored) onDelete?.();
          }}
        />
      )}
      <p id={`${id}-hint`} className="tiv-config__hint">
        {hint}
      </p>
      {error && (
        <p id={`${id}-err`} role="alert" className="tiv-config__error">
          Fehler: {error}
        </p>
      )}
    </div>
  );
}

const SHAPES = [
  ["rect", "Rechteck"],
  ["ellipse", "Ellipse"],
] as const;

const SIDES = [
  ["top", "Oben"],
  ["right", "Rechts"],
  ["bottom", "Unten"],
  ["left", "Links"],
] as const;
const ALONG_X = [
  ["start", "Links"],
  ["middle", "Mitte"],
  ["end", "Rechts"],
] as const;
const ALONG_Y = [
  ["start", "Oben"],
  ["middle", "Mitte"],
  ["end", "Unten"],
] as const;

const ACCESS = [
  ["none", "Keiner"],
  ["treppenhaus", ACCESS_NAME.treppenhaus],
  ["fahrstuhl", ACCESS_NAME.fahrstuhl],
] as const;

/** Auswahl aus festen Werten als Segment. */
function Choice<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
}: {
  legend: string;
  name: string;
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="tiv-config__field">
      <legend>{legend}</legend>
      <div className="tiv-seg">
        {options.map(([option, label]) => (
          <label key={option}>
            <input
              type="radio"
              name={name}
              checked={value === option}
              onChange={() => {
                onChange(option);
              }}
            />{" "}
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const KINDS = [
  ["zone", "Zone"],
  ["raum", KIND_NAME.raum],
  ["stockwerk", KIND_NAME.stockwerk],
  ["gebaeude", KIND_NAME.gebaeude],
] as const;

const FACILITIES = [
  ["auto", "Automatisch"],
  ["praxis", "Praxis"],
  ["klinik", "Klinik"],
  ["rechenzentrum", "Rechenzentrum"],
] as const;

const MOVES = [
  [false, "Nur Zone"],
  [true, "Zone mit Elementen"],
] as const;

/** Zone bearbeiten (FR-15): benennen, Form, einfärben (feste Töne). Größe und Lage gehören der Fläche: Aufziehen und Verschieben mit der Maus, Verschieben auch mit Pfeiltasten (T-715, T-716). */
export function ZoneForm({ zone }: { zone: Zone }) {
  const setZone = useTopology((s) => s.setZone);
  const locked = simLocked(useSim((s) => s.sim));
  // Räume und Stockwerke nur in Erweitert (B-16)
  const advanced = useSettings((s) => s.mode) === "advanced";
  const door = zone.door ?? DEFAULT_DOOR;
  const fold = useRef<HTMLDetailsElement>(null);
  const naming = useUi((s) =>
    s.naming?.id === zone.id ? s.naming : undefined,
  );
  const { stopNaming } = useUi.getState();
  useEffect(() => {
    if (!naming || !fold.current) return;
    fold.current.open = true;
    const name = fold.current.querySelector("input");
    name?.focus();
    name?.select();
  }, [naming]);
  return (
    <details ref={fold} className="tiv-fold">
      <summary>Zone bearbeiten</summary>
      <fieldset className="tiv-config" disabled={locked}>
        <legend>Zone bearbeiten</legend>
        {locked && <p>Während der Simulation gesperrt.</p>}
        <Field
          id={`zone-${zone.id}-name`}
          label="Name"
          stored={zone.label ?? ""}
          hint={`höchstens ${String(LIMITS.name)} Zeichen`}
          onCommit={(raw) => {
            stopNaming();
            return setZone(zone.id, { label: raw });
          }}
          onLeave={stopNaming}
          // Entf löscht eine eben aufgezogene Zone wie ohne Fokus im Feld (#437)
          onDelete={
            naming?.fresh
              ? () => {
                  useTopology.getState().removeZone(zone.id);
                  useUi.getState().select(undefined);
                }
              : undefined
          }
        />
        <Field
          id={`zone-${zone.id}-description`}
          label="Beschreibung"
          stored={zone.description ?? ""}
          hint={`Leer: Standardbeschreibung. Höchstens ${String(LIMITS.description)} Zeichen`}
          multiline
          onCommit={(raw) => setZone(zone.id, { description: raw })}
        />
        {advanced && (
          <Choice
            legend="Art"
            name={`zone-${zone.id}-kind`}
            options={KINDS}
            value={zone.kind ?? "zone"}
            onChange={(kind) => {
              setZone(zone.id, { kind });
            }}
          />
        )}
        {zone.kind === "gebaeude" && (
          <Choice
            legend="Gebäudeart in der 3D-Ansicht"
            name={`zone-${zone.id}-facility`}
            options={FACILITIES}
            value={zone.facility ?? "auto"}
            onChange={(facility) => {
              setZone(zone.id, { facility });
            }}
          />
        )}
        {zone.kind === "stockwerk" && (
          <Field
            id={`zone-${zone.id}-level`}
            label="Ebene"
            stored={String(zone.level ?? 0)}
            hint="0 ist das Erdgeschoss, negative Zahlen sind Untergeschosse"
            onCommit={(raw) =>
              setZone(zone.id, { level: raw.trim() ? Number(raw) : NaN })
            }
          />
        )}
        {zone.kind === "stockwerk" && (
          <Choice
            legend="Weg zwischen den Stockwerken"
            name={`zone-${zone.id}-access`}
            options={ACCESS}
            value={zone.access ?? "none"}
            onChange={(access) => {
              setZone(zone.id, { access });
            }}
          />
        )}
        {zone.kind === "raum" && (
          <>
            <Choice
              legend="Tür an der Wand"
              name={`zone-${zone.id}-door-side`}
              options={SIDES}
              value={door.side}
              onChange={(side) => {
                setZone(zone.id, { door: { ...door, side } });
              }}
            />
            <Choice
              legend="Lage der Tür"
              name={`zone-${zone.id}-door-at`}
              options={
                door.side === "top" || door.side === "bottom"
                  ? ALONG_X
                  : ALONG_Y
              }
              value={door.at}
              onChange={(at) => {
                setZone(zone.id, { door: { ...door, at } });
              }}
            />
          </>
        )}
        {!zone.kind && (
          <Choice
            legend="Form"
            name={`zone-${zone.id}-shape`}
            options={SHAPES}
            value={zone.shape ?? "rect"}
            onChange={(shape) => {
              setZone(zone.id, { shape });
            }}
          />
        )}
        <fieldset className="tiv-config__field">
          <legend>Beim Verschieben</legend>
          <div className="tiv-seg">
            {MOVES.map(([value, name]) => (
              <label key={name}>
                <input
                  type="radio"
                  name={`zone-${zone.id}-move`}
                  checked={(zone.withContents ?? false) === value}
                  onChange={() => {
                    setZone(zone.id, { withContents: value });
                  }}
                />{" "}
                {name}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="tiv-config__field">
          <legend>Farbe</legend>
          <div className="tiv-seg">
            {Tone.options.map((tone) => (
              <label key={tone} data-tone={tone}>
                <input
                  type="radio"
                  name={`zone-${zone.id}-tone`}
                  checked={zone.tone === tone}
                  onChange={() => {
                    setZone(zone.id, { tone });
                  }}
                />
                <span className="tiv-dot" aria-hidden="true" />{" "}
                {TONE_NAME[tone]}
              </label>
            ))}
          </div>
        </fieldset>
      </fieldset>
    </details>
  );
}
