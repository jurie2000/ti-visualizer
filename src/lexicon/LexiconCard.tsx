import { BookOpen, Maximize2, Minus, X } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { availableActions, type ActionState } from "../engine/flow/actions";
import { deviceOf } from "../engine/network/devices";
import { useCatalog, useLexicon, useTopology } from "../store";
import { lexiconHref } from "../ui/lexiconHash";
import { CardAction } from "./CardAction";
import { CardList } from "./CardList";

const closeCard = () => {
  useLexicon.getState().patch({ view: "closed" });
  document.querySelector<HTMLElement>(".tiv-header [data-lexicon]")?.focus();
};

/** Lexikon über der Arbeitsfläche (#656), geöffnet vom Knopf „Lexikon“ der Kopfzeile. */
export function LexiconCard() {
  const { view, tab, entry, patch } = useLexicon();
  const catalog = useCatalog((s) => s.catalog);
  const topology = useTopology((s) => s.topology);
  const ref = useRef<HTMLElement>(null);
  const open = view === "open";
  const offers = useMemo(() => {
    const all = new Map<string, [string, ActionState][]>();
    if (!open) return all;
    for (const n of topology.nodes)
      for (const a of availableActions(n, topology, catalog))
        if (a.enabled) all.set(a.id, [...(all.get(a.id) ?? []), [n.id, a]]);
    return all;
  }, [open, topology, catalog]);

  // Die Spitze zeigt auf den Knopf, aus dem die Karte kommt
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
  useEffect(() => {
    const card = ref.current;
    if (!open || !card) return;
    card.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeCard();
    };
    card.addEventListener("keydown", onKey);
    return () => {
      card.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (view === "closed") return null;
  const action =
    tab === "aktion" ? catalog.actions.find((a) => a.id === entry) : undefined;
  const term =
    tab === "komponenten"
      ? catalog.lexicon.find((e) => e.id === entry)
      : undefined;
  const type = term && deviceOf(term.id, catalog);
  const title = action?.name ?? type?.name;

  if (view === "mini")
    return (
      <button
        type="button"
        className="tiv-lexcard-mini"
        onClick={() => {
          patch({ view: "open" });
        }}
      >
        <BookOpen size={16} aria-hidden="true" />
        {title ? `Lexikon · ${title}` : "Lexikon"}
      </button>
    );

  return (
    <section
      ref={ref}
      tabIndex={-1}
      className="tiv-lexcard"
      aria-label="Lexikon"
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
        {title && (
          <button
            type="button"
            className="tiv-lexcard__back"
            aria-label={tab === "aktion" ? "Alle Aktionen" : "Alle Komponenten"}
            title={tab === "aktion" ? "Alle Aktionen" : "Alle Komponenten"}
            onClick={() => {
              patch({ entry: "" });
              ref.current?.focus();
            }}
          >
            <BookOpen size={18} aria-hidden="true" />
          </button>
        )}
        <p>Lexikon</p>
        <a
          href={lexiconHref(tab, entry)}
          aria-label="Als ganze Seite öffnen"
          title="Als ganze Seite öffnen"
        >
          <Maximize2 size={16} aria-hidden="true" />
        </a>
        <button
          type="button"
          aria-label="Lexikon einklappen"
          onClick={() => {
            patch({ view: "mini" });
          }}
        >
          <Minus size={18} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Lexikon schließen"
          onClick={closeCard}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Safari scrollt den Text sonst nicht per Tastatur */}
      <div className="tiv-lexcard__body" tabIndex={0}>
        {action ? (
          <CardAction
            key={action.id}
            action={action}
            offers={offers.get(action.id) ?? []}
            catalog={catalog}
          />
        ) : term && type ? (
          <>
            <h2>{type.name}</h2>
            <p>{term.short}</p>
            <h3>Wozu</h3>
            <p>{term.purpose}</p>
            <h3>Wo / Wer</h3>
            <p>{term.where}</p>
            <h3>Verbunden mit</h3>
            <p>{term.connected}</p>
            <h3>Typische Störung</h3>
            <p>{term.fault}</p>
            {term.model && (
              <>
                <h3>Im Modell vereinfacht</h3>
                <p>{term.model}</p>
              </>
            )}
            <h3>Nicht verwechseln mit</h3>
            <p>{term.confusion}</p>
          </>
        ) : (
          <CardList catalog={catalog} ready={new Set(offers.keys())} />
        )}
      </div>
    </section>
  );
}
