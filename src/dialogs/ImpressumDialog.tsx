import { useCatalog } from "../store";
import { Dialog } from "../ui/Dialog";

// Setzt der Build, siehe scripts/version.ts
declare const __APP_VERSION__: string;

type Props = { open: boolean; onClose: () => void };

export function ImpressumDialog({ open, onClose }: Props) {
  const version = useCatalog((s) => s.catalog.meta.version);
  return (
    <Dialog open={open} title="Impressum und Datenschutz" onClose={onClose}>
      <div className="tiv-info">
        <section>
          <h3>Verantwortlich</h3>
          <div className="tiv-group">
            <p>
              Justin Riedel, E-Mail:{" "}
              <a href="mailto:contact.jriedel@gmail.com">
                contact.jriedel@gmail.com
              </a>
            </p>
          </div>
        </section>
        <section>
          <h3>Über das Projekt</h3>
          <div className="tiv-group">
            <p>
              Der TI Visualizer entsteht im Rahmen einer Bachelorarbeit an der
              FH Dortmund (Praktische Informatik, 2026). Es ist ein privates,
              nicht-kommerzielles Lernprojekt und kein offizielles Angebot der
              gematik GmbH. Die Darstellung ist vereinfacht und ersetzt nicht
              die Spezifikationen der gematik.
            </p>
            <p>{__APP_VERSION__}</p>
            <p>Katalogversion: {version}</p>
          </div>
        </section>
        <section>
          <h3>Datenschutz</h3>
          <div className="tiv-group">
            <p>
              Die App sendet keine Daten an einen Server. Es gibt keine Cookies,
              kein Tracking und keine Inhalte von Drittanbietern.
            </p>
            <p>
              Gespeicherte Topologien liegen in Dateien, die du selbst
              speicherst. Der Browser kann zusätzlich den letzten Arbeitsstand
              lokal sichern, er verlässt das Gerät nicht.
            </p>
            <p>
              Die Seite wird über GitHub Pages ausgeliefert, dabei verarbeitet
              GitHub technisch notwendige Daten (zum Beispiel die IP-Adresse).
            </p>
            <p>
              Der vollständige Text steht in der Datei IMPRESSUM.md im
              Repository.
            </p>
          </div>
        </section>
      </div>
    </Dialog>
  );
}
