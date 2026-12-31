import type { Catalog } from "../schema";

export function LexiconSources({
  ids,
  catalog,
}: {
  ids: string[];
  catalog: Catalog;
}) {
  return (
    <div className="tiv-lex__sources">
      <span className="tiv-lex__label">Quelle</span>
      {ids.map((id) => {
        const s = catalog.sources.find((x) => x.id === id);
        return (
          <a
            key={id}
            href={s?.url}
            title={s?.title}
            target="_blank"
            rel="noopener noreferrer"
          >
            {id}
          </a>
        );
      })}
    </div>
  );
}
