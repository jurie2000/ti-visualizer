import {
  Pin,
  PinOff,
  Play,
  Shapes,
  SlidersHorizontal,
  type LucideIcon,
} from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent as ReactDragEvent,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import {
  simLocked,
  useIntro,
  useScenario,
  useSettings,
  useSim,
  useUi,
} from "../store";

export interface RailItem {
  /** Name unter dem Symbol, zugleich Schlüssel des Menüs. */
  label: string;
  icon: LucideIcon;
  /** Farbe des Symbols; der Name steht zusätzlich darunter, Farbe allein trägt nichts. */
  color?: string | undefined;
  /** Öffnet statt eines Menüs ein eigenes Fenster (M-2). */
  onClick?: () => void;
}

interface Props {
  side: "left" | "right";
  /** Schlüssel in `pinnedPanels`. */
  id: "palette" | "actions" | "detail";
  label: string;
  /** Menü der Überlagerung unter 1100 px (T-703), dort gibt es keine Schiene. */
  overlay: string | undefined;
  /** Das erste Menü zeigt die Auswahl auf der Fläche. */
  rail: [RailItem, ...RailItem[]];
  /** Ändert sich der Wert (neue Auswahl), öffnet das erste Menü. */
  autoOpen?: unknown;
  /** Bleibt offen, solange etwas daraus Geöffnetes läuft (Dialog „Karte stecken“). */
  hold?: boolean | undefined;
  /** Die eingeklappte Insel klappt nicht aus (R-20). */
  locked?: boolean;
  /** Inhalt des Menüs mit diesem Namen. */
  children: (menu: string, close: () => void) => ReactNode;
}

export const OPEN_MS = 150;
const CLOSE_MS = 280;
/** Der Finger kann eine Leiste nicht verlassen, sie klappt nach dieser Zeit ohne Berührung ein (M-20). */
const TOUCH_CLOSE_MS = 3000;
/** Eingeklappt ist jede Leiste nur eine kleine Insel (M-20). */
const ISLANDS: Record<Props["id"], { name: string; icon: LucideIcon }> = {
  palette: { name: "Komponenten", icon: Shapes },
  actions: { name: "Aktionen", icon: Play },
  detail: { name: "Auswahl und Ansicht", icon: SlidersHorizontal },
};
/** So weit reichen „Zone zeichnen“ und darunter der Knopf mit den Befunden herab, samt Abstand. */
const TOP_BAR = 52;
const BADGE = 112;

/** Maustaste gedrückt (Ziehen, Verbinden, Aufziehen): dann öffnet nichts. */
export function usePressed() {
  const pressed = useRef(false);
  useEffect(() => {
    const down = () => {
      pressed.current = true;
    };
    const up = () => {
      pressed.current = false;
    };
    window.addEventListener("pointerdown", down, true);
    for (const t of ["pointerup", "pointercancel", "dragend", "drop"])
      window.addEventListener(t, up, true);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      for (const t of ["pointerup", "pointercancel", "dragend", "drop"])
        window.removeEventListener(t, up, true);
    };
  }, []);
  return pressed;
}

/**
 * Seitenleiste (T-711, FR-22, M-1): Insel mit Symbolen, jedes öffnet per Klick sein
 * Menü als Karte daneben (M-15). Von selbst öffnet nur eine neue Auswahl. Angeheftet bleibt
 * das Panel offen (`pinnedPanels`). Eingeklappt sind die Leisten kleine Inseln (M-20).
 */
export function SidePanel({
  side,
  id,
  label,
  overlay,
  rail,
  autoOpen,
  hold,
  locked = false,
  children,
}: Props) {
  const pinned = useSettings((s) => s.pinnedPanels.includes(id));
  const first = rail[0].label;
  // Auch eine Auswahl oder ein Knopf auf der Fläche öffnet das Menü
  const [{ menu, shown, viaRail }, setState] = useState({
    menu: first,
    shown: false,
    viaRail: true,
  });
  // Ein daraus gezogenes Gerät hat das Panel verlassen: die Fläche darunter ist frei (#442)
  const [away, setAway] = useState(false);
  const sideRef = useRef<HTMLDivElement>(null);
  const island = ISLANDS[id];
  const [wide, setWide] = useState(false);
  const wideTimer = useRef(0);
  const islandRef = useRef<HTMLButtonElement>(null);
  const asideRef = useRef<HTMLElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const pressed = usePressed();
  const pending = useRef(0);
  const names = useRef<string[]>([]);
  useEffect(() => {
    names.current = rail.map((r) => r.label);
  }, [rail]);

  const hideMenu = () => {
    setState((s) => ({ ...s, shown: false }));
  };
  const close = () => {
    setState((s) => ({ ...s, shown: false }));
    window.clearTimeout(wideTimer.current);
    setWide(false);
  };
  const widen = (to: boolean, ms: number) => {
    window.clearTimeout(wideTimer.current);
    wideTimer.current = window.setTimeout(() => {
      setWide(to);
    }, ms);
  };
  useEffect(
    () => () => {
      window.clearTimeout(wideTimer.current);
    },
    [],
  );

  // Neue Auswahl: ihr Menü öffnet und bleibt, bis sie endet (#181)
  useEffect(() => {
    const t = (pending.current = window.setTimeout(
      () => {
        setState((s) =>
          autoOpen != null
            ? {
                menu: first,
                shown: s.shown || !pressed.current,
                viaRail: false,
              }
            : s.menu === first
              ? { ...s, shown: false }
              : s,
        );
      },
      autoOpen != null ? OPEN_MS : CLOSE_MS,
    ));
    return () => {
      window.clearTimeout(t);
    };
  }, [autoOpen, first, pressed]);

  // Wie weit die Karte zu den Leisten oben hinaufreicht (M-19)
  useEffect(() => {
    const box = sideRef.current;
    const card = asideRef.current;
    if (!box || !card) return;
    const sizes = new ResizeObserver(() => {
      const top = card.offsetTop;
      if (top >= BADGE) delete box.dataset["reach"];
      else box.dataset["reach"] = top < TOP_BAR ? "top" : "badge";
    });
    sizes.observe(box);
    sizes.observe(card);
    return () => {
      sizes.disconnect();
    };
  }, []);

  // Klick auf die Fläche oder die 3D-Szene fährt das Panel ein
  useEffect(() => {
    const down = (e: PointerEvent) => {
      if ((e.target as Element).closest(".react-flow__pane, .tiv-space canvas"))
        close();
    };
    document.addEventListener("pointerdown", down);
    return () => {
      document.removeEventListener("pointerdown", down);
    };
  }, []);

  // „Zone zeichnen“ klappt dort auf, wo rechts die Karte liegt. Erst beim Klick, sonst rutscht der Knopf unter der Maus weg
  useEffect(() => {
    if (side !== "right") return;
    const click = (e: globalThis.MouseEvent) => {
      if ((e.target as Element).closest(".tiv-drawbar__title")) close();
    };
    document.addEventListener("click", click);
    return () => {
      document.removeEventListener("click", click);
    };
  }, [side]);

  // Der Ablauf der Simulation liegt unter dem Panel, sein Ende wäre verdeckt (#446)
  useEffect(() => {
    const offSim = useSim.subscribe((s, prev) => {
      if (simLocked(s.sim) && !simLocked(prev.sim)) close();
    });
    // Ein Szenario zeigt schon vor der ersten Aktion Wege auf der Fläche (S-2)
    const offScenario = useScenario.subscribe(({ run }, prev) => {
      if (run && !prev.run) close();
    });
    // Ein Knopf auf der Fläche öffnet ein Menü dieser Leiste (M-18)
    const offMenu = useUi.subscribe(({ menu }, prev) => {
      if (!menu || menu === prev.menu || !names.current.includes(menu.name))
        return;
      window.clearTimeout(pending.current);
      flushSync(() => {
        setState({ menu: menu.name, shown: true, viaRail: false });
      });
      asideRef.current?.focus();
    });
    // Beim Verbinden liegt das Zielgerät oft unter dem Panel (M-9)
    const offConnect = useUi.subscribe((s, prev) => {
      if (s.connectPort && !prev.connectPort) close();
    });
    return () => {
      offSim();
      offScenario();
      offConnect();
      offMenu();
    };
  }, []);

  const togglePin = () => {
    const set = useSettings.getState().set;
    const cur = useSettings.getState().pinnedPanels;
    set({
      pinnedPanels: cur.includes(id)
        ? cur.filter((p) => p !== id)
        : [...cur, id],
    });
    close();
  };

  const open = pinned || (shown && !away) || !!hold;
  // Die Einführung zeigt die Leiste ausgeklappt (M-24)
  const toured = useIntro((s) => s.rail === side);
  // Rechts neben einer angehefteten Karte oder dem Dialog „Karte stecken“ bliebe sonst zu wenig Fläche
  const besideMenu = viaRail && !hold && (side === "left" || !pinned);
  const expanded =
    !locked && (toured || (open && besideMenu) || (wide && !away));

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || e.defaultPrevented || pinned) return;
    if (shown && !expanded) {
      hideMenu();
      islandRef.current?.focus();
    } else if (shown) {
      // Nur das Menü schließt, die Leiste mit dem Fokus bleibt
      setWide(true);
      railRef.current
        ?.querySelector<HTMLElement>('[aria-expanded="true"]')
        ?.focus();
      hideMenu();
    } else if (wide) {
      flushSync(close);
      islandRef.current?.focus();
    }
  };

  const hover = {
    onPointerEnter: (e: ReactPointerEvent) => {
      if (e.pointerType !== "touch" && !pressed.current && !locked)
        widen(true, OPEN_MS);
    },
    onPointerLeave: (e: ReactPointerEvent) => {
      if (e.pointerType !== "touch") widen(false, CLOSE_MS);
    },
  };
  const leave = {
    onPointerDown: (e: ReactPointerEvent) => {
      if (e.pointerType === "touch") widen(false, TOUCH_CLOSE_MS);
    },
    onBlur: (e: ReactFocusEvent) => {
      if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget))
        widen(false, CLOSE_MS);
    },
  };

  const onDragStart = (e: ReactDragEvent) => {
    const root = e.currentTarget;
    // `dragleave` nennt nicht in jedem Browser das nächste Element, `dragover` schon
    const over = (o: DragEvent) => {
      if (!root.contains(o.target as Node)) setAway(true);
    };
    window.addEventListener("dragover", over);
    window.addEventListener(
      "dragend",
      (end) => {
        window.removeEventListener("dragover", over);
        // Abgelegt: das neue Gerät kann dort liegen, wo das Panel war
        if (end.dataTransfer?.dropEffect === "copy") close();
        setAway(false);
      },
      { once: true },
    );
  };

  const button = (r: RailItem) => {
    const active = open && !r.onClick && menu === r.label;
    return (
      <button
        key={r.label}
        type="button"
        className="tiv-rail__btn"
        aria-label={r.label}
        aria-expanded={r.onClick ? undefined : active}
        style={r.color ? ({ "--cat": r.color } as CSSProperties) : undefined}
        onClick={() => {
          if (r.onClick) {
            r.onClick();
            return;
          }
          setWide(true);
          if (active && !pinned) {
            hideMenu();
            return;
          }
          // Der Klick gilt, auch wenn gerade eine Auswahl begonnen oder geendet hat
          window.clearTimeout(pending.current);
          // Erst sichtbar nimmt das Panel den Fokus an
          flushSync(() => {
            setState({ menu: r.label, shown: true, viaRail: true });
          });
          asideRef.current?.focus();
        }}
      >
        <r.icon size={20} aria-hidden="true" />
        <span>{r.label}</span>
      </button>
    );
  };
  const windows = rail.filter((r) => r.onClick);
  return (
    <div
      ref={sideRef}
      role="presentation"
      className={`tiv-side tiv-side--${side}`}
      data-panel={id}
      data-open={open}
      data-pinned={pinned}
      data-expanded={expanded}
      onKeyDown={onKeyDown}
      onDragStart={onDragStart}
      {...leave}
    >
      <button
        ref={islandRef}
        type="button"
        className="tiv-island"
        {...hover}
        aria-label={island.name}
        aria-expanded={expanded}
        disabled={locked}
        onClick={() => {
          // Erst sichtbar nimmt die Leiste den Fokus an
          flushSync(() => {
            setWide(true);
          });
          railRef.current?.querySelector("button")?.focus();
        }}
      >
        <island.icon size={26} aria-hidden="true" />
      </button>
      <div
        ref={railRef}
        className="tiv-rail"
        {...hover}
        role="group"
        aria-label={`${label}, Schiene`}
      >
        {rail.filter((r) => !r.onClick).map(button)}
        {windows.length > 0 && <hr />}
        {windows.map(button)}
      </div>
      <aside
        ref={asideRef}
        className={side === "left" ? "tiv-palette" : "tiv-detail"}
        aria-label={label}
        tabIndex={-1}
        data-open={overlay !== undefined}
      >
        <button
          type="button"
          className="tiv-side__pin"
          aria-pressed={pinned}
          aria-label={`${label} anheften`}
          title={pinned ? "Lösen" : "Anheften"}
          onClick={togglePin}
        >
          {pinned ? (
            <PinOff size={15} aria-hidden="true" />
          ) : (
            <Pin size={15} aria-hidden="true" />
          )}
        </button>
        {children(overlay ?? menu, close)}
      </aside>
    </div>
  );
}
