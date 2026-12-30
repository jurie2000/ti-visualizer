import { Check, Compass, Minus, X } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import { taskDone, type GuideTask } from "../engine/guideChecks";
import "../panels/tutorial.css";
import {
  openTopology,
  useCatalog,
  useMarkPlayed,
  useScenario,
  useTopology,
  useUi,
} from "../store";
import { Button } from "../ui/Button";
import "./guide.css";

/** Ziel des Fokus, wenn der bediente Knopf mit dem Wechsel verschwindet (D10). */
const FOCUS = {
  open: ".tiv-guide .tiv-tutorial__icon",
  mini: ".tiv-guide-mini",
  closed: '.tiv-rail [aria-label="Begleitkarte"]',
};

/**
 * Begleitkarte zum Preset (#363) im Aussehen der Tutorial-Karte. Steht in der
 * Fläche von React Flow, damit sie den Player darunter nicht verdeckt.
 */
export function GuideCard() {
  const state = useUi((s) => s.guide);
  const catalog = useCatalog((s) => s.catalog);
  const topology = useTopology((s) => s.topology);
  const played = useUi((s) => s.played);
  // Beide Karten stehen an derselben Stelle
  const covered = useScenario((s) => s.open);
  useMarkPlayed();

  const guide = catalog.guides.find((g) => g.preset === state?.preset);
  const preset = catalog.presets.find((p) => p.id === state?.preset);
  const now = useMemo(
    () =>
      guide
        ? [...guide.tasks, ...guide.faults].flatMap((t, i) =>
            taskDone(t, { topology, catalog, played }) ? [i] : [],
          )
        : [],
    [guide, topology, catalog, played],
  );
  useEffect(() => {
    useUi.getState().tickGuide(now);
  }, [now]);

  const view = state?.view;
  const shown = useRef(view);
  useEffect(() => {
    if (view && shown.current && shown.current !== view)
      document.querySelector<HTMLElement>(FOCUS[view])?.focus();
    shown.current = view;
  }, [view]);

  if (!state || !guide || !preset || view === "closed" || covered) return null;
  const { setGuideView, select } = useUi.getState();
  const total = guide.tasks.length + guide.faults.length;
  const progress = `${String(state.done.length)} von ${String(total)} erledigt`;

  if (view === "mini")
    return (
      <button
        type="button"
        className="tiv-tutorial-mini tiv-guide-mini nopan"
        onClick={() => {
          setGuideView("open");
        }}
      >
        <Compass aria-hidden="true" />
        Begleitkarte · {progress}
      </button>
    );

  const list = (title: string, tasks: GuideTask[], offset: number) => (
    <>
      <h3>{title}</h3>
      <ul>
        {tasks.map((t, i) => {
          const done = state.done.includes(offset + i);
          return (
            <li key={t.text} className="tiv-tutorial__task" data-done={done}>
              <span className="tiv-tutorial__check" aria-hidden="true">
                {done && <Check />}
              </span>
              <span>
                {done && <strong>Erledigt: </strong>}
                {t.text}
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );

  return (
    <section
      className="tiv-tutorial tiv-guide nopan nowheel"
      aria-label="Begleitkarte"
    >
      <div className="tiv-tutorial__head">
        <p className="tiv-tutorial__kicker" aria-live="polite">
          Begleitkarte · {progress}
        </p>
        <button
          type="button"
          className="tiv-tutorial__icon"
          aria-label="Begleitkarte einklappen"
          onClick={() => {
            setGuideView("mini");
          }}
        >
          <Minus aria-hidden="true" />
        </button>
        <button
          type="button"
          className="tiv-tutorial__icon"
          aria-label="Begleitkarte schließen"
          onClick={() => {
            setGuideView("closed");
          }}
        >
          <X aria-hidden="true" />
        </button>
      </div>
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Safari scrollt den Text sonst nicht per Tastatur */}
      <div className="tiv-tutorial__body" tabIndex={0}>
        <h2>{preset.topology.name}</h2>
        <h3>Im Mittelpunkt</h3>
        <p>{guide.focus}</p>
        {list("Ausprobieren", guide.tasks, 0)}
        {list("Fehler zeigen", guide.faults, guide.tasks.length)}
      </div>
      <div className="tiv-tutorial__nav">
        <Button
          onClick={() => {
            // Gelöschte Geräte lassen sich nicht mehr zeigen
            const ids = guide.devices.filter((d) =>
              topology.nodes.some((n) => n.id === d),
            );
            select({ kind: "multi", ids });
          }}
        >
          Geräte zeigen
        </Button>
        <Button
          onClick={() => {
            openTopology(preset.topology, preset.id);
          }}
        >
          Neu beginnen
        </Button>
      </div>
    </section>
  );
}
