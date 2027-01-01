import { useMemo } from "react";
import { useStartAction } from "../ui/useStartAction";
import type { ActionState } from "../engine/flow/actions";
import { compareAction } from "../engine/flow/compare";
import { deviceName } from "../engine/network/names";
import type { Catalog } from "../schema";
import {
  simLocked,
  useLexicon,
  useScenario,
  useSim,
  useTopology,
  useUi,
} from "../store";
import { Button } from "../ui/Button";
import { CardGraph } from "./CardGraph";
import { diagramStatus } from "./status";

/** Aktion in der Lexikon-Karte: Abgleich, Schaubild und Start im Canvas (#657). */
export function CardAction({
  action,
  offers,
  catalog,
}: {
  action: Catalog["actions"][number];
  /** Geräte, an denen die Aktion gerade startet. */
  offers: [string, ActionState][];
  catalog: Catalog;
}) {
  const topology = useTopology((s) => s.topology);
  const locked = useSim((s) => simLocked(s.sim));
  // Im Szenario-Editor nimmt der Knopf auf, die Karte bleibt dann offen
  const recording = useScenario((s) => s.record !== undefined);
  const { start, choice, Icon } = useStartAction(() => {
    if (!recording) useLexicon.getState().patch({ view: "mini" });
  });
  const base = catalog.examples.find((x) => x.actions.includes(action.id));
  const own = useMemo(
    () =>
      base && topology.nodes.length > 0
        ? compareAction(action, base, topology, catalog)
        : undefined,
    [action, base, topology, catalog],
  );
  const status = own && diagramStatus(action, own, topology, catalog);
  // Bis zum Ausfall läuft nur, was ihn auch durchläuft (#652)
  const outage = offers.find(([, state]) => state.outage)?.[1].outage;
  const nameOf = (id: string) => deviceName(topology, catalog, id);
  const run = (node: string, state: ActionState) => {
    useUi.getState().select({ kind: "node", id: node });
    start(node, state);
  };
  const [only, more] = offers;
  const tone = !only ? "missing" : outage ? "fault" : "ok";
  const label = recording
    ? "Ins Szenario aufnehmen"
    : outage
      ? "Bis zum Ausfall ausführen"
      : "Im Canvas ausführen";

  return (
    <>
      <h2>{action.name}</h2>
      {own && (
        <div className="tiv-lexcard__verdict" data-state={tone} role="status">
          <strong>
            {!only
              ? "In deinem Aufbau fehlt noch etwas."
              : outage
                ? "Aufbau vollständig, mit Ausfall."
                : "Dein Aufbau erfüllt alles."}
          </strong>
          <span>
            {!only
              ? (own.state?.disabledReason ??
                "Es gibt kein Gerät, das diese Aktion anbietet.")
              : outage
                ? `Die Aktion läuft bis zum Ausfall: ${outage}.`
                : more
                  ? `Die Aktion ist an ${String(offers.length)} Geräten möglich.`
                  : `Die Aktion startet an: ${nameOf(only[0])}.`}
          </span>
          {offers.map(([node, state]) => (
            <div key={node}>
              <Button
                className="tiv-btn--primary"
                disabled={locked}
                onClick={() => {
                  run(node, state);
                }}
              >
                <Icon size={14} aria-hidden="true" />
                {more ? `${label} an ${nameOf(node)}` : label}
              </Button>
              {!locked && choice(node, state)}
            </div>
          ))}
          {locked && only && <span>Während der Simulation gesperrt.</span>}
        </div>
      )}
      {base && (
        <CardGraph
          example={own?.example ?? base}
          catalog={catalog}
          status={status}
        />
      )}
    </>
  );
}
