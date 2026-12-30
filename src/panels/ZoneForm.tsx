import {
  ArrowUpDown,
  Ban,
  ChevronRight,
  Circle,
  Hospital,
  Minus,
  Plus,
  Server,
  Square,
  StairsArrowUpRight,
  Stethoscope,
  type LucideIcon,
} from "lucide-react";
import { useId, useState } from "react";
import { NODE_SIZE } from "../canvas/deviceStyle";
import { ACCESS_NAME, zoneName } from "../canvas/toFlow";
import { levelBeyond, levelTaken, LEVELS } from "../engine/floors";
import { guessFacility } from "../engine/houses";
import {
  containedNodes,
  containedZones,
  DEFAULT_DOOR,
  floorsOf,
} from "../engine/zones";
import type { Door, Facility, Zone, ZoneKind } from "../schema";
import {
  simLocked,
  useCatalog,
  useSim,
  useTopology,
  useUi,
  type ActionResult,
} from "../store";
import { useToast } from "../ui/Toast";
import { ColorPicker } from "./ColorPicker";

/** Eingabe, die erst bei Verlassen oder Enter übernommen wird (ein Rückgängig-Schritt je Änderung). */
export function Field({
  id,
  label,
  stored,
  hint,
  placeholder,
  multiline,
  onCommit,
}: {
  id: string;
  label: string;
  stored: string;
  hint?: string;
  placeholder?: string;
  /** Mehrzeiliges Feld: Enter macht einen Umbruch, übernommen wird beim Verlassen. */
  multiline?: boolean;
  onCommit: (raw: string) => ActionResult;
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
  const shared = {
    id,
    value: draft,
    placeholder,
    "aria-invalid": error !== undefined,
    "aria-describedby":
      [hint && `${id}-hint`, error && `${id}-err`].filter(Boolean).join(" ") ||
      undefined,
    onBlur: commit,
  };
  return (
    <div className="tiv-config__field">
      <label htmlFor={id}>{label}</label>
      {multiline ? (
        <textarea
          {...shared}
          rows={4}
          onChange={(e) => {
            setDraft(e.target.value);
          }}
        />
      ) : (
        <input
          {...shared}
          type="text"
          onChange={(e) => {
            setDraft(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
          }}
        />
      )}
      {hint && (
        <p id={`${id}-hint`} className="tiv-config__hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-err`} role="alert" className="tiv-config__error">
          Fehler: {error}
        </p>
      )}
    </div>
  );
}

type Tile<T extends string> = readonly [T, string, LucideIcon];

const SHAPES: readonly Tile<"rect" | "ellipse">[] = [
  ["rect", "Rechteck", Square],
  ["ellipse", "Ellipse", Circle],
];
const ACCESS: readonly Tile<"none" | "treppenhaus" | "fahrstuhl">[] = [
  ["none", "Keiner", Ban],
  ["treppenhaus", ACCESS_NAME.treppenhaus, StairsArrowUpRight],
  ["fahrstuhl", ACCESS_NAME.fahrstuhl, ArrowUpDown],
];
const FACILITIES: readonly Tile<Facility>[] = [
  ["praxis", "Praxis", Stethoscope],
  ["klinik", "Klinik", Hospital],
  ["rechenzentrum", "Rechenzentrum", Server],
];

/** Auswahl aus festen Werten als Kacheln mit Symbol. */
function Tiles<T extends string>({
  title,
  options,
  value,
  onChange,
}: {
  title: string;
  options: readonly Tile<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <section>
      <h4 id={id}>{title}</h4>
      <div
        className="tiv-group tiv-tiles"
        role="radiogroup"
        aria-labelledby={id}
      >
        {options.map(([option, label, Icon]) => (
          <label key={option}>
            <input
              type="radio"
              name={id}
              checked={value === option}
              onChange={() => {
                onChange(option);
              }}
            />
            <Icon size={22} aria-hidden="true" />
            {label}
          </label>
        ))}
      </div>
    </section>
  );
}

const SIDES = { top: "Oben", right: "Rechts", bottom: "Unten", left: "Links" };
const ALONG = ["start", "middle", "end"] as const;
const isFlat = (side: Door["side"]) => side === "top" || side === "bottom";
const doorName = ({ side, at }: Door) =>
  SIDES[side] +
  (at === "middle"
    ? ", Mitte"
    : isFlat(side)
      ? at === "start"
        ? " links"
        : " rechts"
      : at === "start"
        ? ", oben"
        : ", unten");

/** Tür am kleinen Grundriss wählen (B-14): zwölf Plätze an vier Wänden. */
function DoorPlan({
  door,
  onChange,
}: {
  door: Door;
  onChange: (door: Door) => void;
}) {
  const id = useId();
  return (
    <section>
      <h4 id={id}>Tür</h4>
      <div className="tiv-group tiv-doorplan">
        <div role="radiogroup" aria-labelledby={id}>
          <span aria-hidden="true">{doorName(door)}</span>
          {(Object.keys(SIDES) as Door["side"][]).flatMap((side) =>
            ALONG.map((at) => {
              const name = doorName({ side, at });
              return (
                <input
                  key={name}
                  type="radio"
                  name={id}
                  aria-label={name}
                  title={name}
                  data-side={side}
                  data-at={at}
                  checked={door.side === side && door.at === at}
                  onChange={() => {
                    onChange({ side, at });
                  }}
                />
              );
            }),
          )}
        </div>
      </div>
    </section>
  );
}

/** Gebäudeart (B-21): erkannt oder von Hand gewählt. */
function FacilityField({ zone }: { zone: Zone }) {
  const topology = useTopology((s) => s.topology);
  const catalog = useCatalog((s) => s.catalog);
  const set = (facility: Facility | "auto") => {
    useTopology.getState().setZone(zone.id, { facility });
  };
  const guess = guessFacility(
    { zone, floors: floorsOf(containedZones(zone, topology.zones)) },
    containedNodes(zone, topology.nodes, NODE_SIZE),
    catalog,
  );
  const shown = zone.facility ?? guess.facility;
  const name = FACILITIES.find(([f]) => f === shown)?.[1] ?? "";
  return (
    <>
      <Tiles
        title="Gebäudeart"
        options={FACILITIES}
        value={shown}
        onChange={set}
      />
      <div className="tiv-group">
        <button
          type="button"
          className="tiv-switch"
          aria-pressed={!zone.facility}
          onClick={() => {
            set(zone.facility ? "auto" : shown);
          }}
        >
          <span>
            Automatisch erkennen
            <small>
              {zone.facility ? `Aus, du hast ${name} gewählt` : guess.why}
            </small>
          </span>
          <span className="tiv-switch__track" aria-hidden="true">
            <span className="tiv-switch__knob" />
          </span>
        </button>
      </div>
    </>
  );
}

const inFloor = (floor: Zone, zones: readonly Zone[]) => {
  const rooms = containedZones(floor, zones).filter(
    (z) => z.kind === "raum",
  ).length;
  return rooms === 0
    ? "Noch ohne Räume"
    : rooms === 1
      ? "1 Raum"
      : `${String(rooms)} Räume`;
};

/** Stockwerke eines Gebäudes von oben nach unten, das nächste kommt per Knopf dazu (B-22). */
function FloorList({ building }: { building: Zone }) {
  const zones = useTopology((s) => s.topology.zones);
  const toast = useToast();
  const floors = floorsOf(containedZones(building, zones));
  const add = (dir: 1 | -1, name: string) => (
    <button
      type="button"
      className="tiv-row tiv-zoneform__add"
      disabled={levelBeyond(floors, dir) === undefined}
      onClick={() => {
        const r = useTopology.getState().addFloor(building.id, dir);
        if (!r.ok) toast.show(r.reason);
      }}
    >
      <span>
        <Plus size={18} aria-hidden="true" />
        {name}
      </span>
    </button>
  );
  return (
    <section aria-label="Stockwerke">
      <h4>Stockwerke</h4>
      <div className="tiv-group">
        {add(1, "Obergeschoss hinzufügen")}
        {floors.map((f) => (
          <button
            key={f.id}
            type="button"
            className="tiv-row"
            onClick={() => {
              useUi.getState().select({ kind: "zone", id: f.id });
            }}
          >
            <strong>{zoneName(f)}</strong>
            <small>{inFloor(f, zones)}</small>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        ))}
        {add(-1, "Keller hinzufügen")}
      </div>
    </section>
  );
}

const levelName = (level: number) =>
  level === 0
    ? "Erdgeschoss"
    : `${String(Math.abs(level))}. ${level > 0 ? "Obergeschoss" : "Untergeschoss"}`;

/** Ebene eines Stockwerks (B-2) schrittweise, eine schon belegte Ebene ist gesperrt. */
function LevelField({ floor }: { floor: Zone }) {
  const zones = useTopology((s) => s.topology.zones);
  const level = floor.level ?? 0;
  const step = (dir: 1 | -1, name: string, Icon: LucideIcon) => {
    const taken = levelTaken(floor, zones, dir);
    return (
      <button
        type="button"
        aria-label={name}
        title={taken ? `${levelName(level + dir)} gibt es schon` : name}
        disabled={taken || level === (dir > 0 ? LEVELS.max : LEVELS.min)}
        onClick={() => {
          useTopology.getState().setZone(floor.id, { level: level + dir });
        }}
      >
        <Icon size={16} aria-hidden="true" />
      </button>
    );
  };
  return (
    <section aria-label="Ebene">
      <h4>Ebene</h4>
      <div className="tiv-group">
        <div className="tiv-row tiv-zoneform__level">
          <strong aria-live="polite">{levelName(level)}</strong>
          {step(-1, "Eine Ebene tiefer", Minus)}
          {step(1, "Eine Ebene höher", Plus)}
        </div>
      </div>
    </section>
  );
}

const EXAMPLE: Record<ZoneKind, string> = {
  raum: "Anmeldung",
  stockwerk: "Station 3",
  gebaeude: "Hausarztpraxis",
};

/** Einstellungen einer Zone (FR-15). Größe und Lage gehören der Fläche: Aufziehen und Verschieben mit der Maus, Verschieben auch mit Pfeiltasten (T-715, T-716). */
export function ZoneForm({ zone }: { zone: Zone }) {
  const setZone = useTopology((s) => s.setZone);
  const locked = simLocked(useSim((s) => s.sim));
  const id = `zone-${zone.id}`;
  return (
    <fieldset
      className="tiv-zoneform"
      aria-label="Zone bearbeiten"
      disabled={locked}
    >
      {locked && <p>Während der Simulation gesperrt.</p>}
      <div className="tiv-group">
        <Field
          id={`${id}-name`}
          label="Name"
          stored={zone.label ?? ""}
          placeholder="Ohne Namen"
          onCommit={(raw) => setZone(zone.id, { label: raw })}
        />
        <Field
          id={`${id}-description`}
          label="Beschreibung"
          stored={zone.description ?? ""}
          placeholder={
            zone.kind
              ? `Beschreibung, z. B. ${EXAMPLE[zone.kind]}`
              : "Beschreibung"
          }
          multiline
          onCommit={(raw) => setZone(zone.id, { description: raw })}
        />
      </div>
      {zone.kind === "gebaeude" && (
        <>
          <FacilityField zone={zone} />
          <FloorList building={zone} />
        </>
      )}
      {zone.kind === "stockwerk" && (
        <>
          <LevelField floor={zone} />
          <Tiles
            title="Weg zwischen den Stockwerken"
            options={ACCESS}
            value={zone.access ?? "none"}
            onChange={(access) => {
              setZone(zone.id, { access });
            }}
          />
        </>
      )}
      {zone.kind === "raum" && (
        <DoorPlan
          door={zone.door ?? DEFAULT_DOOR}
          onChange={(door) => {
            setZone(zone.id, { door });
          }}
        />
      )}
      {!zone.kind && (
        <Tiles
          title="Form"
          options={SHAPES}
          value={zone.shape ?? "rect"}
          onChange={(shape) => {
            setZone(zone.id, { shape });
          }}
        />
      )}
      <ColorPicker
        id={`${id}-tone`}
        tone={zone.tone}
        onChange={(tone) => {
          setZone(zone.id, { tone });
        }}
      />
    </fieldset>
  );
}
