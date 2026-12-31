import { Fragment } from "react";
import type { Comparison } from "../engine/flow/compare";
import { deviceOf } from "../engine/network/devices";
import { describeEdge } from "../engine/network/edgeKind";
import { exampleTopology, exampleTypes } from "../engine/flow/examples";
import type { Catalog } from "../schema";
import { ACTION_HASH, LEXICON_HASH } from "../ui/lexiconHash";
import { requirementsOf, type Option, type Requirement } from "./requirements";

/** Name ohne Zusatz in Klammern. */
const shortName = (catalog: Catalog, id: string) =>
  deviceOf(id, catalog)?.name.replace(/ \(.*\)$/, "") ?? id;

/** Listen „Komponenten“ und „Verbindungen“ einer Aktion. */
export function LexiconNeeds({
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

  const abbr = (id: string) => deviceOf(id, catalog)?.abbr ?? id;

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
