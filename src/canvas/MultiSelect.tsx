import { Panel, useReactFlowStoreApi } from "@xyflow/react";
import { useEffect } from "react";
import { useUi } from "../store";
import { Button } from "../ui/Button";
import { BarUndo } from "./UndoTools";
import { useClip, useClipboard } from "./useClipboard";

/** Leiste der Mehrfachauswahl (M-12), steht an der Stelle der Zoomleiste. */
export function MultiSelectBar() {
  const { copy, paste } = useClipboard();
  const { optionsStore } = useReactFlowStoreApi();
  const selection = useUi((s) => s.selection);
  const hasClip = useClip((s) => s.clip !== undefined);

  // Dieselbe Umschaltung wie Strg/Cmd in React Flow, das Loslassen der Taste setzt sie zurück
  useEffect(() => {
    const on = () => {
      if (!optionsStore.getState().multiSelectionActive)
        optionsStore.setState({ multiSelectionActive: true });
    };
    on();
    const off = optionsStore.subscribe(on);
    return () => {
      off();
      optionsStore.setState({ multiSelectionActive: false });
    };
  }, [optionsStore]);

  const count =
    selection?.kind === "multi"
      ? selection.ids.length
      : selection?.kind === "node"
        ? 1
        : 0;
  return (
    <Panel position="bottom-left" className="tiv-multi">
      <div
        role="group"
        aria-label="Mehrfachauswahl"
        className="tiv-zoom__bar nodrag nopan"
      >
        <BarUndo />
        <span role="status" className="tiv-multi__text">
          <strong>{count} ausgewählt.</strong> Tippe Geräte an, Ziehen
          verschiebt alle.
        </span>
        <Button disabled={count === 0} onClick={copy}>
          Kopieren
        </Button>
        {hasClip && <Button onClick={paste}>Einfügen</Button>}
        <Button
          variant="primary"
          onClick={() => {
            useUi.getState().setMulti(false);
          }}
        >
          Fertig
        </Button>
      </div>
    </Panel>
  );
}
