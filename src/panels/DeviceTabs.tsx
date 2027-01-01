import { Play } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useStartAction } from "../canvas/simulation/useStartAction";
import type { ActionState } from "../engine/flow/actions";
import { simLocked, useSim } from "../store";
import { Toggle } from "../ui/Toggle";
import { ActionTopics, BlockedActions, Outage } from "./ActionList";

/** Der Wert sagt, ob „Details“ offen ist. */
const TABS: [boolean, string][] = [
  [false, "Aktionen"],
  [true, "Details"],
];

/** Bereiche „Aktionen“ und „Details“ eines Geräts im Menü „Auswahl“ (M-8). */
export function DeviceTabs({
  nodeId,
  actions,
  children,
}: {
  nodeId: string;
  actions: readonly ActionState[];
  children: ReactNode;
}) {
  const [details, setDetails] = useState(false);
  const locked = useSim((s) => simLocked(s.sim));
  const { start, expanded, choice } = useStartAction();
  const enabled = actions.filter((a) => a.enabled);
  return (
    <>
      <Toggle
        wide
        label="Bereich"
        options={TABS}
        value={details}
        onChange={setDetails}
      />
      {details ? (
        children
      ) : (
        <div className="tiv-actions">
          <p role="status">
            {locked
              ? "Während der Simulation gesperrt."
              : enabled.length === 0
                ? "Hier ist gerade keine Aktion möglich."
                : ""}
          </p>
          <ActionTopics heading="h4" actions={enabled}>
            {(a) => (
              <>
                <button
                  type="button"
                  className="tiv-actions__item"
                  disabled={locked}
                  aria-expanded={expanded(nodeId, a)}
                  onClick={() => {
                    start(nodeId, a);
                  }}
                >
                  <Play size={12} aria-hidden="true" />
                  {a.name}
                </button>
                <Outage at={a.outage} />
                {!locked && choice(nodeId, a)}
              </>
            )}
          </ActionTopics>
          <BlockedActions actions={actions.filter((a) => !a.enabled)} />
        </div>
      )}
    </>
  );
}
