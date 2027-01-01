import { Play, Plus } from "lucide-react";
import { useState } from "react";
import type { ActionState } from "../../engine/flow/actions";
import { houseName } from "../../engine/plan/houses";
import { NODE_SIZE } from "../../engine/plan/sizes";
import { useCatalog, useScenario, useTopology, useUi } from "../../store";
import { deviceName, shortName } from "../../engine/network/names";
import { StartChoice } from "./StartChoice";

/** Startet eine Aktion. Gibt es Ziel (#631) oder Terminal (Regelwerk 6.0) zu wählen, klappt vorher die Auswahl auf. */
export function useStartAction(onStarted?: () => void) {
  const nodes = useTopology((s) => s.topology.nodes);
  const zones = useTopology((s) => s.topology.zones);
  const catalog = useCatalog((s) => s.catalog);
  const selected = useUi((s) =>
    s.selection?.kind === "node" ? s.selection.id : undefined,
  );
  const record = useScenario((s) => s.record);
  // Ein Kapitel nennt kein Terminal, beim Abspielen gilt das erste (S-3)
  const asks = (a: ActionState) =>
    Boolean(a.targets ?? (record ? undefined : a.chooseTerminal));
  const [choosing, setChoosing] = useState<{ node: string; action: string }>();
  // Ein anderes Gerät beginnt wieder mit eingeklappter Auswahl
  if (choosing && choosing.node !== selected) setChoosing(undefined);

  const nameOf = (id: string) => deviceName({ nodes }, catalog, id);
  const isOpen = (node: string, { id }: ActionState) =>
    choosing?.node === node && choosing.action === id;

  const run = (
    nodeId: string,
    { id }: ActionState,
    {
      terminal,
      target,
    }: { terminal?: string | undefined; target?: string | undefined },
  ) => {
    setChoosing(undefined);
    if (record)
      record({
        kind: "aktion",
        node: nodeId,
        action: id,
        along: true,
        ...(target && { target }),
      });
    else
      useUi.getState().startAction({
        nodeId,
        actionId: id,
        ...(terminal && { terminal }),
        ...(target && { target }),
      });
    onStarted?.();
  };

  const targetsOf = ({ id: action, targets }: ActionState) => {
    if (!targets) return [];
    const open =
      catalog.actions.find((a) => a.id === action)?.issues === "kimAblegen";
    return [
      ...targets.map((id) => {
        const house = houseName(id, { nodes, zones }, NODE_SIZE);
        const name = shortName({ nodes }, catalog, id);
        return house ? { id, name: house, note: name } : { id, name };
      }),
      {
        id: "",
        name: "Ohne Ziel",
        note: open
          ? "Jedes andere System kann die Nachricht abholen"
          : "Empfänger außerhalb des Plans",
      },
    ];
  };

  const Icon = record ? Plus : Play;
  return {
    nameOf,
    /** Zeichen am Knopf: abspielen oder ins Szenario aufnehmen. */
    Icon,
    start: (node: string, action: ActionState) => {
      if (!asks(action)) run(node, action, action);
      else
        setChoosing(
          isOpen(node, action) ? undefined : { node, action: action.id },
        );
    },
    /** Sagt dem Knopf der Aktion, ob seine Auswahl offen ist; ohne Auswahl leer. */
    expanded: (node: string, action: ActionState) =>
      asks(action) ? isOpen(node, action) : undefined,
    choice: (node: string, action: ActionState) =>
      isOpen(node, action) && (
        <StartChoice
          targets={targetsOf(action)}
          terminals={(record ? [] : (action.chooseTerminal ?? [])).map(
            (id) => ({ id, name: nameOf(id) }),
          )}
          go={Icon}
          onStart={({ target, terminal = action.terminal }) => {
            run(node, action, { target, terminal });
          }}
        />
      ),
  };
}
