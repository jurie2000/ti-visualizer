import { ReactFlowProvider } from "@xyflow/react";
import { Ellipsis, House, Pencil, Scale, Share2 } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Canvas } from "../canvas/Canvas";
import { ImpressumDialog } from "../dialogs/ImpressumDialog";
import { ShareDialog } from "../dialogs/ShareDialog";
import {
  isPhone,
  openShared,
  startEditor,
  usePwa,
  useTopology,
  useUi,
  VIEW_HASH,
  type Opened,
} from "../store";
import { Button } from "../ui/Button";
import { ToastProvider } from "../ui/Toast";
import { ThemeToggle } from "./ThemeToggle";
import { EditNotice, ViewerStart } from "./ViewerStart";
import { ViewerBar } from "./ViewerBar";
import "./app.css";
import "./viewer.css";

const onHash = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => {
    window.removeEventListener("hashchange", cb);
  };
};

/**
 * Lädt eine bereitliegende neue Version ohne Rückfrage, die Ansicht hat nichts zu
 * sichern. Die alte liest neuere Links nicht, und Neuladen allein holt sie nicht (#592).
 */
function useNewVersion(idle: boolean) {
  const update = usePwa((s) => s.update);
  useEffect(() => {
    if (idle) update?.();
  }, [idle, update]);
  useEffect(() => {
    // Hat ein anderer Tab die neue Version schon aktiviert, meldet sie sich hier nur so
    if (!idle || !("serviceWorker" in navigator)) return;
    const { serviceWorker } = navigator;
    const reload = () => {
      location.reload();
    };
    serviceWorker.addEventListener("controllerchange", reload);
    return () => {
      serviceWorker.removeEventListener("controllerchange", reload);
    };
  }, [idle]);
}

/** Ansicht (H-1): geteilte Projekte überall, auf dem Handy auch die Startseite. */
export function Viewer() {
  const hash = useSyncExternalStore(onHash, () => location.hash);
  const content = hash.startsWith(VIEW_HASH)
    ? hash.slice(VIEW_HASH.length)
    : undefined;
  useNewVersion(content === undefined);
  return (
    <ToastProvider>
      <div className="tiv-viewer">
        {content === undefined ? (
          <ViewerStart />
        ) : (
          <Shared key={content} content={content} />
        )}
      </div>
    </ToastProvider>
  );
}

function Shared({ content }: { content: string }) {
  const [opened, setOpened] = useState<Opened>();
  useNewVersion(opened?.ok === false);
  useEffect(() => {
    let gone = false;
    void openShared(content).then((r) => {
      if (!gone) setOpened(r);
    });
    return () => {
      gone = true;
    };
  }, [content]);

  if (!opened)
    return (
      <main className="tiv-viewer__page">
        <p role="status">Projekt wird geöffnet …</p>
      </main>
    );
  if (!opened.ok)
    return (
      <main className="tiv-viewer__page">
        <h1>Das Projekt lässt sich nicht öffnen</h1>
        <p role="alert">{opened.reason}</p>
        <a className="tiv-btn tiv-btn--primary" href="#/">
          Zur Startseite
        </a>
      </main>
    );
  return <Show content={content} opened={opened} />;
}

function Show({
  content,
  opened,
}: {
  content: string;
  opened: Extract<Opened, { ok: true }>;
}) {
  const name = useTopology((s) => s.topology.name) || "Projekt";
  const [dialog, setDialog] = useState<"impressum" | "edit">();
  const [incomplete, setIncomplete] = useState(opened.incomplete);
  const menu = useRef<HTMLDivElement>(null);
  const close = () => {
    setDialog(undefined);
  };
  useEffect(() => {
    const before = document.title;
    document.title = `${name} · TI Visualizer`;
    return () => {
      document.title = before;
    };
  }, [name]);
  /** Erst schließen, dann gibt ein Dialog den Fokus an „Mehr“ zurück. */
  const choose = (action: () => void) => () => {
    menu.current?.hidePopover();
    action();
  };
  const edit = () => {
    startEditor(content);
  };

  return (
    <main className="tiv-viewer__show">
      <header className="tiv-viewer__top">
        <h1>
          <span>{name}</span>
        </h1>
        <Button
          className="tiv-viewer__round"
          aria-label="Mehr"
          title="Mehr"
          popoverTarget="tiv-viewer-menu"
        >
          <Ellipsis size={22} aria-hidden="true" />
        </Button>
        <div
          ref={menu}
          id="tiv-viewer-menu"
          popover="auto"
          className="tiv-help__menu"
        >
          <Button
            onClick={choose(() => {
              useUi.getState().openDialog("share");
            })}
          >
            <Share2 size={18} aria-hidden="true" />
            Teilen
          </Button>
          <Button
            onClick={choose(() => {
              if (isPhone()) setDialog("edit");
              else edit();
            })}
          >
            <Pencil size={18} aria-hidden="true" />
            Kopie bearbeiten
          </Button>
          <Button
            onClick={choose(() => {
              location.hash = "#/";
            })}
          >
            <House size={18} aria-hidden="true" />
            Zur Startseite
          </Button>
          <Button
            onClick={choose(() => {
              setDialog("impressum");
            })}
          >
            <Scale size={18} aria-hidden="true" />
            Impressum
          </Button>
          <ThemeToggle />
        </div>
      </header>
      {/* Vor der Fläche, damit Tab zuerst die Leiste erreicht */}
      <ViewerBar first={opened.view.start} />
      <ReactFlowProvider>
        <section className="tiv-canvas" aria-label="Plan">
          <Canvas viewOnly />
        </section>
      </ReactFlowProvider>
      {incomplete && (
        <p className="tiv-viewer__note" role="status">
          Ein Teil des Projekts ließ sich nicht laden und fehlt hier.
          <Button
            onClick={() => {
              setIncomplete(false);
            }}
          >
            Verstanden
          </Button>
        </p>
      )}
      <ShareDialog viewOnly />
      <EditNotice open={dialog === "edit"} onClose={close} onEdit={edit} />
      <ImpressumDialog open={dialog === "impressum"} onClose={close} />
    </main>
  );
}
