import {
  FileText,
  FolderOpen,
  HeartPulse,
  IdCard,
  LayoutGrid,
  Lock,
  Mail,
  MessageCircle,
  Pill,
  Play,
  Smartphone,
  X,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { SidePanel } from "../app/SidePanel";
import { NODE_SIZE } from "../canvas/deviceStyle";
import { useStartAction } from "../canvas/useStartAction";
import { ACTION_HASH } from "../app/lexiconHash";
import { availableActions, type ActionState } from "../engine/actions";
import { containedNodes } from "../engine/zones";
import {
  simLocked,
  useCatalog,
  useSettings,
  useSim,
  useTopology,
  useUi,
} from "../store";
import { ALL } from "./Palette";
import "./actions.css";

/** Symbole der Themen aus `actions.json`. */
const TOPIC_ICON: Record<string, LucideIcon> = {
  "Verordnung & Bescheinigung": FileText,
  "E-Rezept": Smartphone,
  "E-Rezept einlösen": Pill,
  KIM: Mail,
  ePA: FolderOpen,
  Versichertenstammdaten: IdCard,
  Notfalldaten: HeartPulse,
  "Medikationsplan (eMP)": Pill,
  "Mobil & CardLink": Smartphone,
  "TI-Messenger": MessageCircle,
};

/** Eine Aktion und je Gerät, an dem sie möglich ist, ihr Zustand dort. */
type Offer = ActionState & { at: Map<string, ActionState> };

const byTopic = (list: readonly ActionState[]) =>
  [...new Set(list.map((a) => a.category))].map(
    (topic) => [topic, list.filter((a) => a.category === topic)] as const,
  );

/** Leiste „Aktionen“ der 3D-Ansicht, dort, wo im Plan die Palette steht (R-20). */
export default function ActionsPanel({
  overlayOpen,
  onStarted,
}: {
  overlayOpen: boolean;
  onStarted: () => void;
}) {
  const topology = useTopology((s) => s.topology);
  const catalog = useCatalog((s) => s.catalog);
  const mode = useSettings((s) => s.mode);
  const locked = useSim((s) => simLocked(s.sim));
  const selection = useUi((s) => s.selection);
  const aim = useUi((s) => s.aim);
  const setAim = useUi((s) => s.setAim);
  const [search, setSearch] = useState({ menu: ALL, text: "" });
  const { nameOf, start, dialog } = useStartAction();

  const states = useMemo(
    () =>
      new Map(
        topology.nodes.map((n) => [
          n.id,
          availableActions(n, topology, catalog, mode),
        ]),
      ),
    [topology, catalog, mode],
  );
  const offers = useMemo(() => {
    const all = new Map<string, Offer>();
    for (const [node, actions] of states)
      for (const a of actions.filter((x) => x.enabled)) {
        const offer = all.get(a.id) ?? { ...a, at: new Map() };
        all.set(a.id, offer);
        offer.at.set(node, a);
      }
    return all;
  }, [states]);

  const own = selection?.kind === "node" ? states.get(selection.id) : undefined;
  const picked = own?.length ? selection : undefined;
  const pickedId = picked?.kind === "node" ? picked.id : undefined;
  const blocked = pickedId ? (own?.filter((a) => !a.enabled) ?? []) : [];

  const play = useCallback(
    (node: string, action: ActionState) => {
      setAim(undefined);
      start(node, action);
      onStarted();
    },
    [setAim, start, onStarted],
  );
  // Wartet eine Aktion auf ihr Gerät, spielt der Klick darauf sie ab
  useEffect(
    () =>
      useUi.subscribe((s, prev) => {
        if (s.selection === prev.selection || !s.aim) return;
        const node = s.selection?.kind === "node" ? s.selection.id : "";
        const action = offers.get(s.aim.action)?.at.get(node);
        if (s.aim.waiting && action) play(node, action);
        else setAim(undefined);
      }),
    [offers, play, setAim],
  );
  useEffect(
    () => () => {
      setAim(undefined);
    },
    [setAim],
  );

  const enabled = pickedId
    ? (own ?? []).filter((a) => a.enabled)
    : [...offers.values()];
  const topics = byTopic(enabled);
  const places = topology.zones
    .filter(
      (z) =>
        z.label &&
        (z.kind === "raum" || z.kind === "stockwerk") &&
        containedNodes(z, topology.nodes, NODE_SIZE).some(
          (n) => n.id === pickedId,
        ),
    )
    .sort((a, b) => (a.kind ?? "").localeCompare(b.kind ?? ""))
    .map((z) => z.label)
    .join(", ");

  const point = (id: string, waiting: boolean) => {
    const at = offers.get(id)?.at;
    if (at && !pickedId) setAim({ action: id, nodes: [...at.keys()], waiting });
  };
  const click = (a: ActionState) => {
    if (pickedId) {
      play(pickedId, a);
      return;
    }
    const [only, more] = offers.get(a.id)?.at ?? [];
    if (only && !more) {
      useUi.getState().select({ kind: "node", id: only[0] });
      play(...only);
    } else point(a.id, !(aim?.waiting && aim.action === a.id));
  };

  return (
    <SidePanel
      side="left"
      id="actions"
      label="Aktionen"
      overlay={overlayOpen ? ALL : undefined}
      autoOpen={locked ? undefined : picked}
      rail={[
        { label: ALL, icon: LayoutGrid },
        ...topics.map(([topic]) => ({
          label: topic,
          icon: TOPIC_ICON[topic] ?? Play,
        })),
      ]}
    >
      {(menu) => {
        // Ein anderes Menü beginnt ohne Suche, die Suche geht über alle Themen (M-1)
        const query = search.menu === menu ? search.text : "";
        const q = pickedId ? "" : query.trim().toLowerCase();
        const single = !q && topics.some(([topic]) => topic === menu);
        const shown = enabled.filter((a) =>
          single ? a.category === menu : a.name.toLowerCase().includes(q),
        );
        return (
          <>
            <div className="tiv-actions">
              <h2>Aktionen</h2>
              {pickedId ? (
                <div className="tiv-actions__device">
                  <div>
                    <strong>{nameOf(pickedId)}</strong>
                    {places && <small>{places}</small>}
                  </div>
                  <button
                    type="button"
                    aria-label="Alle Aktionen zeigen"
                    title="Alle Aktionen zeigen"
                    onClick={() => {
                      useUi.getState().select(undefined);
                    }}
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <input
                  type="search"
                  className="tiv-palette__search"
                  aria-label="Aktionen suchen"
                  placeholder="Aktion suchen"
                  value={query}
                  onChange={(e) => {
                    setSearch({ menu, text: e.target.value });
                  }}
                />
              )}
              <p role="status">
                {locked
                  ? "Während der Simulation gesperrt."
                  : shown.length === 0
                    ? q
                      ? "Keine Aktion gefunden."
                      : "Hier ist gerade keine Aktion möglich."
                    : ""}
              </p>
              {byTopic(shown).map(([topic, list]) => {
                const Icon = TOPIC_ICON[topic] ?? Play;
                return (
                  <section key={topic}>
                    <h3>
                      <Icon size={14} aria-hidden="true" />
                      {topic}
                    </h3>
                    <ul>
                      {list.map((a) => {
                        const now = aim?.action === a.id;
                        const count = offers.get(a.id)?.at.size ?? 0;
                        return (
                          <li key={a.id}>
                            <button
                              type="button"
                              className="tiv-actions__item"
                              disabled={locked}
                              aria-pressed={now && aim.waiting}
                              onPointerEnter={() => {
                                if (!aim?.waiting) point(a.id, false);
                              }}
                              onPointerLeave={() => {
                                if (!aim?.waiting) setAim(undefined);
                              }}
                              onClick={() => {
                                click(a);
                              }}
                            >
                              <Play size={12} aria-hidden="true" />
                              {a.name}
                            </button>
                            {now && aim.waiting && (
                              <p role="status">
                                {`An ${String(count)} Geräten möglich. Klicke eines in der Szene an.`}
                              </p>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                );
              })}
              {blocked.length > 0 && (
                <details>
                  <summary>
                    <Lock size={14} aria-hidden="true" />
                    {`${String(blocked.length)} gesperrt`}
                  </summary>
                  <ul>
                    {blocked.map((a) => (
                      <li key={a.id}>
                        {a.name}
                        <small>{a.disabledReason || "Nicht ausführbar."}</small>
                        <a
                          href={`${ACTION_HASH}/${a.id}`}
                          aria-label={`Was brauche ich für „${a.name}“?`}
                        >
                          Was brauche ich dafür?
                        </a>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
            {dialog}
          </>
        );
      }}
    </SidePanel>
  );
}
