import { Minus, Pin, X } from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { availableActions, type ActionState } from "../engine/flow/actions";
import { useCatalog, useLexicon, useTopology } from "../store";
import { CardAction } from "./CardAction";

const unpin = () => {
  useLexicon.getState().patch({ pinned: "" });
  document.querySelector<HTMLElement>(".tiv-header [data-lexicon]")?.focus();
};

/** Die angepinnte Aktion neben der Arbeitsfläche (M-22). */
export function LexiconCard() {
  const { pinned, mini, patch } = useLexicon();
  const catalog = useCatalog((s) => s.catalog);
  const topology = useTopology((s) => s.topology);
  const ref = useRef<HTMLElement>(null);
  const action = catalog.actions.find((a) => a.id === pinned);
  const open = action !== undefined && !mini;
  const offers = useMemo(() => {
    const list: [string, ActionState][] = [];
    if (!open) return list;
    for (const n of topology.nodes)
      for (const a of availableActions(n, topology, catalog))
        if (a.enabled && a.id === pinned) list.push([n.id, a]);
    return list;
  }, [open, pinned, topology, catalog]);

  // Die Spitze zeigt auf den Knopf „Lexikon“
  const [tip, setTip] = useState<number>();
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const button = document.querySelector(".tiv-header [data-lexicon]");
      const card = ref.current;
      const parent = card?.offsetParent?.getBoundingClientRect();
      const b = button?.getBoundingClientRect();
      // Ohne Transform gemessen: Die Karte wächst beim Öffnen noch
      const x =
        card && parent && b
          ? b.left + b.width / 2 - parent.left - card.offsetLeft
          : -1;
      setTip(x > 16 && x < (card?.offsetWidth ?? 0) - 16 ? x : undefined);
    };
    place();
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("resize", place);
    };
  }, [open]);

  if (!action) return null;
  if (mini)
    return (
      <button
        type="button"
        className="tiv-lexcard-mini"
        onClick={() => {
          patch({ mini: false });
        }}
      >
        <Pin size={16} aria-hidden="true" />
        {action.name}
      </button>
    );

  return (
    <section
      ref={ref}
      className="tiv-lexcard"
      aria-label="Angepinnte Aktion"
      style={
        tip === undefined
          ? undefined
          : { transformOrigin: `${String(tip)}px 0` }
      }
    >
      {tip !== undefined && (
        <span
          className="tiv-lexcard__tip"
          style={{ left: tip }}
          aria-hidden="true"
        />
      )}
      <div className="tiv-lexcard__head">
        <p>
          <Pin size={16} aria-hidden="true" />
          Angepinnt
        </p>
        <button
          type="button"
          aria-label="Aktion einklappen"
          onClick={() => {
            patch({ mini: true });
          }}
        >
          <Minus size={18} aria-hidden="true" />
        </button>
        <button type="button" aria-label="Aktion lösen" onClick={unpin}>
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Safari scrollt den Text sonst nicht per Tastatur */}
      <div className="tiv-lexcard__body" tabIndex={0}>
        <CardAction
          key={action.id}
          action={action}
          offers={offers}
          catalog={catalog}
        />
      </div>
    </section>
  );
}
