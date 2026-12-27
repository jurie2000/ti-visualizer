import { Play } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useStartAction } from "../canvas/useStartAction";
import type { ActionState } from "../engine/actions";
import { simLocked, useSim } from "../store";
import { Button } from "../ui/Button";
import { ActionTopics, BlockedActions } from "./ActionList";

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
  const { start, dialog } = useStartAction();
  const enabled = actions.filter((a) => a.enabled);
  return (
    <>
      <div
        role="group"
        aria-label="Bereich"
        className="tiv-theme tiv-theme--wide"
      >
        <Button
          aria-pressed={!details}
          onClick={() => {
            setDetails(false);
          }}
        >
          Aktionen
        </Button>
        <Button
          aria-pressed={details}
          onClick={() => {
            setDetails(true);
          }}
        >
          Details
        </Button>
      </div>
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
              <button
                type="button"
                className="tiv-actions__item"
                disabled={locked}
                onClick={() => {
                  start(nodeId, a);
                }}
              >
                <Play size={12} aria-hidden="true" />
                {a.name}
              </button>
            )}
          </ActionTopics>
          <BlockedActions actions={actions.filter((a) => !a.enabled)} />
        </div>
      )}
      {dialog}
    </>
  );
}
