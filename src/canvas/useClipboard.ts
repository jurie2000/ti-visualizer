import { create } from "zustand";
import { copyNodes, pasteClip, type Clip } from "../engine/plan/clipboard";
import { simLocked, useCatalog, useSim, useTopology, useUi } from "../store";
import { useToast } from "../ui/Toast";

/** Zuletzt Kopiertes und wie oft es eingefügt wurde (Versatz). */
export const useClip = create<{ clip: Clip | undefined; pastes: number }>(
  () => ({ clip: undefined, pastes: 0 }),
);

/** Kopieren und Einfügen der gewählten Geräte, für Kürzel und Knöpfe (U-3, M-12). */
export function useClipboard() {
  const toast = useToast();

  const run = (action: () => void) => {
    if (simLocked(useSim.getState().sim)) {
      toast.show("Während der Simulation ist die Topologie gesperrt.");
      return;
    }
    action();
  };
  const copy = () => {
    const sel = useUi.getState().selection;
    if (!sel || sel.kind === "edge" || sel.kind === "zone") return;
    const ids = sel.kind === "multi" ? sel.ids : [sel.id];
    useClip.setState({
      clip: copyNodes(useTopology.getState().topology, ids),
      pastes: 0,
    });
    toast.show(
      ids.length === 1
        ? "Gerät kopiert."
        : `${String(ids.length)} Geräte kopiert.`,
      "done",
    );
  };
  const paste = () => {
    const { clip, pastes } = useClip.getState();
    if (!clip) return;
    if (useUi.getState().view.space) {
      toast.show(
        "In der 3D-Ansicht lässt sich nichts ablegen. Wechsle zum Plan.",
      );
      return;
    }
    run(() => {
      const r = pasteClip(
        useTopology.getState().topology,
        clip,
        useCatalog.getState().catalog,
        pastes + 1,
      );
      if (!r.ok) {
        toast.show(r.reason, "error");
        return;
      }
      useClip.setState({ pastes: pastes + 1 });
      useTopology.getState().replace(r.topology);
      const [first, ...rest] = r.ids;
      if (first)
        useUi
          .getState()
          .select(
            rest.length > 0
              ? { kind: "multi", ids: r.ids }
              : { kind: "node", id: first },
          );
      if (r.skippedEdges > 0)
        toast.show(
          `${String(r.skippedEdges)} Verbindung(en) nicht übernommen: nicht gültig.`,
        );
    });
  };
  return { run, copy, paste };
}
