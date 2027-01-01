import { useState } from "react";
import { StartDialog } from "../../dialogs/StartDialog";
import type { ActionState } from "../../engine/flow/actions";
import { houseName } from "../../engine/plan/houses";
import { NODE_SIZE } from "../../engine/plan/sizes";
import { useCatalog, useTopology, useUi } from "../../store";
import { deviceName, shortName } from "../../engine/network/names";

/** Startet eine Aktion und fragt vorher nach Ziel (#631) und Terminal (Regelwerk 6.0), wenn es etwas zu wählen gibt. */
export function useStartAction() {
  const nodes = useTopology((s) => s.topology.nodes);
  const zones = useTopology((s) => s.topology.zones);
  const catalog = useCatalog((s) => s.catalog);
  const [choosing, setChoosing] = useState<{
    nodeId: string;
    action: ActionState;
  }>();

  const nameOf = (id: string) => deviceName({ nodes }, catalog, id);

  const run = (
    nodeId: string,
    { id }: ActionState,
    terminal?: string,
    target?: string,
  ) => {
    useUi.getState().startAction({
      nodeId,
      actionId: id,
      ...(terminal && { terminal }),
      ...(target && { target }),
    });
  };
  const targets = (choosing?.action.targets ?? []).map((id) => {
    const house = houseName(id, { nodes, zones }, NODE_SIZE);
    const name = shortName({ nodes }, catalog, id);
    return house ? { id, name: house, note: name } : { id, name };
  });
  const open =
    catalog.actions.find((a) => a.id === choosing?.action.id)?.issues ===
    "kimAblegen";

  return {
    nameOf,
    start: (nodeId: string, action: ActionState) => {
      if (action.chooseTerminal || action.targets)
        setChoosing({ nodeId, action });
      else run(nodeId, action, action.terminal);
    },
    dialog: (
      <StartDialog
        targets={
          targets.length > 0
            ? [
                {
                  id: "",
                  name: "Ohne Ziel",
                  note: open
                    ? "Jedes andere System kann die Nachricht abholen"
                    : "Empfänger außerhalb des Plans",
                },
                ...targets,
              ]
            : []
        }
        terminals={(choosing?.action.chooseTerminal ?? []).map((id) => ({
          id,
          name: nameOf(id),
        }))}
        onClose={() => {
          setChoosing(undefined);
        }}
        onStart={({ target, terminal }) => {
          setChoosing(undefined);
          if (choosing)
            run(
              choosing.nodeId,
              choosing.action,
              terminal || choosing.action.terminal,
              target,
            );
        }}
      />
    ),
  };
}
