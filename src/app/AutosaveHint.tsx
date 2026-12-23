import { dismissAutosave, useAutosave } from "../store";
import { Button } from "../ui/Button";

/**
 * Hinweis auf die Grenzen des Autosave beim ersten Start (plan.md, D34).
 * Bewusst nicht modal: Er blockiert nichts und bleibt, bis er bestätigt wird.
 */
export function AutosaveHint() {
  const show = useAutosave((s) => s.start?.kind === "hinweis");
  if (!show) return null;
  return (
    <aside
      className="tiv-hint"
      aria-label="Hinweis zur automatischen Sicherung"
    >
      <p>
        Die App sichert deinen Stand automatisch, aber nur in diesem Browser auf
        diesem Gerät. Im privaten Modus und nach dem Löschen der Browserdaten
        ist er weg. Speichere wichtige Stände als Datei.
      </p>
      <Button
        onClick={() => {
          void dismissAutosave();
        }}
      >
        Verstanden
      </Button>
    </aside>
  );
}
