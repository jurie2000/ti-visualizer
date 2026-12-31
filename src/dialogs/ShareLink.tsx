import { Copy, Share2 } from "lucide-react";
import { Button } from "../ui/Button";
import { useToast } from "../ui/Toast";

/** Ab dieser Länge kürzen manche Programme einen Link. */
const LONG_LINK = 2000;

export function ShareLink({ link, name }: { link: string; name: string }) {
  const toast = useToast();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast.show("Link kopiert.", "done");
    } catch {
      toast.show(
        "Kopieren ist hier gesperrt. Markiere den Link und kopiere ihn selbst.",
        "error",
      );
    }
  };
  return (
    <div className="tiv-share__part">
      <label className="tiv-share__link">
        Link zum Projekt
        <input
          readOnly
          value={link}
          onFocus={(e) => {
            e.target.select();
          }}
        />
      </label>
      {link.length > LONG_LINK && (
        <p>
          Der Link ist lang. Manche Programme kürzen ihn, dann hilft der QR-Code
          oder die Datei.
        </p>
      )}
      <div className="tiv-share__buttons">
        <Button variant="primary" onClick={() => void copy()}>
          <Copy size={18} aria-hidden="true" />
          Link kopieren
        </Button>
        {"share" in navigator && (
          <Button
            onClick={() => {
              // Abbrechen im Fenster des Systems ist kein Fehler
              navigator
                .share({ title: name, url: link })
                .catch(() => undefined);
            }}
          >
            <Share2 size={18} aria-hidden="true" />
            Senden
          </Button>
        )}
      </div>
    </div>
  );
}
