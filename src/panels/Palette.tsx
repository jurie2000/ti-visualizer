import { useMemo, useState } from "react";
import { useCatalog } from "../store";
import { PaletteGroup } from "./PaletteGroup";
import { PaletteItem } from "./PaletteItem";
import { SearchField } from "./SearchField";
import "./palette.css";

interface Props {
  /** Fügt ein Gerät dieses Typs ein, ohne Punkt auf dem Bildschirm bestimmt der Aufrufer die Lage. */
  onAdd: (type: string, at?: { x: number; y: number }) => void;
  /** Kategorie, die zu sehen ist (M-1), `ALL` zeigt alle. */
  menu: string;
}

/** Menü mit allen Einträgen, in der Palette und bei den Aktionen (M-1). */
export const ALL = "Alle";

const toggled = (set: Set<string>, id: string) => {
  const next = new Set(set);
  if (!next.delete(id)) next.add(id);
  return next;
};

/** Gerätepalette: nach Kategorie gruppiert, einklappbar, mit Suche. */
export function Palette({ onAdd, menu }: Props) {
  const catalog = useCatalog((s) => s.catalog);
  // Ein anderes Menü beginnt ohne Suche
  const [search, setSearch] = useState({ menu, text: "" });
  const query = search.menu === menu ? search.text : "";
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const searching = query.trim() !== "";

  // Die Suche geht immer über alle Kategorien
  const single = menu !== ALL && !searching;

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const devices = catalog.deviceTypes.filter(
      (d) =>
        d.placeable &&
        (!q ||
          d.name.toLowerCase().includes(q) ||
          d.abbr.toLowerCase().includes(q)),
    );
    return [...catalog.categories]
      .sort((a, b) => a.order - b.order)
      .map((c) => ({
        id: c.id,
        title: c.name,
        devices: devices.filter((d) => d.category === c.id),
      }))
      .filter((g) => g.devices.length > 0 && (!single || g.title === menu));
  }, [catalog, query, single, menu]);

  return (
    <div className="tiv-sheet">
      <h2 className="tiv-card__title">{single ? menu : "Alle Geräte"}</h2>
      <SearchField
        name="Geräte suchen"
        value={query}
        onChange={(text) => {
          setSearch({ menu, text });
        }}
      />
      <p className="tiv-palette__empty" role="status">
        {groups.length === 0 ? "Kein Gerät gefunden." : ""}
      </p>
      <div className="tiv-card__body">
        {groups.map((g) => (
          <PaletteGroup
            key={g.id}
            title={g.title}
            count={g.devices.length}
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
              <PaletteItem key={d.id} device={d} onAdd={onAdd} />
            ))}
          </PaletteGroup>
        ))}
      </div>
    </div>
  );
}
