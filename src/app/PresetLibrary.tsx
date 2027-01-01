import { useState } from "react";
import { openTopology, useCatalog } from "../store";
import { PresetCard } from "../ui/PresetCard";
import { presetMarks } from "../engine/flow/presetMarks";

/** Adresse der Preset-Bibliothek (#225): zeigt alle Presets des Katalogs. */
export const PRESETS_HASH = "#/presets";

const MODI = ["simple", "advanced"] as const;
const STUFEN = ["1.0", "2.0"] as const;
const ZUGAENGE = ["Konnektor", "TI-Gateway"] as const;
const GROUPS = [
  ["praxis", "Praxis"],
  ["apotheke", "Apotheke"],
  ["pflege", "Pflege"],
  ["krankenhaus", "Krankenhaus"],
  ["klinikum", "Klinikum"],
  ["szenario", "Szenarien"],
] as const;

/** Ein Filter: erneutes Anklicken des gewählten Werts hebt ihn auf. */
function Filter<T extends string>({
  label,
  options,
  value,
  text,
  onChange,
}: {
  label: string;
  options: readonly T[];
  value: T | null;
  text: (o: T) => string;
  onChange: (v: T | null) => void;
}) {
  return (
    <div className="tiv-filter" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o}
          type="button"
          className="tiv-filter__btn"
          aria-pressed={value === o}
          onClick={() => {
            onChange(value === o ? null : o);
          }}
        >
          {text(o)}
        </button>
      ))}
    </div>
  );
}

export function PresetLibrary() {
  const presets = useCatalog((s) => s.catalog.presets);
  const types = useCatalog((s) => s.catalog.institutions.types);
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<(typeof MODI)[number] | null>(null);
  const [stufe, setStufe] = useState<(typeof STUFEN)[number] | null>(null);
  const [art, setArt] = useState<string | null>(null);
  const [zugang, setZugang] = useState<(typeof ZUGAENGE)[number] | null>(null);
  const all = presets.map((p) => ({
    p,
    marks: presetMarks(p.topology, types),
  }));
  const arten = types
    .map((a) => a.name)
    .filter((n) => all.some(({ marks }) => marks.arten.includes(n)));
  const q = query.trim().toLocaleLowerCase("de");
  const shown = all.filter(
    ({ p, marks }) =>
      (!mode || p.mode === mode) &&
      (!art || marks.arten.includes(art)) &&
      (!stufe || marks.stufen.includes(stufe)) &&
      (!zugang || marks.zugang === zugang) &&
      `${p.topology.name} ${p.topology.description}`
        .toLocaleLowerCase("de")
        .includes(q),
  );
  return (
    <section className="tiv-start" aria-labelledby="tiv-presets-h">
      <p className="tiv-start__kicker">Presets</p>
      <h2 id="tiv-presets-h">Preset-Bibliothek</h2>
      <p className="tiv-start__lead">
        Alle fertigen Einrichtungen auf einen Blick. Wähle eine aus und sieh dir
        an, wie die Geräte zusammenhängen. Einrichtungen mit Gebäuden und Räumen
        öffnen im Modus Erweitert, du kannst ihn jederzeit wechseln.
      </p>
      <p>
        <a href="#/">Zur Startansicht</a>
      </p>
      <div className="tiv-filters">
        <input
          type="search"
          className="tiv-filters__search"
          aria-label="Presets durchsuchen"
          placeholder="Suchen, zum Beispiel ePA oder KIM"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
          }}
        />
        <Filter
          label="Einrichtungsart"
          options={arten}
          value={art}
          text={(o) => o}
          onChange={setArt}
        />
        <Filter
          label="Zugang zur TI"
          options={ZUGAENGE}
          value={zugang}
          text={(o) => o}
          onChange={setZugang}
        />
        <Filter
          label="TI-Stufe"
          options={STUFEN}
          value={stufe}
          text={(o) => `TI ${o}`}
          onChange={setStufe}
        />
        <Filter
          label="Modus"
          options={MODI}
          value={mode}
          text={(o) => (o === "advanced" ? "Erweitert" : "Einfach")}
          onChange={setMode}
        />
      </div>
      <p role="status" className="tiv-filters__count">
        {shown.length === 0
          ? "Kein Preset passt. Ändere die Suche oder nimm einen Filter heraus."
          : `${String(shown.length)} von ${String(presets.length)} Presets`}
      </p>
      {GROUPS.map(([id, name]) => {
        const group = shown.filter(({ p }) => p.group === id);
        return (
          group.length > 0 && (
            <section key={id} aria-labelledby={`tiv-presets-${id}`}>
              <h3 id={`tiv-presets-${id}`} className="tiv-start__group">
                {name}
              </h3>
              <ul className="tiv-start__list tiv-start__list--library">
                {group.map(({ p, marks }) => (
                  <PresetCard
                    key={p.id}
                    topology={p.topology}
                    mode={p.mode}
                    marks={marks}
                    onOpen={() => {
                      openTopology(p.topology, p.id);
                    }}
                  />
                ))}
              </ul>
            </section>
          )
        );
      })}
    </section>
  );
}
