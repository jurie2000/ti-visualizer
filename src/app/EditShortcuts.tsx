import { useEffect } from "react";
import { useClipboard } from "../canvas/useClipboard";
import { useTopology, useUi } from "../store";
import { OWN_KEYS, OWN_UNDO } from "../ui/keys";

/** Kürzel für Kopieren, Einfügen, Löschen und Rückgängig (FR-16, D10, U-3). */
export function EditShortcuts() {
  const { run, copy, paste } = useClipboard();
  const remove = () => {
    const sel = useUi.getState().selection;
    if (!sel || sel.kind === "multi") return;
    run(() => {
      const t = useTopology.getState();
      if (sel.kind === "node") t.removeNode(sel.id);
      else if (sel.kind === "zone") t.removeZone(sel.id);
      else t.removeEdge(sel.id);
      useUi.getState().select(undefined);
    });
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target instanceof Element ? e.target : undefined;
      if (e.defaultPrevented) return;
      const k = e.key.toLowerCase();
      const handle = (action: () => void) => {
        e.preventDefault();
        action();
      };
      if ((e.ctrlKey || e.metaKey) && !e.altKey && (k === "z" || k === "y")) {
        if (target?.closest(OWN_UNDO)) return;
        const { undo, redo } = useTopology.getState();
        handle(() => {
          run(k === "y" || e.shiftKey ? redo : undo);
        });
        return;
      }
      if (target?.closest(OWN_KEYS)) return;
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        if (k === "v") handle(paste);
        // markierter Text auf der Seite behält sein Kopieren
        else if (k === "c" && !window.getSelection()?.toString()) copy();
      } else if (
        (k === "delete" || k === "backspace") &&
        (!target || target === document.body || target.closest(".tiv-canvas"))
      )
        handle(remove);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  });

  return null;
}
