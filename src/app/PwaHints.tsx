import { useEffect } from "react";
import { applyUpdate, dismissInstall, usePwa } from "../store";
import { Button } from "../ui/Button";
import { useToast } from "../ui/Toast";

/** Meldet eine neue Version und dass die App ohne Internet startet (#529). */
export function UpdateHint() {
  const update = usePwa((s) => s.update);
  const offlineReady = usePwa((s) => s.offlineReady);
  const toast = useToast();
  useEffect(() => {
    if (offlineReady)
      toast.show(
        "Offline bereit: Ab jetzt öffnet sich der TI Visualizer auch ohne Internet.",
      );
  }, [offlineReady, toast]);

  return (
    <div className="tiv-update" role="status">
      {update && (
        <div className="tiv-hint">
          <p>
            <strong>Neue Version verfügbar.</strong> Dein Aufbau bleibt beim
            Neuladen erhalten.
          </p>
          <Button variant="primary" onClick={() => void applyUpdate()}>
            Neu laden
          </Button>
          <Button
            onClick={() => {
              usePwa.setState({ update: undefined });
            }}
          >
            Später
          </Button>
        </div>
      )}
    </div>
  );
}

/** Bietet auf der Startansicht das Installieren an (#530). */
export function InstallHint() {
  const install = usePwa((s) => s.install);
  if (!install) return null;
  return (
    <aside className="tiv-hint" aria-label="Als App nutzen">
      <p>
        <strong>Als App nutzen.</strong>{" "}
        {install === "ios"
          ? "Tippe im Browser auf Teilen und dann auf „Zum Home-Bildschirm“."
          : "Der TI Visualizer lässt sich installieren und läuft dann auch ohne Internet."}
      </p>
      {install === "ios" ? (
        <Button onClick={() => void dismissInstall()}>Verstanden</Button>
      ) : (
        <>
          <Button
            variant="primary"
            onClick={() => {
              // Der Browser nimmt jede Anfrage nur einmal an
              usePwa.setState({ install: undefined });
              void install.prompt();
            }}
          >
            Installieren
          </Button>
          <Button onClick={() => void dismissInstall()}>Nicht jetzt</Button>
        </>
      )}
    </aside>
  );
}
