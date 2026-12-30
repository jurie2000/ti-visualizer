import { useEffect, useRef, useState, type RefObject } from "react";

type Point = { x: number; y: number };

/** So lange liegt der Finger still, bis auch senkrechtes Ziehen das Gerät bewegt statt zu scrollen. */
const HOLD_MS = 250;
const SLOP = 8;

const point = ({ touches: [t] }: TouchEvent): Point | undefined =>
  t && { x: t.clientX, y: t.clientY };

/**
 * Ziehen aus der Palette mit dem Finger (M-14), Safari startet HTML5-Ziehen dort nicht verlässlich.
 * Liefert die Lage des Fingers, solange gezogen wird. `onDrop` nur über der Fläche.
 */
export function useTouchDrag(
  ref: RefObject<HTMLElement | null>,
  onDrop: (at: Point) => void,
) {
  const [at, setAt] = useState<Point>();
  const drop = useRef(onDrop);
  useEffect(() => {
    drop.current = onDrop;
  });

  // React meldet `touchmove` passiv an, dann ließe sich das Scrollen nicht verhindern
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const panel = el.closest("aside");
    let start: Point | undefined;
    let held = false;
    let last: Point | undefined;
    let timer = 0;

    const end = () => {
      window.clearTimeout(timer);
      start = last = undefined;
      held = false;
      el.draggable = true;
      panel?.removeAttribute("data-away");
      setAt(undefined);
    };
    const onStart = (e: TouchEvent) => {
      if (e.touches.length > 1) {
        end();
        return;
      }
      start = point(e);
      // Sonst bricht das Ziehen des Browsers nach langem Halten die Geste ab
      el.draggable = false;
      timer = window.setTimeout(() => {
        held = true;
        setAt(start);
      }, HOLD_MS);
    };
    const onMove = (e: TouchEvent) => {
      const p = point(e);
      if (!start || !p) return;
      const dx = Math.abs(p.x - start.x);
      const dy = Math.abs(p.y - start.y);
      if (!last) {
        if (Math.max(dx, dy) < SLOP) {
          if (held) e.preventDefault();
          return;
        }
        // Schräg ist schon Ziehen, und ohne Bildlauf gibt es nichts zu scrollen
        const scrolls = [panel, el.closest(".tiv-card__body")].some(
          (box) => box && box.scrollHeight > box.clientHeight,
        );
        if (!held && scrolls && dy > 2 * dx) {
          end();
          return;
        }
        window.clearTimeout(timer);
      }
      e.preventDefault();
      last = p;
      const r = panel?.getBoundingClientRect();
      if (r && (p.x < r.left || p.x > r.right || p.y < r.top || p.y > r.bottom))
        panel?.setAttribute("data-away", "");
      setAt(p);
    };
    const onEnd = (e: TouchEvent) => {
      const p = last;
      // Vor `end`: Das Panel ist noch ausgeblendet und verdeckt die Fläche nicht
      const over =
        p && document.elementFromPoint(p.x, p.y)?.closest(".react-flow");
      if (p) e.preventDefault(); // kein Klick, der ein zweites Gerät einfügt
      end();
      if (p && over) drop.current(p);
    };
    const onMenu = (e: Event) => {
      if (start) e.preventDefault();
    };

    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: false });
    el.addEventListener("touchend", onEnd);
    el.addEventListener("touchcancel", end);
    el.addEventListener("contextmenu", onMenu);
    return () => {
      end();
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", end);
      el.removeEventListener("contextmenu", onMenu);
    };
  }, [ref]);

  return at;
}
