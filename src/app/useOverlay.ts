import { useCallback, useEffect, useState } from "react";
import { OPEN_MS, usePressed } from "../panels/SidePanel";
import { simLocked, useLexicon, useSim, useUi, type Selection } from "../store";
import { isNarrow } from "../ui/narrow";

/** Menüs der rechten Leiste (M-2). */
export const DETAIL_MENUS = [
  "Auswahl",
  "Ansicht",
  "Sicherheit prüfen",
] as const;

export type Overlay = "palette" | (typeof DETAIL_MENUS)[number] | null;

export function useOverlay({
  selection,
  detail,
  space,
}: {
  selection: Selection;
  /** Auswahl, die das Detailpanel von selbst öffnet. */
  detail: Selection;
  space: boolean;
}) {
  // Unter 1100 px sind Palette und Detailpanel Überlagerungen
  const [overlay, setOverlay] = useState<Overlay>(null);
  const closeOverlay = useCallback(() => {
    setOverlay(null);
  }, []);
  // Eine neue Auswahl öffnet ihr Menü auch als Überlagerung (M-2, #527)
  const pressed = usePressed();
  const target = detail
    ? "Auswahl"
    : space && selection?.kind === "node"
      ? "palette"
      : undefined;
  // Sonst läge sie über dem Namen, der gerade im Plan bearbeitet wird (B-24)
  const naming = useUi((s) => s.naming !== undefined);
  useEffect(() => {
    if (!selection || !target || naming) return;
    const t = window.setTimeout(() => {
      if (pressed.current || !isNarrow()) return;
      if (target === "palette" && simLocked(useSim.getState().sim)) return;
      setOverlay(target);
    }, OPEN_MS);
    return () => {
      window.clearTimeout(t);
      setOverlay((o) => (o === target ? null : o));
    };
  }, [selection, target, naming, pressed]);
  // Simulation (#446) und Verbinden (M-9) brauchen die Fläche unter der Überlagerung
  useEffect(() => {
    const offSim = useSim.subscribe((s, prev) => {
      if (simLocked(s.sim) && !simLocked(prev.sim)) setOverlay(null);
    });
    const offConnect = useUi.subscribe((s, prev) => {
      if (s.connectPort && !prev.connectPort) setOverlay(null);
    });
    const offMenu = useUi.subscribe(({ menu }, prev) => {
      const name = DETAIL_MENUS.find((m) => m === menu?.name);
      if (name && menu !== prev.menu && isNarrow()) setOverlay(name);
    });
    // Die Lexikon-Karte läge sonst unter der Überlagerung (#656)
    const offLexicon = useLexicon.subscribe((s, prev) => {
      if (s.view === "open" && (prev.view !== "open" || s.shown !== prev.shown))
        setOverlay(null);
    });
    return () => {
      offLexicon();
      offSim();
      offConnect();
      offMenu();
    };
  }, []);
  useEffect(() => {
    if (!overlay) return;
    const onKey = (e: KeyboardEvent) => {
      // Nur aus der Überlagerung selbst; Dialoge, Verbinden und Menüs behalten ihr Escape
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (
        !(e.target as Element).closest(
          ".tiv-palette, .tiv-detail, .tiv-overlaybar",
        )
      )
        return;
      document
        .querySelector<HTMLElement>('.tiv-overlaybar [aria-expanded="true"]')
        ?.focus();
      setOverlay(null);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [overlay]);
  return { overlay, setOverlay, closeOverlay };
}
