import { useEffect } from "react";
import { chapterReady, NO_WARD, noLanding, wards } from "../engine/scenario";
import { problemText } from "../engine/simulation";
import { deviceName } from "../engine/names";
import {
  useCatalog,
  useOpen,
  useScenario,
  useSettings,
  useSim,
  useTopology,
  useUi,
  wayMs,
  wayShare,
} from "../store";
import { NODE_SIZE } from "../ui/deviceStyle";

/** Name eines Geräts im aktuellen Aufbau. */
export const currentName = (id: string) =>
  deviceName(
    useTopology.getState().topology,
    useCatalog.getState().catalog,
    id,
  );

/** Verkettet die Kapitel (S-2): Weg, Aktion im vorhandenen Player, nächstes Kapitel. */
export function useScenarioRun() {
  const run = useScenario((s) => s.run);
  useEffect(() => {
    if (run?.phase !== "weg" || run.since === undefined) return;
    // Fehlt der Landeplatz oder das Zimmer, hält das Szenario sofort an
    const blocked = () => {
      const chapter = run.chapters[run.at];
      const { topology } = useTopology.getState();
      const { catalog } = useCatalog.getState();
      if (chapter?.kind === "hubschrauber")
        return noLanding(topology, catalog, NODE_SIZE);
      return chapter?.kind === "stationaer" &&
        !wards(topology, catalog, NODE_SIZE).some((z) => z.id === chapter.room)
        ? NO_WARD
        : undefined;
    };
    const reason = blocked();
    const t = setTimeout(
      () => {
        const { arrive, next, halt } = useScenario.getState();
        if (reason) {
          halt(reason);
          return;
        }
        const chapter = run.chapters[run.at];
        if (chapter?.kind !== "aktion") {
          next();
          return;
        }
        const ready = chapterReady(
          chapter,
          useTopology.getState().topology,
          useCatalog.getState().catalog,
        );
        if (!ready.ok) {
          halt(ready.reason);
          return;
        }
        arrive();
        useUi.getState().startAction({
          nodeId: chapter.node ?? "",
          actionId: chapter.action ?? "",
          ...(ready.terminal && { terminal: ready.terminal }),
        });
      },
      reason ? 0 : (1 - wayShare(run)) * wayMs(run),
    );
    return () => {
      clearTimeout(t);
    };
  }, [run]);

  useEffect(
    () =>
      useSim.subscribe(({ sim, steps, send }, prev) => {
        const { run, next, halt } = useScenario.getState();
        if (run?.phase !== "aktion") return;
        const step = steps[sim.step];
        if (sim.status === "cancelled") halt("Der Ablauf wurde abgebrochen.");
        else if (sim.status === "idle" && prev.sim.status !== "idle")
          halt("Der Ablauf wurde geschlossen.");
        else if (step?.problem) {
          halt(`${step.label}: ${problemText(step, currentName)}`);
          send("pause");
        } else if (sim.status === "done") next();
      }),
    [],
  );

  // Nur in Erweitert (S-5), und eine andere Datei hat andere Szenarien
  const mode = useSettings((s) => s.mode);
  const opened = useOpen((s) => s.opened);
  useEffect(
    () => () => {
      useScenario.getState().setOpen(false);
    },
    [mode, opened],
  );
}
