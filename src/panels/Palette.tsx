import { useMemo, useState } from "react";
import { categoryColor } from "../canvas/deviceStyle";
import { useCatalog, useSettings } from "../store";
import { PaletteGroup } from "./PaletteGroup";
import { PaletteItem } from "./PaletteItem";
import "./palette.css";

interface Props {
  /** Fügt ein Gerät dieses Typs ein, ohne Punkt auf dem Bildschirm bestimmt der Aufrufer die Lage. */
  onAdd: (type: string, at?: { x: number; y: number }) => void;
  /** Kategorie, die zu sehen ist (M-1), `ALL` zeigt alle. */
  menu: string;
}

/** Menü mit allen Einträgen, in der Palette und bei den Aktionen (M-1). */
export const ALL = "Alle";

const PINNED = "__pinned";

const toggled = (set: Set<string>, id: string) => {
  const next = new Set(set);
  if (!next.delete(id)) next.add(id);
  return next;
};

/** Gerätepalette: nach Kategorie gruppiert, einklappbar, anpinnbar, mit Suche. */
export function Palette({ onAdd, menu }: Props) {
  const catalog = useCatalog((s) => s.catalog);
  const advanced = useSettings((s) => s.mode === "advanced");
  // Ein anderes Menü beginnt ohne Suche
  const [search, setSearch] = useState({ menu, text: "" });
  const query = search.menu === menu ? search.text : "";
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const [pinned, setPinned] = useState<Set<string>>(new Set());
  const searching = query.trim() !== "";

  // Die Suche geht immer über alle Kategorien
  const single = menu !== ALL && !searching;

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const devices = catalog.deviceTypes.filter(
      (d) =>
        d.placeable &&
        (advanced || !d.onlyAdvanced) &&
        (!q ||
          d.name.toLowerCase().includes(q) ||
          d.abbr.toLowerCase().includes(q)),
    );
    const byCategory = [...catalog.categories]
      .sort((a, b) => a.order - b.order)
      .map((c) => ({
        id: c.id,
        title: c.name,
        color: categoryColor(c.id),
        devices: devices.filter((d) => d.category === c.id),
      }));
    const pins = devices.filter((d) => pinned.has(d.id));
    return [
      ...(pins.length
        ? [{ id: PINNED, title: "Angepinnt", color: undefined, devices: pins }]
        : []),
      ...byCategory,
    ].filter((g) => g.devices.length > 0 && (!single || g.title === menu));
  }, [catalog, advanced, query, pinned, single, menu]);

  return (
    <div className="tiv-palette__root">
      <h2 className="tiv-palette__heading">Gerätepalette</h2>
      <input
        type="search"
        className="tiv-palette__search"
        aria-label="Geräte suchen"
        placeholder="Gerät suchen"
        value={query}
        onChange={(e) => {
          setSearch({ menu, text: e.target.value });
        }}
      />
      <p className="tiv-palette__empty" role="status">
        {groups.length === 0 ? "Kein Gerät gefunden." : ""}
      </p>
      {groups.map((g) => (
        <PaletteGroup
          key={g.id}
          title={g.title}
          count={g.devices.length}
          color={g.color}
          // Bei einer Suche sind alle Treffer sichtbar
          open={searching || single || !closed.has(g.id)}
          onToggle={
            single
              ? undefined
              : () => {
                  setClosed(toggled(closed, g.id));
                }
          }
        >
          {g.devices.map((d) => (
            <PaletteItem
              key={d.id}
              device={d}
              pinned={pinned.has(d.id)}
              onAdd={onAdd}
              onTogglePin={(id) => {
                setPinned(toggled(pinned, id));
              }}
            />
          ))}
        </PaletteGroup>
      ))}
    </div>
  );
}
