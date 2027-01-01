import { deviceOf } from "../engine/network/devices";
import type { Catalog } from "../schema";
import { useLexicon } from "../store";

/** Reiter, Suche und Liste der Lexikon-Karte (#656). */
export function CardList({
  catalog,
  ready,
}: {
  catalog: Catalog;
  /** Aktionen, die gerade starten können. */
  ready: ReadonlySet<string>;
}) {
  const { tab, query, patch, show } = useLexicon();
  const needle = query.trim().toLowerCase();
  const items =
    tab === "aktion"
      ? catalog.actions.map((a) => ({
          id: a.id,
          name: a.name,
          group: a.category,
          text: `${a.name} ${a.category}`,
        }))
      : [...catalog.categories]
          .sort((a, b) => a.order - b.order)
          .flatMap((c) =>
            catalog.lexicon.flatMap((e) => {
              const t = deviceOf(e.id, catalog);
              return t?.category === c.id
                ? [
                    {
                      id: e.id,
                      name: t.name,
                      group: c.name,
                      text: `${t.name} ${t.abbr} ${e.short}`,
                    },
                  ]
                : [];
            }),
          );
  const hits = items.filter((i) => i.text.toLowerCase().includes(needle));

  return (
    <>
      <div className="tiv-lexcard__tabs">
        {(
          [
            ["komponenten", "Komponenten"],
            ["aktion", "Aktionen"],
          ] as const
        ).map(([id, name]) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            onClick={() => {
              patch({ tab: id, query: "" });
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <input
        type="search"
        aria-label="Im Lexikon suchen"
        placeholder={
          tab === "aktion" ? "E-Rezept, KIM …" : "Konnektor, SMC-B …"
        }
        value={query}
        onChange={(e) => {
          patch({ query: e.target.value });
        }}
      />
      {hits.length === 0 && <p role="status">Nichts passt zu „{query}“.</p>}
      {[...new Set(hits.map((i) => i.group))].map((group) => (
        <section key={group}>
          <h3>{group}</h3>
          <ul>
            {hits
              .filter((i) => i.group === group)
              .map((i) => (
                <li key={i.id}>
                  <button
                    type="button"
                    onClick={() => {
                      show(tab, i.id);
                    }}
                  >
                    <span>{i.name}</span>
                    {tab === "aktion" && ready.has(i.id) && (
                      <small>✓ startklar</small>
                    )}
                  </button>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </>
  );
}
