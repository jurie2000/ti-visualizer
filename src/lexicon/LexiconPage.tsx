import { Search } from "lucide-react";
import { useEffect, useLayoutEffect, useRef } from "react";
import { useCatalog, useLexicon } from "../store";
import { LexiconActions } from "./LexiconActions";
import { ACTION_HASH, LEXICON_HASH, lexiconHref } from "../ui/lexiconHash";
import { LexiconDot } from "./LexiconDot";
import { LexiconEntry } from "./LexiconEntry";
import { LexiconGroup } from "./LexiconGroup";
import { revealDetail } from "./revealDetail";
import { deviceOf } from "../engine/network/devices";

const DEFAULT_ENTRY = "kon";
const GLOSSARY = "glossar";

// Punktfarben aus dem Mockup, nur hier gebraucht (Katalogfarben gehören der Canvas)
const DOT: Record<string, string> = {
  primary: "#6E8B5A",
  computer: "#8C7A5B",
  card: "#B5653C",
  terminal: "#C99A3E",
  lan: "#5E8C7E",
  network: "#4F6B3A",
  service: "#7FA05A",
  zentral: "#8E6E8C",
  versicherte: "#B07263",
};

const pick = (id: string) => {
  location.hash = `${LEXICON_HASH}/${id}`;
};

/** Lexikon (#188) nach dem Mockup: Suche, Kategorien, Begriffsliste, Detailkarte, Glossar. */
export function LexiconPage({
  entry,
  canPin = false,
}: {
  entry?: string;
  /** Es gibt eine Arbeitsfläche zum Anpinnen. */
  canPin?: boolean;
}) {
  const catalog = useCatalog((s) => s.catalog);
  const ref = useRef<HTMLElement>(null);
  // Suche und Stand teilt die Seite mit der Karte (#656)
  const q = useLexicon((s) => s.query);
  const patch = useLexicon((s) => s.patch);
  const setQ = (query: string) => {
    patch({ query });
  };
  const cat = useLexicon((s) => s.cat);
  const setCat = (cat: string) => {
    patch({ cat });
  };
  // Fokus auf die neue Seite, damit Screenreader den Wechsel bemerken (D10)
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);
  // Wieder an dieselbe Stelle, sofern derselbe Eintrag geöffnet wird (M-22)
  const opened = useRef(entry);
  useLayoutEffect(() => {
    const page = ref.current;
    if (!page) return;
    const here = () => {
      const { tab, entry } = useLexicon.getState();
      return lexiconHref(tab, entry);
    };
    const { scroll } = useLexicon.getState();
    const at = [LEXICON_HASH, opened.current].filter(Boolean).join("/");
    if (scroll.at === at) page.scrollTop = scroll.top;
    return () => {
      patch({ scroll: { at: here(), top: page.scrollTop } });
    };
  }, [patch]);
  useEffect(() => {
    const [first = "", action = ""] = (entry ?? "").split("/");
    patch(
      first === "aktion"
        ? { tab: "aktion", entry: action }
        : { tab: "komponenten", entry: first },
    );
  }, [entry, patch]);

  const categories = [...catalog.categories].sort((a, b) => a.order - b.order);
  const entries = catalog.lexicon.flatMap((e) => {
    const type = deviceOf(e.id, catalog);
    return type ? [{ ...e, type }] : [];
  });
  const byId = (id: string) => entries.find((e) => e.id === id);
  const needle = q.trim().toLowerCase();
  const has = (...xs: string[]) => xs.join(" ").toLowerCase().includes(needle);
  const hits = entries.filter((e) =>
    has(e.type.name, e.type.abbr, e.short, e.purpose, e.model ?? ""),
  );
  const glossary = catalog.glossary.filter((g) => has(g.term, g.text));
  const list = hits.filter((e) => cat === "all" || e.type.category === cat);
  const sel = byId(entry ?? "") ?? byId(DEFAULT_ENTRY) ?? entries[0];
  const [section, action = ""] = (entry ?? "").split("/");
  const showActions = section === "aktion";
  const dotOf = (id: string) => DOT[id] ?? "var(--lex-muted)";
  const tabs = (
    <div className="tiv-lex__tabs">
      <a href={LEXICON_HASH} aria-current={showActions ? undefined : "page"}>
        Komponenten
      </a>
      <a href={ACTION_HASH} aria-current={showActions ? "page" : undefined}>
        Aktionen
      </a>
    </div>
  );
  const selCat = categories.find((c) => c.id === sel?.type.category);

  const navItem = (id: string, label: string, count: number, dot: string) => (
    <button
      key={id}
      type="button"
      className="tiv-lex__nav"
      aria-current={cat === id || undefined}
      onClick={() => {
        setCat(id);
      }}
    >
      <span className="tiv-lex__navlabel">
        <LexiconDot color={dot} />
        {label}
      </span>
      <span className="tiv-lex__count">{count}</span>
    </button>
  );

  const tile = (e: (typeof entries)[number]) => (
    <button
      key={e.id}
      type="button"
      className="tiv-lex__item"
      aria-current={e.id === sel?.id || undefined}
      onClick={(event) => {
        pick(e.id);
        revealDetail(event.currentTarget);
      }}
    >
      <span className="tiv-lex__itemhead">
        <span className="tiv-lex__abbr">{e.type.abbr}</span>
        <strong>{e.type.name}</strong>
      </span>
      <span className="tiv-lex__short">{e.short}</span>
    </button>
  );

  return (
    <main ref={ref} tabIndex={-1} className="tiv-lex">
      <div className="tiv-lex__hero">
        <div className="tiv-lex__blob tiv-lex__blob--a" aria-hidden />
        <div className="tiv-lex__blob tiv-lex__blob--b" aria-hidden />
        <div className="tiv-lex__herobody">
          <div className="tiv-lex__intro">
            <div className="tiv-lex__kicker">
              <span className="tiv-lex__badge" aria-hidden>
                TI
              </span>
              <span>eHealth · Telematikinfrastruktur</span>
            </div>
            <h2>TI-Lexikon</h2>
            <p>
              Alle {entries.length} Komponenten der Telematikinfrastruktur: was
              sie tun, wo sie stehen, womit sie verbunden sind und was
              typischerweise schiefgeht. Und was jede Aktion auf dem Canvas
              braucht.
            </p>
          </div>
          <div className="tiv-lex__search">
            <label htmlFor="lexsuche">Begriff suchen</label>
            <div>
              <Search size={18} aria-hidden />
              <input
                id="lexsuche"
                type="search"
                value={q}
                placeholder={
                  showActions
                    ? "E-Rezept, KIM, Notfalldaten …"
                    : "Konnektor, SMC-B, KIM …"
                }
                onChange={(e) => {
                  setQ(e.target.value);
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {showActions ? (
        <LexiconActions
          catalog={catalog}
          entry={action}
          query={q}
          tabs={tabs}
          dotOf={dotOf}
          canPin={canPin}
        />
      ) : (
        <div className="tiv-lex__layout">
          <nav aria-label="Kategorien" className="tiv-lex__cats">
            {tabs}
            <span className="tiv-lex__label tiv-lex__label--nav">
              Kategorien
            </span>
            {navItem(
              "all",
              "Alle Komponenten",
              hits.length,
              "var(--lex-muted)",
            )}
            {categories.map((c) =>
              navItem(
                c.id,
                c.name,
                hits.filter((e) => e.type.category === c.id).length,
                DOT[c.id] ?? c.color,
              ),
            )}
            {navItem(
              GLOSSARY,
              "Abkürzungsglossar",
              glossary.length,
              "var(--lex-text)",
            )}
            <div className="tiv-lex__terms">
              <span className="tiv-lex__label">Zwei Begriffe vorab</span>
              <div>
                <strong>Zugang</strong>
                <span>
                  Das Gerät, das eine Einrichtung mit der TI verbindet:
                  Konnektor oder TI-Gateway.
                </span>
              </div>
              <div>
                <strong>Zentrales Netz</strong>
                <span>
                  Das geschlossene Netz, in dem die Dienste der TI stehen.
                  Hinein kommt eine Einrichtung nur über ihren Zugang.
                </span>
              </div>
            </div>
          </nav>

          <div className="tiv-lex__main">
            {cat === GLOSSARY ? (
              <section className="tiv-lex__glossary">
                <div className="tiv-lex__glosshead">
                  <h3>Abkürzungsglossar</h3>
                  <span>{glossary.length} Einträge</span>
                </div>
                <div className="tiv-lex__scroll">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">Abkürzung</th>
                        <th scope="col">Bedeutung</th>
                      </tr>
                    </thead>
                    <tbody>
                      {glossary.map((g) => (
                        <tr key={g.term}>
                          <td>{g.term}</td>
                          <td>{g.text}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ) : (
              <div className="tiv-lex__entries">
                <section aria-label="Begriffe" className="tiv-lex__list">
                  <div className="tiv-lex__listhead">
                    <h3>
                      {cat === "all"
                        ? "Alle Komponenten"
                        : categories.find((c) => c.id === cat)?.name}
                    </h3>
                    <span>{list.length} Begriffe</span>
                  </div>
                  {cat === "all" ? (
                    categories.map((c) => {
                      const own = list.filter((e) => e.type.category === c.id);
                      return (
                        own.length > 0 && (
                          <LexiconGroup
                            key={c.id}
                            title={c.name}
                            color={DOT[c.id] ?? c.color}
                            count={own.length}
                          >
                            {own.map(tile)}
                          </LexiconGroup>
                        )
                      );
                    })
                  ) : (
                    <div className="tiv-lex__grid">{list.map(tile)}</div>
                  )}
                  {list.length === 0 && (
                    <div className="tiv-lex__empty">
                      Kein Begriff passt zu „{q}“.
                    </div>
                  )}
                </section>

                {sel && (
                  <LexiconEntry
                    key={sel.id}
                    entry={sel}
                    catalog={catalog}
                    category={selCat?.name}
                    color={dotOf(selCat?.id ?? "")}
                    nameOf={(id) => byId(id)?.type.name ?? id}
                    onPick={(id) => {
                      setCat("all");
                      pick(id);
                    }}
                  />
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
