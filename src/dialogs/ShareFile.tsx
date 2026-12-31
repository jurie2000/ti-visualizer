import { Download } from "lucide-react";
import { saveToFile, useFile, useSettings } from "../store";
import { Button } from "../ui/Button";
import { useToast } from "../ui/Toast";

export function ShareFile() {
  const withSettings = useSettings((s) => s.saveSettingsWithFile);
  const toast = useToast();
  const saveFile = () => {
    saveToFile()
      .then((saved) => {
        // false: Dateiauswahl abgebrochen
        if (!saved) return;
        toast.show(
          `Datei gespeichert: ${useFile.getState().fileName ?? ""}`,
          "done",
        );
      })
      .catch(() => {
        toast.show("Speichern fehlgeschlagen.", "error");
      });
  };
  return (
    <div className="tiv-share__part">
      <p>
        Zum Aufbewahren und Weiterbearbeiten. Auf dem Handy öffnet „Datei
        öffnen“ sie zum Ansehen.
      </p>
      <label className="tiv-save__check">
        <input
          type="checkbox"
          checked={withSettings}
          onChange={(e) => {
            useSettings
              .getState()
              .set({ saveSettingsWithFile: e.target.checked });
          }}
        />
        Einstellungen mitspeichern
      </label>
      <Button variant="primary" onClick={saveFile}>
        <Download size={18} aria-hidden="true" />
        Datei speichern
      </Button>
    </div>
  );
}
