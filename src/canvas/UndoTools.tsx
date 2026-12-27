import { Panel } from "@xyflow/react";
import { Redo2, Undo2 } from "lucide-react";
import { label, REDO } from "../app/keys";
import { simLocked, useSim, useTopology, useUi } from "../store";
import { MultiSelectButton } from "./MultiSelect";

/** Bedienfeld oben links (#173, U-1): ein Schritt zurück oder vor, Optik wie die Zonenleiste. */
export function UndoTools() {
  const canUndo = useTopology((s) => s.past.length > 0);
  const canRedo = useTopology((s) => s.future.length > 0);
  const locked = simLocked(useSim((s) => s.sim));

  // In 3D nur, solange sich ein Gebäude bewegen lässt (R-1); die Tastenkürzel gehen immer
  const zones = useTopology((s) => s.topology.zones);
  const hidden = useUi(
    ({ view, selection }) =>
      view.space &&
      !zones.some(
        (z) =>
          z.kind === "gebaeude" &&
          selection?.kind === "zone" &&
          z.id === selection.id,
      ),
  );
  const space = useUi((s) => s.view.space);
  if (hidden) return null;
  return (
    <Panel position="top-left" className="tiv-undobar">
      <div
        role="group"
        aria-label="Rückgängig"
        className="tiv-drawbar__bar is-open"
      >
        <button
          type="button"
          className="tiv-drawbar__btn"
          disabled={locked || !canUndo}
          title={`Einen Schritt zurück (${label("Z")})`}
          aria-label="Einen Schritt zurück"
          onClick={() => {
            useTopology.getState().undo();
          }}
        >
          <Undo2 size={15} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="tiv-drawbar__btn"
          disabled={locked || !canRedo}
          title={`Einen Schritt vor (${REDO})`}
          aria-label="Einen Schritt vor"
          onClick={() => {
            useTopology.getState().redo();
          }}
        >
          <Redo2 size={15} aria-hidden="true" />
        </button>
      </div>
      {!space && <MultiSelectButton disabled={locked} />}
    </Panel>
  );
}
