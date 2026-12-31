import {
  Check,
  Clapperboard,
  Pause,
  Pencil,
  Play,
  Plus,
  SkipForward,
  Square,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { chapterPlace, chapterTitle } from "../engine/scenario";
import "../panels/tutorial.css";
import {
  simLocked,
  useCatalog,
  useScenario,
  useSettings,
  useSim,
  useTopology,
  useUi,
} from "../store";
import { Button } from "../ui/Button";
import { useToast } from "../ui/Toast";
import { NODE_SIZE } from "./deviceStyle";
import "./guide.css";
import { ScenarioEditor } from "./ScenarioEditor";
import { currentName, useScenarioRun } from "./useScenarioRun";
import "./scenario.css";

/** Szenario-Karte (S-1 bis S-8) an der Stelle der Begleitkarte, geschlossen ihr Knopf. */
export function ScenarioCard() {
  useScenarioRun();
  const open = useScenario((s) => s.open);
  // In 3D steht der Knopf in der Leiste unten
  const offered = useSettings((s) => s.mode === "advanced");
  const space = useUi((s) => s.view.space);
  if (open) return <Card />;
  return offered && !space ? (
    <button
      type="button"
      className="tiv-tutorial-mini tiv-scenario-open nopan"
      onClick={() => {
        useScenario.getState().setOpen(true);
      }}
    >
      <Clapperboard aria-hidden="true" />
      Szenario
    </button>
  ) : null;
}

function Card() {
  const { id, run, setOpen, choose, start, next, toggleWay, stop } =
    useScenario();
  const topology = useTopology((s) => s.topology);
  const catalog = useCatalog((s) => s.catalog);
  const { sim, send } = useSim();
  const [editing, setEditing] = useState(false);
  const toast = useToast();
  const card = useRef<HTMLElement>(null);
  const all = topology.scenarios ?? [];
  const scenario = all.find((s) => s.id === id) ?? all[0];
  const chapters = run?.chapters ?? scenario?.chapters ?? [];

  useEffect(() => {
    card.current?.focus();
  }, []);
  const at = run?.at;
  const playing = simLocked(sim);
  useEffect(() => {
    // Mit dem Player wird die Karte niedriger, der Text soll im Bild bleiben
    card.current
      ?.querySelector("li:has([aria-current])")
      ?.scrollIntoView({ block: "nearest" });
  }, [at, playing]);

  const add = () => {
    const r = useTopology.getState().saveScenario({
      id: crypto.randomUUID(),
      name: "Neues Szenario",
      chapters: [],
    });
    if (!r.ok) {
      toast.show(r.reason, "error");
      return;
    }
    choose(r.id);
    setEditing(true);
  };
  const live = run && (run.phase === "weg" || run.phase === "aktion");
  const moving =
    run?.phase === "weg" ? run.since !== undefined : sim.status === "running";
  const pause = () => {
    if (run?.phase === "weg") toggleWay();
    else send(sim.status === "running" ? "pause" : "resume");
  };
  const status = !run
    ? "Szenario"
    : run.phase === "ende"
      ? "Szenario beendet"
      : `${scenario?.name ?? "Szenario"} · Kapitel ${String(run.at + 1)} von ${String(chapters.length)}${run.phase === "halt" ? " · angehalten" : ""}`;

  return (
    <section
      ref={card}
      tabIndex={-1}
      className="tiv-tutorial tiv-guide tiv-scenario nopan nowheel"
      aria-label="Szenario"
    >
      <div className="tiv-tutorial__head">
        <p className="tiv-tutorial__kicker" aria-live="polite">
          {status}
        </p>
        <button
          type="button"
          className="tiv-tutorial__icon"
          aria-label="Szenario schließen"
          onClick={() => {
            flushSync(() => {
              setOpen(false);
            });
            (
              document.querySelector<HTMLElement>(".tiv-scenario-open") ??
              document.querySelector<HTMLElement>(".tiv-space__scenario")
            )?.focus();
          }}
        >
          <X aria-hidden="true" />
        </button>
      </div>
      {editing && scenario ? (
        <ScenarioEditor
          key={scenario.id}
          scenario={scenario}
          onDone={() => {
            setEditing(false);
          }}
        />
      ) : (
        <>
          <div className="tiv-tutorial__body">
            {all.length > 1 && !run ? (
              <div className="tiv-config__field">
                <label htmlFor="scenario-choice">Szenario wählen</label>
                <select
                  id="scenario-choice"
                  value={scenario?.id}
                  onChange={(e) => {
                    choose(e.target.value);
                  }}
                >
                  {all.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : live ? null : (
              <h2>{scenario?.name ?? "Noch kein Szenario"}</h2>
            )}
            {live ? null : scenario ? (
              <p className="tiv-config__hint">
                Personen und Wege sind Erzählung. Ob eine Aktion gelingt,
                entscheiden die Regeln der TI.
              </p>
            ) : (
              <p>
                Ein Szenario reiht Aktionen zu einer Geschichte, zum Beispiel
                vom Rettungswagen bis zum Arztbrief. Es wird mit der Topologie
                gespeichert.
              </p>
            )}
            <ol className="tiv-scenario__list">
              {chapters.map((c, i) => {
                const now = at === i && run?.phase !== "ende";
                const done = at !== undefined && !now && i <= at;
                const place = chapterPlace(c, topology, currentName, NODE_SIZE);
                return (
                  <li key={c.id} data-done={done}>
                    <button
                      type="button"
                      aria-current={now ? "step" : undefined}
                      title="Ab hier abspielen"
                      onClick={() => {
                        start(chapters, i);
                      }}
                    >
                      <span className="tiv-scenario__no" aria-hidden="true">
                        {done ? <Check size={14} /> : i + 1}
                      </span>
                      <span>
                        <strong>{chapterTitle(c, catalog)}</strong>
                        {place && <small>{place}</small>}
                        {done && <span className="tiv-sr-only">erledigt</span>}
                      </span>
                    </button>
                    {now && (
                      <div aria-live="polite">
                        {c.text && <p>{c.text}</p>}
                        {run?.phase === "halt" && (
                          <p className="tiv-config__error">
                            Angehalten: {run.reason}
                          </p>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
            {scenario?.chapters.length === 0 && (
              <p>Dieses Szenario hat noch keine Kapitel.</p>
            )}
          </div>
          <div className="tiv-tutorial__nav">
            {live && (
              <Button variant="primary" onClick={pause}>
                {moving ? (
                  <Pause size={16} aria-hidden="true" />
                ) : (
                  <Play size={16} aria-hidden="true" />
                )}
                {moving ? "Pause" : "Weiter"}
              </Button>
            )}
            {run?.phase === "halt" && (
              <Button
                variant="primary"
                onClick={() => {
                  start(chapters, run.at);
                }}
              >
                <Play size={16} aria-hidden="true" />
                Wiederholen
              </Button>
            )}
            {run && run.phase !== "ende" ? (
              <>
                <Button onClick={next}>
                  <SkipForward size={16} aria-hidden="true" />
                  Nächstes
                </Button>
                <Button onClick={stop}>
                  <Square size={14} aria-hidden="true" />
                  Beenden
                </Button>
              </>
            ) : (
              <>
                {chapters.length > 0 && (
                  <Button
                    variant="primary"
                    onClick={() => {
                      start(chapters);
                    }}
                  >
                    <Play size={16} aria-hidden="true" />
                    {run ? "Nochmal" : "Abspielen"}
                  </Button>
                )}
                {scenario && (
                  <Button
                    onClick={() => {
                      stop();
                      setEditing(true);
                    }}
                    disabled={simLocked(sim)}
                  >
                    <Pencil size={14} aria-hidden="true" />
                    Bearbeiten
                  </Button>
                )}
                <Button onClick={add} disabled={simLocked(sim)}>
                  <Plus size={16} aria-hidden="true" />
                  {scenario ? "Neu" : "Neues Szenario"}
                </Button>
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}
