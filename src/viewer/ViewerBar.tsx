import {
  List,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useScenarioRun } from "../learn/useScenarioRun";
import { useSimRun } from "../canvas/simulation/useSimRun";
import { chapterTitle, showcases } from "../engine/flow/scenario";
import { problemText } from "../engine/flow/bindFlow";
import {
  defaultView,
  useCatalog,
  useScenario,
  useSim,
  useTopology,
  useUi,
  wayMs,
  type Start,
  currentName,
} from "../store";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { SpaceSwitch } from "../ui/SpaceSwitch";

/** Länger steht im Plan kein Weg eines Szenarios an, dort ist dabei nichts zu sehen. */
const PLAN_WAY_MS = 2000;

/** Leiste der Ansicht (H-3): Ablauf wählen, starten, anhalten, weiter, 2D oder 3D. */
export function ViewerBar({ first }: { first: Start | undefined }) {
  useSimRun();
  useScenarioRun();
  const topology = useTopology((s) => s.topology);
  const catalog = useCatalog((s) => s.catalog);
  const { sim, steps, name, travel, send } = useSim();
  const { run, next, toggleWay } = useScenario();
  const flows = useMemo(
    () => showcases(topology, catalog),
    [topology, catalog],
  );
  const scenarios = topology.scenarios ?? [];
  const nameOf = (start: Start) =>
    "scenario" in start
      ? scenarios.find((s) => s.id === start.scenario)?.name
      : flows.find((f) => f.action === start.action)?.name;
  const [chosen, setChosen] = useState(first);
  const space = useUi((s) => s.view.space);
  const [list, setList] = useState(false);
  /** Lief der Ablauf beim Öffnen der Liste, geht er danach weiter. */
  const waiting = useRef(false);
  /** Angehalten einen Schritt weiter: er läuft einmal und hält wieder an. */
  const [single, setSingle] = useState(false);
  const start =
    chosen && nameOf(chosen) ? chosen : defaultView(topology, flows).start;

  const play = (what: Start) => {
    setChosen(what);
    setList(false);
    setSingle(false);
    const scenario = useScenario.getState();
    if ("scenario" in what) {
      scenario.choose(what.scenario);
      scenario.start(
        scenarios.find((s) => s.id === what.scenario)?.chapters ?? [],
      );
      return;
    }
    const flow =
      flows.find((f) => f.action === what.action && f.node === what.node) ??
      flows.find((f) => f.action === what.action);
    if (!flow) return;
    scenario.stop();
    useUi.getState().startAction({
      nodeId: flow.node,
      actionId: flow.action,
      ...(flow.terminal && { terminal: flow.terminal }),
    });
  };

  const step = steps[sim.step];
  const active = run !== undefined || sim.status !== "idle";
  const ended = run ? run.phase === "ende" : sim.status === "done";
  const chapter = run?.chapters[run.at];
  const playing = active && !ended ? start : undefined;
  const current =
    playing && ("scenario" in playing ? playing.scenario : playing.action);
  const moving =
    run?.phase === "weg" ? run.since !== undefined : sim.status === "running";
  const problem = !ended && step?.problem && problemText(step, currentName);
  const [at, total] = run
    ? [run.at, run.chapters.length]
    : [sim.step, steps.length];
  /** Anteil des laufenden Abschnitts, beim Weg ins Kapitel ist noch nichts gespielt. */
  const part = !run ? 1 : run.phase === "aktion" ? sim.step + 1 : 0;
  const parts = run?.phase === "aktion" ? steps.length : 1;
  const flowName = chapter ? chapterTitle(chapter, catalog) : name;
  const stepText = `Schritt ${String(sim.step + 1)} von ${String(steps.length)}`;
  const chapterText = `Kapitel ${String(at + 1)} von ${String(total)}`;
  const title = ended
    ? "Fertig"
    : run?.phase === "weg"
      ? flowName
      : run?.phase === "halt"
        ? "Hier geht es nicht weiter"
        : (step?.label ?? name);

  useEffect(() => {
    if (space || run?.phase !== "weg" || run.since === undefined) return;
    const short = wayMs(run) - PLAN_WAY_MS;
    if (run.elapsed < short)
      useScenario.setState({ run: { ...run, elapsed: short } });
  }, [space, run]);

  useEffect(() => {
    if (!single || sim.status !== "running") return;
    // Ohne Paket gibt es keine Laufzeit, der Schritt soll trotzdem zu sehen sein
    const t = setTimeout(
      () => {
        setSingle(false);
        send("pause");
      },
      Math.max(travel, 1200),
    );
    return () => {
      clearTimeout(t);
    };
  }, [single, sim, travel, send]);

  const toggle = () => {
    setSingle(false);
    if (ended) {
      if (start) play(start);
    } else if (run?.phase === "halt") next();
    else if (run?.phase === "weg") toggleWay();
    else send(moving ? "pause" : "resume");
  };
  const stepOnce = (to: "next" | "prev") => {
    const paused = sim.status === "paused";
    send(to);
    if (!paused) return;
    send("resume");
    setSingle(true);
  };
  const forward = () => {
    if (ended) return;
    if (run?.phase === "halt") next();
    else if (run?.phase === "weg")
      // Der Weg gilt als gegangen, das Kapitel beginnt sofort
      useScenario.setState({
        run: { ...run, elapsed: wayMs(run), since: performance.now() },
      });
    else stepOnce("next");
  };
  const atStart = run ? run.at === 0 && run.phase === "weg" : sim.step === 0;
  const back = () => {
    if (atStart) return;
    if (run && (run.phase !== "aktion" || sim.step === 0))
      useScenario
        .getState()
        .start(
          run.chapters,
          Math.max(run.at - (run.phase === "weg" ? 1 : 0), 0),
        );
    else stepOnce("prev");
  };

  // Tasten wie im Player des Editors; Knöpfe und Fenster behalten ihre eigenen
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      const at = e.target as Element;
      if (at.closest("dialog, input, [popover]")) return;
      if (e.key === "ArrowRight") forward();
      else if (e.key === "ArrowLeft") back();
      else if (e.key === " " && !at.closest("button")) toggle();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  });

  return (
    <div className="tiv-viewer__bar" data-active={active}>
      {active ? (
        <>
          <div className="tiv-viewer__now" aria-live="polite">
            <p className="tiv-viewer__where">
              <span>
                {!run
                  ? name
                  : run.phase === "weg"
                    ? chapterText
                    : `Kapitel ${String(at + 1)} · ${flowName}`}
              </span>
              {(!run || run.phase === "aktion") && <span> · {stepText}</span>}
            </p>
            <p className="tiv-viewer__step">{title}</p>
            {(run?.phase === "halt" || problem) && (
              <p>{run?.reason ?? problem}</p>
            )}
          </div>
          <div
            className="tiv-viewer__dots"
            role="img"
            aria-label={
              !run
                ? stepText
                : run.phase === "aktion"
                  ? `${chapterText}, ${stepText}`
                  : chapterText
            }
          >
            {Array.from({ length: total }, (_, i) => (
              <span key={i}>
                <span
                  style={{
                    width: `${String(ended || i < at ? 100 : i === at ? (part / parts) * 100 : 0)}%`,
                  }}
                />
              </span>
            ))}
          </div>
        </>
      ) : start ? (
        <Button
          variant="primary"
          className="tiv-viewer__start"
          onClick={() => {
            play(start);
          }}
        >
          <Play size={22} aria-hidden="true" />
          Abspielen: {nameOf(start)}
        </Button>
      ) : (
        <p className="tiv-viewer__none">
          In diesem Projekt ist noch kein Ablauf möglich.
        </p>
      )}
      <div className="tiv-viewer__row">
        {start && (
          <Button
            className="tiv-viewer__list"
            aria-label="Alle Abläufe"
            onClick={() => {
              waiting.current = active && moving && !ended;
              if (waiting.current) toggle();
              setList(true);
            }}
          >
            <List size={22} aria-hidden="true" />
            {!active && "Alle Abläufe"}
          </Button>
        )}
        {active && (
          <div className="tiv-viewer__controls">
            <Button
              className="tiv-viewer__round"
              aria-label="Schritt zurück"
              disabled={atStart}
              onClick={back}
            >
              <SkipBack size={22} aria-hidden="true" />
            </Button>
            <Button
              // Der Startknopf ist weg, der Fokus bleibt in der Leiste
              ref={focus}
              variant="primary"
              className="tiv-viewer__round is-play"
              aria-label={ended ? "Nochmal" : moving ? "Pause" : "Abspielen"}
              onClick={toggle}
            >
              {ended ? (
                <RotateCcw size={24} aria-hidden="true" />
              ) : moving ? (
                <Pause size={24} aria-hidden="true" />
              ) : (
                <Play size={24} aria-hidden="true" />
              )}
            </Button>
            <Button
              className="tiv-viewer__round"
              aria-label="Nächster Schritt"
              disabled={ended}
              onClick={forward}
            >
              <SkipForward size={22} aria-hidden="true" />
            </Button>
          </div>
        )}
        <SpaceSwitch
          space={space}
          onChange={(space) => {
            useUi.getState().setView({ space });
          }}
        />
      </div>
      <Dialog
        open={list}
        title="Abläufe"
        onClose={() => {
          setList(false);
          if (waiting.current) toggle();
        }}
      >
        {scenarios.length > 0 && (
          <Flows
            title="Szenario"
            rows={scenarios.map((s) => ({
              key: s.id,
              name: s.name,
              start: { scenario: s.id },
            }))}
            current={current}
            onPlay={play}
          />
        )}
        {[...new Set(flows.map((f) => f.category))].map((topic) => (
          <Flows
            key={topic}
            title={topic}
            rows={flows
              .filter((f) => f.category === topic)
              .map((f) => ({
                key: f.action,
                name: f.name,
                start: { node: f.node, action: f.action },
              }))}
            current={current}
            onPlay={play}
          />
        ))}
      </Dialog>
    </div>
  );
}

const focus = (el: HTMLButtonElement | null) => {
  el?.focus();
};

function Flows({
  title,
  rows,
  current,
  onPlay,
}: {
  title: string;
  rows: { key: string; name: string; start: Start }[];
  /** Szenario oder Aktion, die gerade läuft. */
  current: string | undefined;
  onPlay: (start: Start) => void;
}) {
  return (
    <section className="tiv-viewer__flows">
      <h3>{title}</h3>
      <ul>
        {rows.map(({ key, name, start }) => (
          <li key={key}>
            <button
              type="button"
              aria-current={key === current || undefined}
              onClick={() => {
                onPlay(start);
              }}
            >
              <span aria-hidden="true">
                <Play size={16} />
              </span>
              {name}
              {key === current && <em>läuft gerade</em>}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
