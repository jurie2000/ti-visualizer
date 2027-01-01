import { useEffect, useRef } from "react";
import { issueToken, partnerOf } from "../../engine/flow/tokens";
import { houseName } from "../../engine/plan/houses";
import { NODE_SIZE } from "../../engine/plan/sizes";
import { bindRun } from "../../engine/flow/bindFlow";
import { stepDelayMs } from "../../engine/flow/player";
import type { Catalog, Node } from "../../schema";
import {
  currentName,
  useCatalog,
  useSettings,
  useSim,
  useTopology,
  useUi,
} from "../../store";

type Issues = NonNullable<Catalog["actions"][number]["issues"]>;

/**
 * Lauf der Simulation (FR-9, FR-10): übernimmt die gewählte Aktion aus
 * `useUi.pendingAction`, bindet den Ablauf und spielt ihn ab. Der Player des
 * Editors und die Leiste der Ansicht (H-3) bedienen denselben Lauf.
 */
export function useSimRun() {
  const { sim, travel, begin, send } = useSim();
  const pending = useUi((s) => s.pendingAction);
  const topology = useTopology((s) => s.topology);
  const catalog = useCatalog((s) => s.catalog);
  // Aktion der laufenden Simulation; die Token-Ausstellung am Ende bricht sie nicht ab.
  const run = useRef<{
    issues: Issues;
    node: Node;
    terminal: string | undefined;
    target: string | undefined;
  }>(undefined);
  const issuing = useRef(false);

  // Neue Aktion ersetzt eine laufende Simulation.
  useEffect(() => {
    if (!pending) return;
    useUi.getState().startAction(undefined);
    const node = topology.nodes.find((n) => n.id === pending.nodeId);
    const action = catalog.actions.find((a) => a.id === pending.actionId);
    const { terminal, target } = pending;
    const flowId = (target && action?.target?.flow) || action?.flow;
    const flow = catalog.flows.find((f) => f.id === flowId);
    if (!node || !action || !flow) return;
    run.current = action.issues
      ? { issues: action.issues, node, terminal, target }
      : undefined;
    const partner = partnerOf(action.issues, node, topology, catalog, target);
    begin(
      partner
        ? `${action.name}, ${partner.word} ${houseName(partner.id, topology, NODE_SIZE) ?? currentName(partner.id)}`
        : action.name,
      node.id,
      bindRun(flow, node, topology, catalog, terminal, target).steps,
    );
  }, [pending, topology, catalog, begin]);

  useEffect(() => {
    if (sim.status !== "running") return;
    // Am Ziel bleibt das Paket noch ein Viertel der üblichen Zeit stehen (#495)
    const rest = stepDelayMs(sim.tempo) / 4;
    const t = setTimeout(
      () => {
        send("next");
      },
      Math.max(stepDelayMs(sim.tempo), travel + rest),
    );
    return () => {
      clearTimeout(t);
    };
  }, [sim, travel, send]);

  // Öffnen, Störung, Moduswechsel und jede andere Änderung der Topologie brechen ab (Regelwerk 7).
  // Auch nach `done`: „Zurück“ setzt sonst eine Simulation mit veralteten Schritten fort.
  const live = sim.status !== "idle" && sim.status !== "cancelled";
  useEffect(() => {
    if (!live) return;
    const cancel = () => {
      send("cancel");
    };
    const offTopology = useTopology.subscribe((s, p) => {
      if (s.topology !== p.topology && !issuing.current) cancel();
    });
    const offMode = useSettings.subscribe((s, p) => {
      if (s.mode !== p.mode) cancel();
    });
    return () => {
      offTopology();
      offMode();
    };
  }, [live, send]);

  // Token entsteht erst, wenn der Ablauf ohne Problem durchlief (Regelwerk 6.2).
  useEffect(
    () =>
      useSim.subscribe((s, prev) => {
        if (s.sim.status !== "done" || prev.sim.status === "done") return;
        if (!run.current || s.steps.some((b) => b.problem)) return;
        const { issues, node, terminal, target } = run.current;
        run.current = undefined; // einmal je Lauf, auch nach „Zurück“ und „Weiter“
        const t = useTopology.getState();
        issuing.current = true;
        try {
          t.replace(
            issueToken(
              issues,
              node,
              t.topology,
              useCatalog.getState().catalog,
              terminal,
              target,
            ),
          );
        } finally {
          issuing.current = false;
        }
      }),
    [],
  );

  // Canvas verschwindet (Startansicht): nichts bleibt hängen.
  useEffect(
    () => () => {
      useSim.getState().close();
    },
    [],
  );
}
