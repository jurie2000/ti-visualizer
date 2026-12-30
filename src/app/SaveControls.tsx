import { Check, Circle, Save } from "lucide-react";
import { useEffect } from "react";
import { useHasUnsaved, usePwa, useUi } from "../store";

/**
 * Die Diskette zeigt nur den Stand: grün mit Haken gespeichert, rot mit Punkt
 * nicht. Gespeichert wird über „Teilen“, Strg/Cmd+S öffnet dort die Datei.
 */
export function SaveControls() {
  const unsaved = useHasUnsaved();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        useUi.getState().openDialog("share-file");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  useEffect(() => {
    if (!unsaved) return;
    const onUnload = (e: BeforeUnloadEvent) => {
      if (usePwa.getState().reloading) return;
      e.preventDefault();
      // eslint-disable-next-line @typescript-eslint/no-deprecated -- ältere Chrome/Edge/WebKit verlangen es
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onUnload);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [unsaved]);

  const state = unsaved ? "Nicht gespeichert" : "Gespeichert";
  return (
    <div className="tiv-save">
      <span
        className={`tiv-save__state ${unsaved ? "is-open" : "is-saved"}`}
        role="status"
        title={state}
      >
        <span className="tiv-save__icon" aria-hidden="true">
          <Save size={17} />
          {unsaved ? (
            <Circle size={8} fill="currentColor" />
          ) : (
            <Check size={9} strokeWidth={3.5} />
          )}
        </span>
        <span className="tiv-save__text">{state}</span>
      </span>
    </div>
  );
}
