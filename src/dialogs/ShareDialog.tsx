import { useEffect, useMemo, useState } from "react";
import { showcases } from "../engine/flow/scenario";
import {
  defaultView,
  hasUnsaved,
  shareProject,
  useCatalog,
  useTopology,
  useUi,
  type SharedView,
} from "../store";
import { LIMITS, type Topology } from "../schema";
import { Dialog } from "../ui/Dialog";
import { Select } from "../ui/Select";
import { SpaceSwitch } from "../ui/SpaceSwitch";
import { Toggle } from "../ui/Toggle";
import type { QrCode } from "./qrCode";
import { ShareFile } from "./ShareFile";
import { ShareLink } from "./ShareLink";
import { ShareQr } from "./ShareQr";

const TABS = [
  ["qr", "QR-Code"],
  ["link", "Link"],
  ["file", "Datei"],
] as const;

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
  const [view, setView] = useState<SharedView>(() =>
    defaultView(topology, flows),
  );
  const [ready, setReady] = useState<{
    link: string;
    qr: QrCode | undefined;
  }>();
  const [failed, setFailed] = useState(false);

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
      <Toggle
        wide
        label="Art zu teilen"
        options={TABS}
        value={tab}
        onChange={setTab}
      />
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
        <ShareFile />
      ) : failed ? (
        <p role="alert">
          Dieser Browser kann keinen Link erzeugen. Teile das Projekt als Datei.
        </p>
      ) : !ready ? (
        <p role="status">Wird vorbereitet …</p>
      ) : tab === "qr" ? (
        ready.qr ? (
          <ShareQr qr={ready.qr} topology={topology} />
        ) : (
          <p>
            Das Projekt ist zu groß für einen QR-Code. Teile es als Link oder
            Datei.
          </p>
        )
      ) : (
        <ShareLink link={ready.link} name={topology.name} />
      )}
      <p className="tiv-share__note">
        Das Projekt steckt im Link, im Code und in der Datei selbst. Wer sie
        hat, kann es ansehen und kopieren.
      </p>
    </div>
  );
}
