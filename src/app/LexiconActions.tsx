import { Fragment, useMemo, useState, type ReactNode } from "react";
import { describeEdge } from "../engine/edgeKind";
import { compareAction, type Comparison } from "../engine/compare";
import { exampleTopology, exampleTypes } from "../engine/examples";
import type { Catalog } from "../schema";
import { useTopology } from "../store";
import { ExampleDiagram } from "./ExampleDiagram";
import { ACTION_HASH, LEXICON_HASH } from "../ui/lexiconHash";
import { deviceName } from "../engine/names";
import { requirementsOf, type Option, type Requirement } from "./requirements";
import { LexiconGroup } from "./LexiconGroup";
import { revealDetail } from "./revealDetail";

const DEFAULT_ACTION = "erezept-ausstellen";

/** Name ohne Zusatz in Klammern. */
const shortName = (catalog: Catalog, id: string) =>
  catalog.deviceTypes.find((t) => t.id === id)?.name.replace(/ \(.*\)$/, "") ??
  id;

/** Aktionen im Lexikon (#502): was jede auf dem Canvas braucht, mit Beispielaufbau. */
export function LexiconActions({
  catalog,
  entry,
  query,
  tabs,
  dotOf,
}: {
  catalog: Catalog;
  entry: string;
  query: string;
  tabs: ReactNode;
  dotOf: (category: string) => string;
}) {
  const [cat, setCat] = useState<string>();
  const needle = query.trim().toLowerCase();
  const hits = catalog.actions.filter((a) =>
    `${a.name} ${a.category}`.toLowerCase().includes(needle),
  );
  const list = hits.filter((a) => !cat || a.category === cat);
  const sel =
    catalog.actions.find((a) => a.id === entry) ??
    catalog.actions.find((a) => a.id === DEFAULT_ACTION);
  const base = catalog.examples.find((x) => sel && x.actions.includes(sel.id));

  const topology = useTopology((s) => s.topology);
  // Ohne Geräte auf dem Canvas gibt es nichts zu vergleichen
  const own = useMemo(
    () =>
      sel && base && topology.nodes.length > 0
        ? compareAction(sel, base, topology, catalog)
        : undefined,
    [sel, base, topology, catalog],
  );
  const example = own?.example ?? base;

  const navItem = (label: string, value: string | undefined) => (
    <button
      key={label}
      type="button"
      className="tiv-lex__nav"
      aria-current={cat === value || undefined}
      onClick={() => {
        setCat(value);
      }}
    >
      {label}
      <span className="tiv-lex__count">
        {hits.filter((a) => !value || a.category === value).length}
      </span>
    </button>
  );

  const tile = (a: (typeof list)[number]) => (
    <button
      key={a.id}
      type="button"
      className="tiv-lex__item"
      aria-current={a.id === sel?.id || undefined}
      onClick={(event) => {
        location.hash = `${ACTION_HASH}/${a.id}`;
        revealDetail(event.currentTarget);
      }}
    >
      <span className="tiv-lex__itemhead">
        <strong>{a.name}</strong>
      </span>
    </button>
  );

  return (
    <div className="tiv-lex__layout">
      <nav aria-label="Kategorien" className="tiv-lex__cats">
        {tabs}
        <span className="tiv-lex__label tiv-lex__label--nav">Kategorien</span>
        {navItem("Alle Aktionen", undefined)}
        {[...new Set(catalog.actions.map((a) => a.category))].map((c) =>
          navItem(c, c),
        )}
      </nav>
      <div className="tiv-lex__main">
        <div className="tiv-lex__entries">
          <section
            aria-label="Aktionen"
            className="tiv-lex__list tiv-lex__list--actions"
          >
            <div className="tiv-lex__listhead">
              <h3>{cat ?? "Alle Aktionen"}</h3>
              <span>
                {list.length} {list.length === 1 ? "Aktion" : "Aktionen"}
              </span>
            </div>
            {cat ? (
              <div className="tiv-lex__grid">{list.map(tile)}</div>
            ) : (
              [...new Set(list.map((a) => a.category))].map((c) => {
                const own = list.filter((a) => a.category === c);
                return (
                  <LexiconGroup key={c} title={c} count={own.length}>
                    {own.map(tile)}
                  </LexiconGroup>
                );
              })
            )}
            {list.length === 0 && (
              <div className="tiv-lex__empty">
                Keine Aktion passt zu „{query}“.
              </div>
            )}
          </section>
          {sel && example && (
            <article
              key={sel.id}
              className="tiv-lex__detail tiv-lex__detail--action"
            >
              <div className="tiv-lex__title">
                <span className="tiv-lex__navlabel">
                  Aktion · {sel.category}
                </span>
                <h3>{sel.name}</h3>
                <p>Das brauchst du auf dem Canvas, damit die Aktion startet.</p>
              </div>
              {own && <Verdict catalog={catalog} own={own} />}
              <div className="tiv-lex__example">
                <h4>Beispielaufbau</h4>
                <ExampleDiagram
                  example={example}
                  catalog={catalog}
                  dotOf={dotOf}
                  {...(own && { own })}
                />
              </div>
              <Needs
                catalog={catalog}
                action={sel}
                example={example}
                own={own}
              />
              <div className="tiv-lex__sources">
                <span className="tiv-lex__label">Quelle</span>
                {sel.source.map((id) => {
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
            </article>
          )}
        </div>
      </div>
    </div>
  );
}

/** Ergebnis des Abgleichs mit dem eigenen Aufbau (#504). */
function Verdict({ catalog, own }: { catalog: Catalog; own: Comparison }) {
  const { state, trigger } = own;
  const topology = useTopology((s) => s.topology);
  const at = trigger && deviceName(topology, catalog, trigger.id);
  return (
    <div
      className="tiv-lex__verdict"
      data-ok={state?.enabled ? "" : undefined}
      role="status"
    >
      <strong>
        {state?.enabled
          ? "Dein Aufbau erfüllt alles."
          : "In deinem Aufbau fehlt noch etwas."}
      </strong>{" "}
      {state?.enabled
        ? `Die Aktion startet an: ${at ?? ""}.`
        : (state?.disabledReason ??
          "Es gibt kein Gerät, das diese Aktion anbietet.")}
    </div>
  );
}

/** Listen „Komponenten“ und „Verbindungen“ einer Aktion. */
function Needs({
  catalog,
  action,
  example,
  own,
}: {
  catalog: Catalog;
  action: Catalog["actions"][number];
  example: Catalog["examples"][number];
  own: Comparison | undefined;
}) {
  const topology = exampleTopology(example, catalog);
  const rows = requirementsOf(action);
  const named = new Set(
    rows.flatMap((r) => r.options.flatMap((o) => o.types ?? [])),
  );
  const between = exampleTypes(example).filter((t) => !named.has(t));

  const abbr = (id: string) =>
    catalog.deviceTypes.find((t) => t.id === id)?.abbr ?? id;

  const links = (o: Option) =>
    [
      ...(o.types ?? []).map((id) => ({
        id,
        href: `${LEXICON_HASH}/${id}`,
        name: shortName(catalog, id),
      })),
      ...(o.actions ?? []).map((id) => ({
        id,
        href: `${ACTION_HASH}/${id}`,
        name: catalog.actions.find((a) => a.id === id)?.name ?? id,
      })),
    ].map((l, i) => (
      <Fragment key={l.id}>
        {i > 0 && " oder "}
        <a href={l.href}>{l.name}</a>
      </Fragment>
    ));

  const mark = (ok: boolean, reason?: string) =>
    own && (
      <span className="tiv-lex__mark" data-ok={ok ? "" : undefined}>
        {ok ? "✓ vorhanden" : "✗ fehlt"}
        {reason && <small>{reason}</small>}
      </span>
    );
  const rowMark = (r: Requirement) => {
    if (!own) return undefined;
    // Ohne auslösendes Gerät ist keine Bedingung prüfbar, nur was ganz fehlt
    if (!own.trigger)
      return !r.expr ||
        r.options.some((o) => o.types?.some((t) => own.missingTypes.has(t)))
        ? mark(false)
        : undefined;
    const reason = r.expr && own.reasonFor(r.expr);
    return mark(!reason, reason);
  };

  return (
    <div className="tiv-lex__needs">
      <section aria-label="Komponenten">
        <h4>Komponenten</h4>
        <ul>
          {rows.map((r, i) => (
            <li key={i}>
              {r.options.map((o, j) => (
                <div key={j}>
                  {j > 0 && "oder "}
                  {links(o)}
                  {o.note && <small>{o.note}</small>}
                </div>
              ))}
              {rowMark(r)}
            </li>
          ))}
          {between.length > 0 && (
            <li>
              <div>
                Im Beispiel außerdem:{" "}
                {between.map((t) => shortName(catalog, t)).join(", ")}
              </div>
            </li>
          )}
        </ul>
      </section>
      <section aria-label="Verbindungen">
        <h4>Verbindungen im Beispiel</h4>
        <ol>
          {topology.edges.map((e, i) => {
            const { kind } = describeEdge(e, topology, catalog);
            const k = catalog.protocols.connectionKinds.find(
              (x) => x.id === kind,
            );
            return (
              <li key={e.id}>
                <div>
                  {e.ends.map((end) => abbr(end.node)).join(" – ")}
                  <small>
                    {k?.name}: {k?.meaning}
                  </small>
                  {mark(!own?.missingConnections.has(i))}
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
