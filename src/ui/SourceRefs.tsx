import { Fragment } from "react";
import type { Catalog, SourceRef } from "../schema";

/** Quellenzeile mit Links auf die Dokumente (nur https laut Schema), Texte nie als HTML (D10). */
export function SourceRefs({
  refs,
  sources,
}: {
  refs: SourceRef[];
  sources: Catalog["sources"];
}) {
  if (refs.length === 0)
    return <p className="tiv-refs">Editorregel ohne externe Quelle</p>;
  return (
    <p className="tiv-refs">
      Quelle:{" "}
      {refs.map((r, i) => {
        const s = sources.find((x) => x.id === r.source);
        return (
          <Fragment key={`${r.source} ${r.at ?? ""}`}>
            {i > 0 && "; "}
            <a
              href={s?.url}
              title={s?.title}
              target="_blank"
              rel="noopener noreferrer"
            >
              {r.source}
            </a>
            {r.at && `, ${r.at}`}
          </Fragment>
        );
      })}
    </p>
  );
}
