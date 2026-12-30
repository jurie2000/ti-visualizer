import { Panel } from "@xyflow/react";
import { Redo2, SquareMousePointer, Undo2 } from "lucide-react";
import { label, REDO } from "../app/keys";
import { useNarrow } from "../app/narrow";
import { simLocked, useSim, useTopology, useUi } from "../store";
import { Button } from "../ui/Button";

/** In 3D nur, solange sich ein Gebäude bewegen lässt (R-1); die Tastenkürzel gehen immer. */
function useHidden() {
  const zones = useTopology((s) => s.topology.zones);
  return useUi(
    ({ view, selection }) =>
      view.space &&
      !zones.some(
        (z) =>
          z.kind === "gebaeude" &&
          selection?.kind === "zone" &&
          z.id === selection.id,
      ),
  );
}

/** Schaltet das Antippen auf Mehrfachauswahl um; nur mit Touchscreen sichtbar (M-12). */
function MultiSelectButton({ disabled }: { disabled: boolean }) {
  const multi = useUi((s) => s.multi);
  return (
    <Button
      className="tiv-zoom__fit tiv-multi-toggle"
      disabled={disabled}
      aria-pressed={multi}
      onClick={() => {
        useUi.getState().setMulti(!multi);
      }}
    >
      <SquareMousePointer size={16} aria-hidden="true" />
      Mehrere auswählen
    </Button>
  );
}

/** Ein Schritt zurück oder vor (#173, U-1), dazu mit Touchscreen die Mehrfachauswahl (M-12). */
function UndoButtons() {
  const canUndo = useTopology((s) => s.past.length > 0);
  const canRedo = useTopology((s) => s.future.length > 0);
  const locked = simLocked(useSim((s) => s.sim));
  const space = useUi((s) => s.view.space);
  return (
    <>
      <div role="group" aria-label="Rückgängig" className="tiv-undo">
        <Button
          className="tiv-zoom__round"
          disabled={locked || !canUndo}
          title={`Einen Schritt zurück (${label("Z")})`}
          aria-label="Einen Schritt zurück"
          onClick={() => {
            useTopology.getState().undo();
          }}
        >
          <Undo2 size={16} aria-hidden="true" />
        </Button>
        <Button
          className="tiv-zoom__round"
          disabled={locked || !canRedo}
          title={`Einen Schritt vor (${REDO})`}
          aria-label="Einen Schritt vor"
          onClick={() => {
            useTopology.getState().redo();
          }}
        >
          <Redo2 size={16} aria-hidden="true" />
        </Button>
      </div>
      {!space && <MultiSelectButton disabled={locked} />}
    </>
  );
}

/** Anfang der Leiste unten links (M-16). */
export function BarUndo() {
  const narrow = useNarrow();
  if (useHidden() || narrow) return null;
  return <UndoButtons />;
}

/** Unter 1100 px bleibt Rückgängig oben links, unten reicht der Platz nicht (M-16). */
export function UndoTools() {
  const narrow = useNarrow();
  if (useHidden() || !narrow) return null;
  return (
    <Panel position="top-left" className="tiv-undobar">
      <div className="tiv-zoom__bar">
        <UndoButtons />
      </div>
    </Panel>
  );
}
