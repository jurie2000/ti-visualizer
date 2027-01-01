import { X } from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useIntro } from "../store";
import { Button } from "../ui/Button";
import { isNarrow } from "../ui/narrow";
import { around, boxes, holes, place, type Box } from "./geometry";
import { LABELS, STEPS, type Side, type Step } from "./steps";
import "./intro.css";

/** Rechtecke je Ziel, laufend nachgemessen: Leisten klappen mit Übergang aus. */
function useBoxes(targets: string[][]) {
  const [found, setFound] = useState<Box[][]>([]);
  const key = JSON.stringify(targets);
  useLayoutEffect(() => {
    let frame = 0;
    let last = "";
    const measure = () => {
      const next = (JSON.parse(key) as string[][]).map(boxes);
      const now = JSON.stringify(next);
      if (now !== last) setFound(next);
      last = now;
      frame = requestAnimationFrame(measure);
    };
    measure();
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [key]);
  return found;
}

function Shade({ cut }: { cut: Box[] }) {
  return (
    <>
      <div className="tiv-intro__shade" style={{ clipPath: holes(cut) }} />
      {cut.map((b, i) => (
        <div
          key={i}
          className="tiv-intro__ring"
          style={{ left: b.x, top: b.y, width: b.w, height: b.h }}
        />
      ))}
    </>
  );
}

/** Misst sich selbst und stellt sich neben das Ziel. */
function Bubble({
  target,
  side,
  drop,
  className,
  children,
}: {
  target: Box | undefined;
  side: Side;
  drop?: number | undefined;
  className: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const sizes = new ResizeObserver(() => {
      setSize({ w: el.offsetWidth, h: el.offsetHeight });
    });
    sizes.observe(el);
    return () => {
      sizes.disconnect();
    };
  }, []);
  const at = place(target, size, side, drop);
  // Spitze zur Mitte des Ziels
  const tail: CSSProperties | undefined =
    target &&
    at.side &&
    ({
      "--tail-x": `${String(target.x + target.w / 2 - at.x)}px`,
      "--tail-y": `${String(target.y + target.h / 2 - at.y)}px`,
    } as CSSProperties);
  return (
    <div
      ref={ref}
      className={className}
      data-side={drop ? undefined : at.side}
      style={{ left: at.x, top: at.y, ...tail }}
    >
      {children}
    </div>
  );
}

const close = () => {
  useIntro.getState().open(undefined);
};

/** Einführung Schritt für Schritt (M-24). */
function Tour({ welcome }: { welcome: boolean }) {
  // Was es in dieser Ansicht nicht gibt, fällt weg; Leisten sind noch eingeklappt
  const [steps] = useState<Step[]>(() =>
    STEPS.filter((s) =>
      s.targets.some((t) => t === "canvas" || document.querySelector(t)),
    ),
  );
  const [index, setIndex] = useState(welcome ? -1 : 0);
  const step = steps[index];
  const [found = []] = useBoxes([step?.targets ?? []]);
  const next = useRef<HTMLButtonElement>(null);
  const menu = step?.targets.includes("#tiv-help") ?? false;
  useEffect(() => {
    useIntro.setState({ rail: step?.rail });
    next.current?.focus();
  }, [step]);
  useEffect(() => {
    if (!menu) return;
    const help = document.getElementById("tiv-help");
    help?.showPopover();
    return () => {
      help?.hidePopover();
    };
  }, [menu]);

  const go = (to: number) => {
    if (to >= steps.length) close();
    else setIndex(Math.max(0, to));
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (index < 0) return;
      if (e.key === "ArrowRight") go(index + 1);
      else if (e.key === "ArrowLeft") go(index - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  });
  return (
    <>
      <Shade cut={found} />
      {step ? (
        <Bubble
          target={around(found)}
          side={step.side}
          className="tiv-intro__bubble"
        >
          <div className="tiv-intro__head">
            <span>
              {index + 1} von {steps.length}
            </span>
            <Button aria-label="Einführung schließen" onClick={close}>
              <X size={16} aria-hidden="true" />
            </Button>
          </div>
          <div aria-live="polite">
            <h2>{step.title}</h2>
            <p>{step.text}</p>
          </div>
          <div className="tiv-intro__nav">
            <Button
              disabled={index === 0}
              onClick={() => {
                go(index - 1);
              }}
            >
              Zurück
            </Button>
            <button
              ref={next}
              type="button"
              className="tiv-btn tiv-btn--primary"
              onClick={() => {
                go(index + 1);
              }}
            >
              {index === steps.length - 1 ? "Fertig" : "Weiter"}
            </button>
          </div>
        </Bubble>
      ) : (
        <div className="tiv-intro__welcome">
          <h2>Willkommen beim TI Visualizer</h2>
          <p>
            In {steps.length} kurzen Schritten siehst du, welches Element was
            macht.
          </p>
          <div className="tiv-intro__nav">
            <Button
              onClick={() => {
                useIntro.getState().open("hint");
              }}
            >
              Überspringen
            </Button>
            <button
              ref={next}
              type="button"
              className="tiv-btn tiv-btn--primary"
              onClick={() => {
                go(0);
              }}
            >
              Los geht’s
            </button>
          </div>
        </div>
      )}
    </>
  );
}

/** Alle Hinweise auf einmal (M-25), unter 1100 px als Liste. */
function Overview() {
  const found = useBoxes(LABELS.map((l) => l.targets));
  const narrow = isNarrow();
  return (
    <>
      <Shade cut={found.flat()} />
      {narrow ? (
        <ul className="tiv-intro__list">
          {LABELS.map((l) => (
            <li key={l.text}>{l.text}</li>
          ))}
        </ul>
      ) : (
        LABELS.map((l, i) => {
          const target = around(found[i] ?? []);
          return (
            target && (
              <div key={l.text}>
                {l.drop && (
                  <div
                    className="tiv-intro__line"
                    style={{
                      left: target.x + target.w / 2,
                      top: target.y + target.h,
                      height: l.drop + 18,
                    }}
                  />
                )}
                <Bubble
                  target={target}
                  side={l.side}
                  drop={l.drop}
                  className="tiv-intro__label"
                >
                  {l.text}
                </Bubble>
              </div>
            )
          );
        })
      )}
      <button
        type="button"
        className="tiv-btn tiv-btn--primary tiv-intro__done"
        onClick={close}
      >
        Schließen
      </button>
    </>
  );
}

/** Nach „Überspringen“: einmal zeigen, wo die Einführung steht. */
function Hint() {
  const [[help] = []] = useBoxes([[".tiv-help"]]);
  useEffect(() => {
    const t = window.setTimeout(close, 8000);
    return () => {
      window.clearTimeout(t);
    };
  }, []);
  return (
    <Bubble target={help} side="below" className="tiv-intro__hint">
      <p role="status">Die Einführung findest du jederzeit unter „Hilfe“.</p>
      <Button aria-label="Hinweis schließen" onClick={close}>
        <X size={16} aria-hidden="true" />
      </Button>
    </Bubble>
  );
}

export default function Intro() {
  const intro = useIntro((s) => s.intro);
  const ref = useRef<HTMLDialogElement>(null);
  const modal = intro !== undefined && intro !== "hint";
  // Layout-Effekt: sonst nimmt showModal den Schritten den Fokus wieder weg
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!modal || !dialog) return;
    const opener = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, [modal]);
  // Verlässt die App die Fläche, verschwindet auch die ausgeklappte Leiste
  useEffect(
    () => () => {
      useIntro.setState({ rail: undefined });
    },
    [],
  );
  if (intro === "hint") return <Hint />;
  if (!modal) return null;
  const cancel = () => {
    useIntro.getState().open(intro === "welcome" ? "hint" : undefined);
  };
  return (
    <dialog
      ref={ref}
      className="tiv-intro"
      aria-label={intro === "overview" ? "Hilfe-Übersicht" : "Einführung"}
      onKeyDown={(e) => {
        const toggle =
          intro === "overview" && e.ctrlKey && e.key.toLowerCase() === "h";
        if (e.key !== "Escape" && !toggle) return;
        e.preventDefault();
        cancel();
      }}
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
    >
      {intro === "overview" ? (
        <Overview />
      ) : (
        <Tour welcome={intro === "welcome"} />
      )}
    </dialog>
  );
}
