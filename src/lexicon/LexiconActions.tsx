import { Crosshair, Pin } from "lucide-react";
import { useMemo, type ReactNode } from "react";
import { compareAction, type Comparison } from "../engine/flow/compare";
import type { Catalog } from "../schema";
import { useLexicon, useTopology, useUi } from "../store";
import { softwareOn } from "../engine/network/software";
import { houseName } from "../engine/plan/houses";
import { NODE_SIZE } from "../engine/plan/sizes";
import { Button } from "../ui/Button";
import { ExampleDiagram } from "./ExampleDiagram";
import { ACTION_HASH } from "../ui/lexiconHash";
import { deviceName, shortName } from "../engine/network/names";
import { LexiconGroup } from "./LexiconGroup";
import { LexiconNeeds } from "./LexiconNeeds";
import { LexiconSources } from "./LexiconSources";
import { revealDetail } from "./revealDetail";

const DEFAULT_ACTION = "erezept-ausstellen";

/** Aktionen im Lexikon (#502): was jede auf dem Canvas braucht, mit Beispielaufbau. */
export function LexiconActions({
  catalog,
  entry,
  query,
  tabs,
  dotOf,
  canPin,
}: {
  catalog: Catalog;
  entry: string;
  query: string;
  tabs: ReactNode;
  dotOf: (category: string) => string;
  canPin: boolean;
}) {
  const cat = useLexicon((s) => s.actionCat);
  const setCat = (actionCat: string | undefined) => {
    useLexicon.getState().patch({ actionCat });
  };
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
              {canPin && <PinButton action={sel.id} />}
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
              <LexiconNeeds
                catalog={catalog}
                action={sel}
                example={example}
                own={own}
              />
              <LexiconSources ids={sel.source} catalog={catalog} />
            </article>
          )}
        </div>
      </div>
    </div>
  );
}

/** Pinnt die Aktion neben den Canvas, eine zur Zeit (M-22). */
function PinButton({ action }: { action: string }) {
  const pinned = useLexicon((s) => s.pinned === action);
  return (
    <Button
      className={`tiv-lex__pin${pinned ? "" : " tiv-btn--primary"}`}
      onClick={() => {
        const { patch } = useLexicon.getState();
        if (pinned) patch({ pinned: "" });
        else {
          patch({ pinned: action, mini: false });
          location.hash = "";
        }
      }}
    >
      <Pin size={16} aria-hidden="true" />
      {pinned ? "Angepinnt · wieder lösen" : "Im Canvas anpinnen"}
    </Button>
  );
}

/** Ergebnis des Abgleichs mit dem eigenen Aufbau (#504). */
function Verdict({ catalog, own }: { catalog: Catalog; own: Comparison }) {
  const { state, trigger, offers } = own;
  const topology = useTopology((s) => s.topology);
  const at = trigger && deviceName(topology, catalog, trigger.id);
  // Bei mehreren Geräten je eines mit seinem Grund, sonst bleibt ein Fehler am anderen Gerät unsichtbar (#671)
  const each = !state?.enabled && offers.length > 1;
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
        ? `Die Aktion startet an: ${at ?? ""}.${state.outage ? ` Sie läuft bis zum Ausfall: ${state.outage}.` : ""}`
        : each
          ? `Keines der ${String(offers.length)} Geräte kann die Aktion gerade starten.`
          : (state?.disabledReason ??
            "Es gibt kein Gerät, das diese Aktion anbietet.")}
      {each && (
        <ul className="tiv-lex__devices">
          {offers.map((o) => (
            <DeviceReason key={o.node.id} catalog={catalog} offer={o} />
          ))}
        </ul>
      )}
    </div>
  );
}

/** Ein Gerät mit seinem Grund und dem Sprung in den Plan (#671). */
function DeviceReason({
  catalog,
  offer: { node, state },
}: {
  catalog: Catalog;
  offer: Comparison["offers"][number];
}) {
  const topology = useTopology((s) => s.topology);
  const house = houseName(node.id, topology, NODE_SIZE);
  const software = softwareOn(topology, node.id, catalog)[0]?.node;
  const mailMissing = state.disabledReason?.startsWith("Keine KIM-Nachricht");
  return (
    <li>
      <b>
        {[shortName(topology, catalog, node.id), house]
          .filter(Boolean)
          .join(" · ")}
      </b>
      <Button
        onClick={() => {
          useUi.getState().select({ kind: "node", id: node.id });
          location.hash = "";
        }}
      >
        <Crosshair size={15} aria-hidden="true" />
        Im Plan zeigen
      </Button>
      <span>
        {state.disabledReason}
        {mailMissing && software && (
          <small>{`Sende zuerst eine Nachricht an ${shortName(topology, catalog, software.id)}.`}</small>
        )}
      </span>
    </li>
  );
}
