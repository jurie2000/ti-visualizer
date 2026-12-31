import {
  ArrowLeft,
  FolderOpen,
  MonitorSmartphone,
  Play,
  TriangleAlert,
} from "lucide-react";
import { useRef, useState } from "react";
import { ImpressumDialog } from "../dialogs/ImpressumDialog";
import { startEditor, useCatalog, viewFile, viewTopology } from "../store";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { InstallHint } from "../ui/PwaHints";
import { PresetCard } from "../ui/PresetCard";
import { ThemeToggle } from "../ui/ThemeToggle";

/** Startseite auf dem Handy (H-8): ansehen zuerst, Modellieren nur mit Hinweis. */
export function ViewerStart() {
  const presets = useCatalog((s) => s.catalog.presets);
  const [page, setPage] = useState<"start" | "examples">("start");
  const [dialog, setDialog] = useState<"impressum" | "edit">();
  const [error, setError] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  const close = () => {
    setDialog(undefined);
  };

  if (page === "examples")
    return (
      <main className="tiv-viewer__page">
        <Button
          className="tiv-viewer__back"
          onClick={() => {
            setPage("start");
          }}
        >
          <ArrowLeft size={20} aria-hidden="true" />
          Zurück
        </Button>
        <h1>Beispiele</h1>
        <ul className="tiv-start__list">
          {presets.map((p) => (
            <PresetCard
              key={p.id}
              topology={p.topology}
              onOpen={() => {
                viewTopology(p.topology);
              }}
            />
          ))}
        </ul>
      </main>
    );
  return (
    <main className="tiv-viewer__page">
      <h1>TI Visualizer</h1>
      <p className="tiv-viewer__lead">
        Schau zu, wie Daten durch die Telematikinfrastruktur laufen.
      </p>
      <InstallHint />
      <button
        type="button"
        className="tiv-viewer__card is-first"
        onClick={() => {
          setPage("examples");
        }}
      >
        <Play size={24} aria-hidden="true" />
        <span>
          <strong>Beispiel ansehen</strong>
          <span>Praxis, Apotheke, Klinikum und mehr</span>
        </span>
      </button>
      <button
        type="button"
        className="tiv-viewer__card"
        onClick={() => input.current?.click()}
      >
        <FolderOpen size={24} aria-hidden="true" />
        <span>
          <strong>Datei öffnen</strong>
          <span>Ein Projekt, das du bekommen hast</span>
        </span>
      </button>
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        hidden
        aria-label="Datei auswählen"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void viewFile(f).then(setError);
        }}
      />
      {error && (
        <div role="alert" className="tiv-viewer__error">
          <TriangleAlert size={22} aria-hidden="true" />
          <p>
            <strong>Das hat nicht geklappt.</strong> {error} Wähle eine Datei
            mit der Endung .tiv.json oder bitte um den Link zum Projekt.
          </p>
        </div>
      )}
      <section className="tiv-viewer__own" aria-labelledby="tiv-viewer-own">
        <h2 id="tiv-viewer-own">
          <MonitorSmartphone size={22} aria-hidden="true" />
          Selbst modellieren
        </h2>
        <p>
          Auf dem Handy nicht empfohlen, der Bildschirm ist dafür zu klein. Nimm
          einen Computer oder ein Tablet.
        </p>
        <Button
          onClick={() => {
            setDialog("edit");
          }}
        >
          Trotzdem modellieren
        </Button>
      </section>
      <div className="tiv-viewer__foot">
        <ThemeToggle />
        <Button
          onClick={() => {
            setDialog("impressum");
          }}
        >
          Impressum
        </Button>
      </div>
      <EditNotice
        open={dialog === "edit"}
        onClose={close}
        onEdit={() => {
          startEditor();
        }}
      />
      <ImpressumDialog open={dialog === "impressum"} onClose={close} />
    </main>
  );
}

export function EditNotice({
  open,
  onClose,
  onEdit,
}: {
  open: boolean;
  onClose: () => void;
  onEdit: () => void;
}) {
  return (
    <Dialog
      open={open}
      title="Modellieren ist am Handy nicht empfohlen"
      onClose={onClose}
    >
      <p>
        Geräte setzen und verbinden braucht mehr Platz. Am Computer oder Tablet
        kannst du alles nutzen.
      </p>
      <div className="tiv-viewer__choice">
        <Button variant="primary" onClick={onClose}>
          Nur ansehen
        </Button>
        <Button onClick={onEdit}>Trotzdem modellieren</Button>
      </div>
    </Dialog>
  );
}
