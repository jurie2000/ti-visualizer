import { useEffect } from "react";
import {
  introSeen,
  isPhone,
  useAutosave,
  useIntro,
  useOpen,
  useUi,
} from "../store";
import { OWN_KEYS } from "../ui/keys";

/** Startet die Einführung beim ersten Mal und hört auf Strg+H (M-24, M-25). */
export function useIntroStart(canvas: boolean) {
  const tutorial = useUi((s) => s.tutorial);
  // Erst die Fragen beim Öffnen, dann die Einführung
  const dialog = useUi((s) => s.dialog !== undefined);
  const findings = useOpen((s) => s.findings !== undefined);
  const restore = useAutosave(
    (s) => s.start !== undefined && s.start.kind !== "hinweis",
  );
  const waiting = tutorial || dialog || findings || restore;

  useEffect(() => {
    if (canvas && !waiting && !isPhone() && !introSeen())
      useIntro.getState().open("welcome");
  }, [canvas, waiting]);

  useEffect(() => {
    if (!canvas) {
      useIntro.getState().open(undefined);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      // Nur Strg, auch auf dem Mac: ⌘H blendet dort das Fenster aus
      if (!e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      if (e.key.toLowerCase() !== "h" || e.defaultPrevented || isPhone())
        return;
      if (e.target instanceof Element && e.target.closest(OWN_KEYS)) return;
      e.preventDefault();
      useIntro.getState().open("overview");
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [canvas]);
}
