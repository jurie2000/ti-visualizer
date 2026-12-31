import type { Catalog } from "../schema";
import { LexiconDot } from "./LexiconDot";
import { LexiconSources } from "./LexiconSources";

/** Detailkarte einer Komponente. */
export function LexiconEntry({
  entry,
  catalog,
  category,
  color,
  nameOf,
  onPick,
}: {
  entry: Catalog["lexicon"][number] & { type: Catalog["deviceTypes"][number] };
  catalog: Catalog;
  category: string | undefined;
  color: string;
  nameOf: (id: string) => string;
  onPick: (id: string) => void;
}) {
  return (
    <article className="tiv-lex__detail">
      <div className="tiv-lex__title">
        <span className="tiv-lex__navlabel">
          <LexiconDot color={color} />
          {category}
        </span>
        <h3>
          {entry.type.name}
          {entry.type.name.includes(entry.type.abbr)
            ? ""
            : ` (${entry.type.abbr})`}
        </h3>
        <p>{entry.short}</p>
      </div>
      <div className="tiv-lex__facts">
        <div className="tiv-lex__wide">
          <h4>Wozu</h4>
          <p>{entry.purpose}</p>
        </div>
        <div>
          <h4>Wo / Wer</h4>
          <p>{entry.where}</p>
        </div>
        <div>
          <h4>Verbunden mit</h4>
          <p>{entry.connected}</p>
        </div>
      </div>
      <div className="tiv-lex__fault">
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M12 3l9.5 17h-19z" />
          <path d="M12 10v4" />
          <path d="M12 17.5v.01" />
        </svg>
        <div>
          <h4>Typische Störung</h4>
          <p>{entry.fault}</p>
        </div>
      </div>
      {entry.model && (
        <div className="tiv-lex__confusion">
          <h4>Im Modell vereinfacht</h4>
          <p>{entry.model}</p>
        </div>
      )}
      <div className="tiv-lex__confusion">
        <h4>Nicht verwechseln mit</h4>
        <p>{entry.confusion}</p>
        {entry.related.length > 0 && (
          <div className="tiv-lex__related">
            {entry.related.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  onPick(id);
                }}
              >
                → {nameOf(id)}
              </button>
            ))}
          </div>
        )}
      </div>
      <LexiconSources ids={entry.source} catalog={catalog} />
    </article>
  );
}
