import { useState } from "react";
import { TerminalDialog } from "../../dialogs/TerminalDialog";
import type { ActionState } from "../../engine/flow/actions";
import { useCatalog, useTopology, useUi } from "../../store";
import { deviceName } from "../../engine/network/names";

/** Startet eine Aktion und fragt vorher nach dem Terminal, wenn mehrere passen (Regelwerk 6.0). */
export function useStartAction() {
  const nodes = useTopology((s) => s.topology.nodes);
  const catalog = useCatalog((s) => s.catalog);
  const [choosing, setChoosing] = useState<{
    nodeId: string;
    action: ActionState;
  }>();

  const nameOf = (id: string) => deviceName({ nodes }, catalog, id);

  const run = (nodeId: string, { id }: ActionState, terminal?: string) => {
    useUi
      .getState()
      .startAction({ nodeId, actionId: id, ...(terminal && { terminal }) });
  };

  return {
    nameOf,
    start: (nodeId: string, action: ActionState) => {
      if (action.chooseTerminal) setChoosing({ nodeId, action });
      else run(nodeId, action, action.terminal);
    },
    dialog: (
      <TerminalDialog
        options={(choosing?.action.chooseTerminal ?? []).map((id) => ({
          id,
          name: nameOf(id),
        }))}
        onClose={() => {
          setChoosing(undefined);
        }}
        onChoose={(terminal) => {
          setChoosing(undefined);
          if (choosing) run(choosing.nodeId, choosing.action, terminal);
        }}
      />
    ),
  };
}
