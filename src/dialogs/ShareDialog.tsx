import { Copy, Download, ImageDown, Share2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { showcases } from "../engine/scenario";
import {
  defaultView,
  download,
  saveToFile,
  hasUnsaved,
  shareProject,
  suggestFileName,
  useCatalog,
  useFile,
  useSettings,
  useTopology,
  useUi,
  type SharedView,
} from "../store";
import { LIMITS, type Topology } from "../schema";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { Select } from "../ui/Select";
import { SpaceSwitch } from "../ui/SpaceSwitch";
import { useToast } from "../ui/Toast";
import type { QrCode } from "./qrCode";
import "./share.css";

const TABS = [
  ["qr", "QR-Code"],
  ["link", "Link"],
  ["file", "Datei"],
] as const;
/** Ab dieser Länge kürzen manche Programme einen Link. */
const LONG_LINK = 2000;
/** Ab so vielen Modulen ist ein QR-Code für ältere Kameras schwer zu lesen. */
const DENSE = 130;

/** Projekt teilen (H-5): QR-Code, Link oder Datei, alles entsteht im Browser. */
export function ShareDialog({ viewOnly = false }: { viewOnly?: boolean }) {
  // "share-file": Strg/Cmd+S beginnt beim Reiter „Datei“
  const dialog = useUi((s) => s.dialog);
  const open = dialog === "share" || dialog === "share-file";
  const topology = useTopology((s) => s.topology);
  const close = () => {
    useUi.getState().openDialog(undefined);
  };
  return (
    <Dialog open={open} title="Projekt teilen" onClose={close}>
      {/* Eine geleerte Datei oder reine Zonen müssen sich speichern lassen */}
      {topology.nodes.length === 0 &&
      topology.zones.length === 0 &&
      !hasUnsaved() ? (
        <p>
          Hier ist noch nichts zu teilen. Setze zuerst Geräte auf die Fläche.
        </p>
      ) : (
        <Share
          topology={topology}
          viewOnly={viewOnly}
          startTab={dialog === "share-file" ? "file" : "qr"}
        />
      )}
    </Dialog>
  );
}

function Share({
  topology: stored,
  viewOnly,
  startTab,
}: {
  topology: Topology;
  viewOnly: boolean;
  startTab: (typeof TABS)[number][0];
}) {
  const catalog = useCatalog((s) => s.catalog);
  // Link und Code folgen schon beim Tippen, das Projekt erst danach
  const [name, setName] = useState(stored.name);
  const topology = useMemo(
    () => ({ ...stored, name: name.trim() }),
    [stored, name],
  );
  const flows = useMemo(
    () => showcases(topology, catalog),
    [topology, catalog],
  );
  const [tab, setTab] = useState<(typeof TABS)[number][0]>(startTab);
  // Strg/Cmd+S bei offenem Fenster wechselt zur Datei
  const [seen, setSeen] = useState(startTab);
  if (seen !== startTab) {
    setSeen(startTab);
    if (startTab === "file") setTab("file");
  }
  const withSettings = useSettings((s) => s.saveSettingsWithFile);
  const [view, setView] = useState<SharedView>(() =>
    defaultView(topology, flows),
  );
  const [ready, setReady] = useState<{
    link: string;
    qr: QrCode | undefined;
  }>();
  const [failed, setFailed] = useState(false);
  const toast = useToast();

  useEffect(() => {
    let gone = false;
    const make = async () => {
      const { link, code } = shareProject(topology, view);
      // Die Bibliothek lädt erst mit dem Fenster
      const qr =
        code && (await import("./qrCode")).qrCode(code.text, code.groups);
      if (!gone) setReady({ link, qr });
    };
    make().catch(() => {
      if (!gone) setFailed(true);
    });
    return () => {
      gone = true;
    };
  }, [topology, view]);

  const scenarios = topology.scenarios ?? [];
  const starts = [
    ...scenarios.map((s) => ({
      value: s.id,
      label: s.name,
      start: { scenario: s.id },
    })),
    ...flows.map((f) => ({
      value: f.action,
      label: f.name,
      start: { node: f.node, action: f.action },
    })),
  ];
  const { start } = view;
  const link = ready?.link ?? "";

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
  const savePicture = async (qr: QrCode) => {
    try {
      const { qrPicture } = await import("./qrCode");
      const name = suggestFileName(topology, "-qr.png");
      download(await qrPicture(qr, topology.name || "TI Visualizer"), name);
      toast.show(`Bild gespeichert: ${name}`, "done");
    } catch {
      toast.show("Das Bild ließ sich nicht speichern.", "error");
    }
  };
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
  const canSend = "share" in navigator;

  return (
    <div className="tiv-share">
      {!viewOnly && (
        <label className="tiv-share__link">
          Name des Projekts
          <input
            value={name}
            maxLength={LIMITS.name}
            placeholder="Zum Beispiel Praxis Müller"
            onChange={(e) => {
              setName(e.target.value);
            }}
            onBlur={() => {
              if (topology.name !== stored.name)
                useTopology.getState().setMeta({ name: topology.name });
            }}
          />
        </label>
      )}
      <div
        role="group"
        aria-label="Art zu teilen"
        className="tiv-theme tiv-theme--wide"
      >
        {TABS.map(([key, label]) => (
          <Button
            key={key}
            aria-pressed={tab === key}
            onClick={() => {
              setTab(key);
            }}
          >
            {label}
          </Button>
        ))}
      </div>
      {tab !== "file" && (
        <div className="tiv-share__options">
          {start ? (
            <div>
              <label htmlFor="tiv-share-start">Startet mit</label>
              <Select
                id="tiv-share-start"
                value={"scenario" in start ? start.scenario : start.action}
                options={starts}
                onChange={(value) => {
                  const next = starts.find((s) => s.value === value)?.start;
                  if (next) setView({ ...view, start: next });
                }}
              />
            </div>
          ) : (
            <p>
              Noch ist kein Ablauf möglich, das Projekt lässt sich so nur
              ansehen.
            </p>
          )}
          <div>
            <span>Ansicht</span>
            <SpaceSwitch
              space={view.space}
              onChange={(space) => {
                setView({ ...view, space });
              }}
            />
          </div>
        </div>
      )}
      {tab === "file" ? (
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
      ) : failed ? (
        <p role="alert">
          Dieser Browser kann keinen Link erzeugen. Teile das Projekt als Datei.
        </p>
      ) : !ready ? (
        <p role="status">Wird vorbereitet …</p>
      ) : tab === "qr" ? (
        ready.qr ? (
          <div className="tiv-share__qr" data-dense={ready.qr.size > DENSE}>
            <svg
              viewBox={`0 0 ${String(ready.qr.size)} ${String(ready.qr.size)}`}
              role="img"
              aria-label="QR-Code zum Projekt"
            >
              {ready.qr.shapes.map(({ path, color }) => (
                <path key={path} d={path} fill={color} />
              ))}
              {ready.qr.icon && (
                <path
                  d={ready.qr.icon.path}
                  transform={`translate(${String(ready.qr.icon.at)} ${String(ready.qr.icon.at)}) scale(${String(ready.qr.icon.scale)})`}
                  fill="none"
                  stroke={ready.qr.icon.color}
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
            </svg>
            <div className="tiv-share__part">
              <p>
                Mit der Handykamera scannen, das Projekt öffnet sich in der
                Ansicht.
              </p>
              {ready.qr.size > DENSE && (
                <p>
                  Das Projekt ist groß, der Code deshalb sehr fein. Klappt das
                  Scannen nicht, schicke den Link.
                </p>
              )}
              <Button
                variant="primary"
                onClick={() => {
                  if (ready.qr) void savePicture(ready.qr);
                }}
              >
                <ImageDown size={18} aria-hidden="true" />
                Als Bild speichern
              </Button>
            </div>
          </div>
        ) : (
          <p>
            Das Projekt ist zu groß für einen QR-Code. Teile es als Link oder
            Datei.
          </p>
        )
      ) : (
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
              Der Link ist lang. Manche Programme kürzen ihn, dann hilft der
              QR-Code oder die Datei.
            </p>
          )}
          <div className="tiv-share__buttons">
            <Button variant="primary" onClick={() => void copy()}>
              <Copy size={18} aria-hidden="true" />
              Link kopieren
            </Button>
            {canSend && (
              <Button
                onClick={() => {
                  // Abbrechen im Fenster des Systems ist kein Fehler
                  navigator
                    .share({ title: topology.name, url: link })
                    .catch(() => undefined);
                }}
              >
                <Share2 size={18} aria-hidden="true" />
                Senden
              </Button>
            )}
          </div>
        </div>
      )}
      <p className="tiv-share__note">
        Das Projekt steckt im Link, im Code und in der Datei selbst. Wer sie
        hat, kann es ansehen und kopieren.
      </p>
    </div>
  );
}
