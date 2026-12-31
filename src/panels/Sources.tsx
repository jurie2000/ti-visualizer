import type { Catalog, SourceRef } from "../schema";

/** Quellen mit Link (nur https laut Schema), Texte nie als HTML (D10). */
export function Sources({
  entry,
  catalog,
}: {
  entry: { source: string[]; refs?: SourceRef[] | undefined };
  catalog: Catalog;
}) {
  return (
    <ul className="tiv-detail__list" aria-label="Quellen">
      {entry.source.map((id) => {
        const s = catalog.sources.find((x) => x.id === id);
        const at = entry.refs?.find((r) => r.source === id)?.at;
        return (
          <li key={id}>
            {s ? (
              <a href={s.url} target="_blank" rel="noopener noreferrer">
                {s.title}
              </a>
            ) : (
              id
            )}
            {at && `, ${at}`}
          </li>
        );
      })}
    </ul>
  );
}
