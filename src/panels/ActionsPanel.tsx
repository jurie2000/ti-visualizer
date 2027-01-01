import { LayoutGrid, Play, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { SidePanel } from "./SidePanel";
import { NODE_SIZE } from "../engine/plan/sizes";
import { useStartAction } from "../canvas/simulation/useStartAction";
import { availableActions, type ActionState } from "../engine/flow/actions";
import { containedNodes } from "../engine/plan/zones";
import { simLocked, useCatalog, useSim, useTopology, useUi } from "../store";
import {
  ActionTopics,
  BlockedActions,
  Outage,
  TOPIC_ICON,
  byTopic,
} from "./ActionList";
import { ALL } from "./Palette";
import { SearchField } from "./SearchField";

/** Eine Aktion und je Gerät, an dem sie möglich ist, ihr Zustand dort. */
type Offer = ActionState & { at: Map<string, ActionState> };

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
  const locked = useSim((s) => simLocked(s.sim));
  const selection = useUi((s) => s.selection);
  const aim = useUi((s) => s.aim);
  const setAim = useUi((s) => s.setAim);
  const [search, setSearch] = useState({ menu: ALL, text: "" });
  const { nameOf, Icon, start, expanded, choice } = useStartAction(onStarted);

  const states = useMemo(
    () =>
      new Map(
        topology.nodes.map((n) => [
          n.id,
          availableActions(n, topology, catalog),
        ]),
      ),
    [topology, catalog],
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
    },
    [setAim, start],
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
      locked={locked}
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
            <div className="tiv-actions tiv-sheet">
              <h2 className="tiv-card__title">Aktionen</h2>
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
                <SearchField
                  name="Aktionen suchen"
                  value={query}
                  onChange={(text) => {
                    setSearch({ menu, text });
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
              <div className="tiv-card__body">
                <ActionTopics heading="h3" actions={shown}>
                  {(a) => {
                    const now = aim?.action === a.id;
                    const count = offers.get(a.id)?.at.size ?? 0;
                    return (
                      <>
                        <button
                          type="button"
                          className="tiv-actions__item"
                          disabled={locked}
                          aria-pressed={now && aim.waiting}
                          aria-expanded={
                            pickedId ? expanded(pickedId, a) : undefined
                          }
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
                          <Icon size={12} aria-hidden="true" />
                          {a.name}
                        </button>
                        <Outage
                          at={
                            // Ohne Auswahl nur, wenn es an keinem Gerät durchläuft
                            pickedId ||
                            [...(offers.get(a.id)?.at.values() ?? [])].every(
                              (x) => x.outage,
                            )
                              ? a.outage
                              : undefined
                          }
                        />
                        {pickedId && !locked && choice(pickedId, a)}
                        {now && aim.waiting && (
                          <p role="status">
                            {`An ${String(count)} Geräten möglich. Klicke eines in der Szene an.`}
                          </p>
                        )}
                      </>
                    );
                  }}
                </ActionTopics>
                <BlockedActions actions={blocked} />
              </div>
            </div>
          </>
        );
      }}
    </SidePanel>
  );
}
