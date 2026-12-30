import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { availableActions } from "../engine/actions";
import { chapterPlace, chapterTitle, noLanding } from "../engine/scenario";
import { Field } from "../panels/ZoneForm";
import type { Chapter, Scenario } from "../schema";
import {
  simLocked,
  useCatalog,
  useScenario,
  useSim,
  useTopology,
  useUi,
} from "../store";
import { Button } from "../ui/Button";
import { useToast } from "../ui/Toast";
import { NODE_SIZE } from "./deviceStyle";
import { currentName } from "./useScenarioRun";

const PATIENT = [
  ["rettungswagen", "Rettungswagen"],
  ["hubschrauber", "Hubschrauber"],
  ["zufuss", "Zu Fuß"],
  ["heimweg", "Nach Hause"],
] as const;

/** Szenario zusammenstellen (S-4). Jede Änderung ist ein eigener Rückgängig-Schritt. */
export function ScenarioEditor({
  scenario,
  onDone,
}: {
  scenario: Scenario;
  onDone: () => void;
}) {
  const topology = useTopology((s) => s.topology);
  const catalog = useCatalog((s) => s.catalog);
  const locked = useSim((s) => simLocked(s.sim));
  const selection = useUi((s) => s.selection);
  const [openId, setOpenId] = useState<string>();
  const [actionId, setActionId] = useState<string>();
  const toast = useToast();
  const { chapters } = scenario;

  const places = useMemo(
    () =>
      topology.nodes.flatMap((n) => {
        const actions = availableActions(n, topology, catalog);
        const at = chapterPlace(
          { id: "", kind: "aktion", node: n.id },
          topology,
          currentName,
          NODE_SIZE,
        );
        return actions.length > 0 ? [{ id: n.id, at, actions }] : [];
      }),
    [topology, catalog],
  );
  const grounded = useMemo(
    () => noLanding(topology, catalog, NODE_SIZE),
    [topology, catalog],
  );
  // Auf der Fläche gewählt ist auch hier gewählt
  const place =
    selection?.kind === "node"
      ? places.find((p) => p.id === selection.id)
      : undefined;
  const action =
    place?.actions.find((a) => a.id === actionId) ?? place?.actions[0];

  // Nach dem Hinzufügen und dem Wählen ist die Auswahl des nächsten Schritts im Bild
  const end = useRef<HTMLDivElement>(null);
  const added = chapters.at(-1)?.id === openId ? openId : undefined;
  const placeId = place?.id;
  useEffect(() => {
    if (added !== undefined || placeId !== undefined)
      end.current?.scrollIntoView({ block: "nearest" });
  }, [added, placeId]);

  const save = (patch: Partial<Scenario>) => {
    const r = useTopology.getState().saveScenario({ ...scenario, ...patch });
    if (!r.ok) toast.show(r.reason, "error");
    return r;
  };
  const change = (id: string, patch: Partial<Chapter>) =>
    save({
      chapters: chapters.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    });
  const add = (chapter: Omit<Chapter, "id">) => {
    const id = crypto.randomUUID();
    const open = chapters.findIndex((c) => c.id === openId);
    const r = save({
      chapters: chapters.toSpliced(open < 0 ? chapters.length : open + 1, 0, {
        ...chapter,
        id,
      }),
    });
    if (r.ok) setOpenId(id);
  };
  const move = (i: number, by: number) => {
    const next = [...chapters];
    next.splice(i + by, 0, ...next.splice(i, 1));
    save({ chapters: next });
  };

  return (
    <>
      <div className="tiv-tutorial__body">
        <fieldset className="tiv-scenario__edit" disabled={locked}>
          <legend className="tiv-sr-only">Szenario bearbeiten</legend>
          <Field
            id="scenario-name"
            label="Name"
            stored={scenario.name}
            onCommit={(name) => save({ name })}
          />
          <ol className="tiv-scenario__list">
            {chapters.map((c, i) => {
              const open = c.id === openId;
              const title = chapterTitle(c, catalog);
              const at = chapterPlace(c, topology, currentName, NODE_SIZE);
              return (
                <li key={c.id}>
                  <div className="tiv-scenario__row">
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => {
                        setOpenId(open ? undefined : c.id);
                      }}
                    >
                      <span className="tiv-scenario__no" aria-hidden="true">
                        {i + 1}
                      </span>
                      <span>
                        <strong>{title}</strong>
                        {at && <small>{at}</small>}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="tiv-tutorial__icon"
                      aria-label={`${title} nach oben`}
                      disabled={i === 0}
                      onClick={() => {
                        move(i, -1);
                      }}
                    >
                      <ArrowUp aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="tiv-tutorial__icon"
                      aria-label={`${title} nach unten`}
                      disabled={i === chapters.length - 1}
                      onClick={() => {
                        move(i, 1);
                      }}
                    >
                      <ArrowDown aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="tiv-tutorial__icon"
                      aria-label={`${title} entfernen`}
                      onClick={() => {
                        save({ chapters: chapters.filter((x) => x !== c) });
                      }}
                    >
                      <Trash2 aria-hidden="true" />
                    </button>
                  </div>
                  {open && (
                    <div className="tiv-scenario__open">
                      <Field
                        id="chapter-text"
                        label="Was passiert?"
                        stored={c.text ?? ""}
                        hint="Steht beim Abspielen in der Karte."
                        multiline
                        onCommit={(text) => change(c.id, { text })}
                      />
                      {c.kind === "aktion" && (
                        <div className="tiv-config__field">
                          <label>
                            <input
                              type="checkbox"
                              checked={c.along ?? false}
                              onChange={(e) => {
                                change(c.id, { along: e.target.checked });
                              }}
                            />
                            Patient geht mit
                          </label>
                        </div>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          <h3>Kapitel hinzufügen</h3>
          <p className="tiv-config__hint">
            {chapters.some((c) => c.id === openId)
              ? "Es kommt hinter das geöffnete Kapitel."
              : "Es kommt ans Ende."}
          </p>
          <div className="tiv-scenario__add">
            {PATIENT.map(([kind, label]) => (
              <Button
                key={kind}
                disabled={kind === "hubschrauber" && !!grounded}
                aria-describedby={
                  kind === "hubschrauber" && grounded ? "no-landing" : undefined
                }
                onClick={() => {
                  add({ kind });
                }}
              >
                {label}
              </Button>
            ))}
          </div>
          {grounded && (
            <p id="no-landing" className="tiv-config__hint">
              {grounded}
            </p>
          )}
          <div className="tiv-config__field">
            <label htmlFor="chapter-node">Arbeitsplatz</label>
            <select
              id="chapter-node"
              value={place?.id ?? ""}
              onChange={(e) => {
                useUi.getState().select({ kind: "node", id: e.target.value });
              }}
            >
              <option value="" disabled>
                Hier oder auf der Fläche wählen
              </option>
              {places.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.at}
                </option>
              ))}
            </select>
          </div>
          {place && action && (
            <>
              <div className="tiv-config__field">
                <label htmlFor="chapter-action">Aktion</label>
                <select
                  id="chapter-action"
                  value={action.id}
                  onChange={(e) => {
                    setActionId(e.target.value);
                  }}
                >
                  {place.actions.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                      {!a.enabled && " (zurzeit nicht möglich)"}
                    </option>
                  ))}
                </select>
                {!action.enabled && (
                  <p className="tiv-config__hint">
                    {action.disabledReason} Das Szenario hält hier an.
                  </p>
                )}
              </div>
              <Button
                variant="primary"
                className="tiv-scenario__action"
                onClick={() => {
                  add({
                    kind: "aktion",
                    node: place.id,
                    action: action.id,
                    along: true,
                  });
                }}
              >
                Aktion hinzufügen
              </Button>
            </>
          )}
          <div ref={end} />
        </fieldset>
      </div>
      <div className="tiv-tutorial__nav">
        <Button variant="primary" onClick={onDone}>
          Fertig
        </Button>
        <span className="tiv-tutorial__spacer" />
        <Button
          disabled={locked}
          onClick={() => {
            useTopology.getState().removeScenario(scenario.id);
            useScenario.getState().choose(undefined);
            onDone();
            toast.show(
              `„${scenario.name}“ gelöscht. Strg+Z holt es zurück.`,
              "done",
            );
          }}
        >
          <Trash2 size={14} aria-hidden="true" />
          Löschen
        </Button>
      </div>
    </>
  );
}
