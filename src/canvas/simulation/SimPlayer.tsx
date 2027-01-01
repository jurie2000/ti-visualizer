import { Check, Pause, Play, SkipBack, SkipForward, X } from "lucide-react";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { problemText } from "../../engine/flow/bindFlow";
import { TEMPO_MAX, TEMPO_MIN } from "../../engine/flow/player";
import {
  simLocked,
  useCatalog,
  useScenario,
  useSim,
  useTopology,
  haltAt,
} from "../../store";
import { Button } from "../../ui/Button";
import { deviceName } from "../../engine/network/names";
import { SourceRefs } from "../../ui/SourceRefs";
import { useSimRun } from "./useSimRun";

/**
 * Player für die Simulation (FR-9, FR-10). Hervorhebung und Sperre setzt die
 * Canvas anhand von `useSim`.
 */
export function SimPlayer() {
  const { sim, steps, name, nodeId, send, close } = useSim();
  const topology = useTopology((s) => s.topology);
  const catalog = useCatalog((s) => s.catalog);
  const ref = useRef<HTMLDivElement>(null);
  const locked = simLocked(sim);
  useSimRun();

  useEffect(() => {
    // Ein Szenario startet Abläufe von selbst, der Fokus bleibt auf seiner Karte
    if (steps.length > 0 && !useScenario.getState().run) ref.current?.focus();
  }, [steps]);

  const nameOf = (id: string) => deviceName(topology, catalog, id);
  const closePlayer = () => {
    close();
    document
      .querySelector<HTMLElement>(
        `.react-flow__node[data-id="${CSS.escape(nodeId)}"], [data-sim-return="${CSS.escape(nodeId)}"]`,
      )
      ?.focus();
  };
  const toggle = () => {
    send(sim.status === "running" ? "pause" : "resume");
  };
  const onKeyDown = (e: KeyboardEvent) => {
    // Leertaste auf einem Knopf löst den Knopf aus, nicht den Player
    const own = e.target === e.currentTarget;
    if (e.key === "Escape") {
      if (locked) send("cancel");
      else closePlayer();
    } else if (e.key === "ArrowRight") send("next");
    else if (e.key === "ArrowLeft") send("prev");
    else if (e.key === " " && own && locked) toggle();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  const step = steps[sim.step];
  const halt = haltAt(steps);
  const halted = halt !== undefined && sim.step >= halt;
  const failed = step?.problem?.kind === "ausgefallen";
  // Zustand steht als Text und Icon im Badge, die Farbe kommt dazu (D10)
  const badge =
    sim.status === "done"
      ? { tone: "ok", Icon: Check, text: "Abgeschlossen" }
      : sim.status === "cancelled"
        ? { tone: "error", Icon: X, text: "Abgebrochen" }
        : failed
          ? { tone: "error", Icon: X, text: "Gestört" }
          : sim.status === "paused"
            ? { tone: "warn", Icon: Pause, text: "Pausiert" }
            : { tone: "warn", Icon: Play, text: "Läuft" };
  const progress =
    sim.status === "done"
      ? `Alle ${String(steps.length)} Schritte abgeschlossen`
      : sim.status === "cancelled"
        ? `Abgebrochen bei Schritt ${String(sim.step + 1)}`
        : `Schritt ${String(Math.min(sim.step + 1, steps.length))} von ${String(steps.length)}`;
  const problem = step ? problemText(step, nameOf) : "";

  return (
    // Tastenkürzel des Players (Space, Pfeile, Esc): Container nimmt den Fokus (D10)
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <div
      ref={ref}
      hidden={sim.status === "idle"}
      role="group"
      aria-label={`Simulation: ${name}`}
      tabIndex={-1}
      className="tiv-sim nodrag nopan"
      onKeyDown={onKeyDown}
    >
      <div className="tiv-sim__title">
        <span className={`tiv-sim__badge is-${badge.tone}`}>
          <badge.Icon size={14} aria-hidden="true" />
          {badge.text}
        </span>
        <span className="tiv-sim__name">{name}</span>
        <span className="tiv-sim__progress">{progress}</span>
      </div>
      <ol className="tiv-sim__steps" aria-label="Schritte">
        {steps.map((s, i) => {
          const done = sim.status === "done";
          const current = i === sim.step && !done;
          const state =
            !done && i > sim.step
              ? "offen"
              : current && sim.status === "cancelled"
                ? "abgebrochen"
                : s.problem
                  ? "gestört"
                  : current
                    ? "aktuell"
                    : "erledigt";
          const isError = state === "gestört" || state === "abgebrochen";
          const Icon = isError ? X : state === "erledigt" ? Check : null;
          return (
            <li
              key={i}
              className={`tiv-sim__step is-${isError ? "error" : state}`}
              aria-current={current ? "step" : undefined}
            >
              <button
                type="button"
                className="tiv-sim__dot"
                aria-label={`Zu Schritt ${String(i + 1)}`}
                disabled={
                  sim.status === "cancelled" || (halt !== undefined && i > halt)
                }
                onClick={() => {
                  send({ goto: i });
                }}
              >
                {Icon ? <Icon size={16} aria-hidden="true" /> : i + 1}
              </button>
              <span className="tiv-sim__step-label" title={s.label}>
                {i + 1} {s.label}
              </span>
              <span className="tiv-sr-only">{state}</span>
            </li>
          );
        })}
      </ol>
      <div className="tiv-sim__body">
        <div className="tiv-sim__controls">
          <Button
            className="tiv-sim__round"
            aria-label="Zurück"
            onClick={() => {
              send("prev");
            }}
            disabled={sim.status === "cancelled"}
          >
            <SkipBack size={17} aria-hidden="true" />
          </Button>
          <Button
            variant="primary"
            className="tiv-sim__round is-play"
            aria-label={sim.status === "running" ? "Pause" : "Weiter abspielen"}
            onClick={toggle}
            disabled={!locked}
          >
            {sim.status === "running" ? (
              <Pause size={20} aria-hidden="true" />
            ) : (
              <Play size={20} aria-hidden="true" />
            )}
          </Button>
          <Button
            className="tiv-sim__round"
            aria-label="Schritt"
            onClick={() => {
              send("next");
            }}
            disabled={!locked || halted}
          >
            <SkipForward size={17} aria-hidden="true" />
          </Button>
          <label className="tiv-sim__tempo">
            Tempo
            <input
              type="range"
              min={TEMPO_MIN}
              max={TEMPO_MAX}
              step={0.1}
              value={sim.tempo}
              aria-valuetext={`${String(sim.tempo)}×`}
              onChange={(e) => {
                send({ tempo: Number(e.target.value) });
              }}
            />
          </label>
          <Button
            className="tiv-sim__end"
            onClick={() => {
              if (locked) send("cancel");
              else closePlayer();
            }}
          >
            <X size={16} aria-hidden="true" />
            {locked ? "Abbrechen" : "Schließen"}
            <kbd aria-hidden="true">Esc</kbd>
          </Button>
        </div>
        <div className="tiv-sim__info">
          <div aria-live="polite" aria-atomic="true" className="tiv-sim__text">
            {sim.status === "cancelled" ? (
              "Simulation abgebrochen."
            ) : step ? (
              <>
                <strong>{step.label}</strong>: {step.text}
                {problem && ` ${problem}`}
                {sim.status === "done" && " Ablauf beendet."}
                {step.tech && (
                  <span className="tiv-sim__tech">Technik: {step.tech}</span>
                )}
              </>
            ) : null}
          </div>
          {step?.refs && sim.status !== "cancelled" && (
            <SourceRefs refs={step.refs} sources={catalog.sources} />
          )}
        </div>
      </div>
    </div>
  );
}
