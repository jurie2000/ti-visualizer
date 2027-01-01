import { ReactFlowProvider } from "@xyflow/react";
import { Clapperboard, Compass, Eye, Info, ShieldCheck } from "lucide-react";
import {
  Suspense,
  lazy,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
} from "react";
import { Canvas } from "../canvas/Canvas";
import { AutosaveDialog } from "../dialogs/AutosaveDialog";
import { ImportFindingsDialog } from "../dialogs/ImportFindingsDialog";
import { OpenDialog } from "../dialogs/OpenDialog";
import { ShareDialog } from "../dialogs/ShareDialog";
import { UnsavedGuardDialog } from "../dialogs/UnsavedGuardDialog";
import { ShortcutsDialog } from "../dialogs/ShortcutsDialog";
import { PlugCardDialog, plugCardNode } from "../dialogs/PlugCardDialog";
import { ImpressumDialog } from "../dialogs/ImpressumDialog";
import { LegendDialog } from "../dialogs/LegendDialog";
import { availableActions } from "../engine/flow/actions";
import { DetailPanel } from "../panels/DetailPanel";
import { PalettePanel, usePaletteRail } from "../panels/PalettePanel";
import { ALL } from "../panels/Palette";
import { SecurityPanel } from "../panels/SecurityPanel";
import { ViewPanel } from "../panels/ViewPanel";
import {
  openCopy,
  startAutosave,
  useCatalog,
  useIntro,
  useOpen,
  useScenario,
  useSettings,
  useTopology,
  useUi,
} from "../store";
import { ToastProvider } from "../ui/Toast";
import { AppHeader } from "./AppHeader";
import { OverlayBar } from "./OverlayBar";
import { BuildHint } from "../lexicon/BuildHint";
import { LexiconCard } from "../lexicon/LexiconCard";
import { LexiconPage } from "../lexicon/LexiconPage";
import { LEXICON_HASH } from "../ui/lexiconHash";
import { PRESETS_HASH, PresetLibrary } from "./PresetLibrary";
import { SidePanel } from "../panels/SidePanel";
import { UpdateHint } from "../ui/PwaHints";
import { StartScreen } from "./StartScreen";
import { useOverlay } from "./useOverlay";
import { useIntroStart } from "./useIntroStart";
import { useHash } from "../ui/useHash";

/** Lädt wie die 3D-Bibliothek erst beim Öffnen der Ansicht (R-1). */
const ActionsPanel = lazy(() => import("../panels/ActionsPanel"));
const Intro = lazy(() => import("../intro/Intro"));

export function App() {
  const [help, setHelp] = useState<"legend" | "keys" | "impressum" | null>(
    null,
  );
  const hash = useHash();
  const lexicon = hash === LEXICON_HASH || hash.startsWith(`${LEXICON_HASH}/`);
  const library = hash === PRESETS_HASH;
  const [started, setStarted] = useState(false);
  const advanced = useSettings((x) => x.mode === "advanced");
  const multi = useUi((s) => s.multi);
  const guide = useUi((s) => s.guide !== undefined);
  const selection = useUi((s) => s.selection);
  // In 3D lässt sich nichts ablegen, statt der Palette stehen dort die Aktionen (R-1, R-20)
  const space = useUi((s) => s.view.space);
  const catalog = useCatalog((s) => s.catalog);
  const idle = useTopology(({ topology }) => {
    const node =
      space &&
      selection?.kind === "node" &&
      topology.nodes.find((n) => n.id === selection.id);
    return !!node && availableActions(node, topology, catalog).length === 0;
  });
  /** Öffnet das Detailpanel von selbst, in 3D nur Geräte und Kabel ohne Aktionen (R-8). */
  const detail =
    !multi && (!space || idle || selection?.kind === "edge")
      ? selection
      : undefined;
  const plugging = useUi((s) => plugCardNode(s.dialog) !== undefined);
  const paletteRail = usePaletteRail();
  const { overlay, setOverlay, closeOverlay } = useOverlay({
    selection,
    detail,
    space,
  });
  useIntroStart(started && !lexicon && !library);
  const intro = useIntro((s) => s.intro !== undefined);
  // Beim Ansichtswechsel verschwindet der bediente Button: Fokus auf den neuen Hauptbereich (D10)
  const mainRef = useRef<HTMLElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else mainRef.current?.focus();
  }, [started, library]);

  // Datei oder Preset wurde eingesetzt (auch per Drop oder aus dem Schutzdialog): zur Arbeitsfläche
  useEffect(
    () =>
      useOpen.subscribe((s, prev) => {
        if (s.opened === prev.opened) return;
        // Sonst führt ein Reload der Arbeitsfläche wieder in die Bibliothek (#225)
        if (location.hash === PRESETS_HASH) location.hash = "";
        setStarted(true);
      }),
    [],
  );

  // Autosave: letzten Stand prüfen, danach entprellt mitsichern (T-304)
  useEffect(() => {
    let off: (() => void) | undefined;
    let gone = false;
    const onRestored = () => {
      setStarted(true);
    };
    void startAutosave(onRestored).then((stop) => {
      if (gone) stop();
      else off = stop;
      void openCopy(onRestored);
    });
    return () => {
      gone = true;
      off?.();
    };
  }, []);

  const detailRail: ComponentProps<typeof SidePanel>["rail"] = [
    { label: "Auswahl", icon: Info },
    { label: "Ansicht", icon: Eye },
    { label: "Sicherheit prüfen", icon: ShieldCheck },
    ...(advanced && !space
      ? [
          {
            label: "Szenario",
            icon: Clapperboard,
            onClick: () => {
              useScenario.getState().setOpen(true);
            },
          },
        ]
      : []),
    ...(guide
      ? [
          {
            label: "Begleitkarte",
            icon: Compass,
            onClick: () => {
              useUi.getState().setGuideView("open");
            },
          },
        ]
      : []),
  ];

  return (
    <ToastProvider>
      <div className="tiv-shell" data-canvas={started && !lexicon}>
        <AppHeader
          started={started}
          lexicon={lexicon}
          onHome={() => {
            if (lexicon || library) location.hash = "";
            setStarted(false);
          }}
          onHelp={(key) => {
            if (key === "tour" || key === "overview")
              useIntro.getState().open(key);
            else setHelp(key);
          }}
        />
        <p className="tiv-smallhint" role="note">
          Der Baukasten ist für größere Bildschirme gedacht. Presets und Dateien
          lassen sich trotzdem ansehen und abspielen.
        </p>
        {lexicon && (
          <LexiconPage
            entry={hash.slice(LEXICON_HASH.length + 1)}
            canPin={started}
          />
        )}
        <div className="tiv-view" hidden={lexicon}>
          <ReactFlowProvider>
            {!started ? (
              <main
                ref={mainRef}
                tabIndex={-1}
                className="tiv-main tiv-main--start"
              >
                {library ? (
                  <PresetLibrary />
                ) : (
                  <StartScreen
                    onResume={() => {
                      useUi.getState().setTutorial(true);
                      setStarted(true);
                    }}
                  />
                )}
              </main>
            ) : (
              <main ref={mainRef} tabIndex={-1} className="tiv-main">
                {space ? (
                  // Hält der Leiste den Platz frei, sonst springt die Szene beim Nachladen
                  <Suspense
                    fallback={<div className="tiv-side tiv-side--left" />}
                  >
                    <ActionsPanel
                      overlayOpen={overlay === "palette"}
                      onStarted={closeOverlay}
                    />
                  </Suspense>
                ) : (
                  <SidePanel
                    side="left"
                    id="palette"
                    label="Palette"
                    overlay={overlay === "palette" ? ALL : undefined}
                    rail={paletteRail}
                  >
                    {(menu, close) => (
                      <PalettePanel
                        menu={menu}
                        onAdded={closeOverlay}
                        onDropped={close}
                      />
                    )}
                  </SidePanel>
                )}
                <section className="tiv-canvas" aria-label="Canvas">
                  <OverlayBar
                    space={space}
                    rail={detailRail}
                    overlay={overlay}
                    setOverlay={setOverlay}
                  />
                  <Canvas />
                  <BuildHint />
                  <LexiconCard />
                </section>
                <SidePanel
                  side="right"
                  id="detail"
                  label="Detailpanel"
                  overlay={
                    overlay === "palette" ? undefined : (overlay ?? undefined)
                  }
                  autoOpen={detail}
                  hold={plugging}
                  rail={detailRail}
                >
                  {(menu) =>
                    menu === "Ansicht" ? (
                      <ViewPanel />
                    ) : menu === "Sicherheit prüfen" ? (
                      <SecurityPanel onShow={closeOverlay} />
                    ) : (
                      <DetailPanel />
                    )
                  }
                </SidePanel>
              </main>
            )}
          </ReactFlowProvider>
        </div>
        <UpdateHint />
        {intro && (
          <Suspense>
            <Intro />
          </Suspense>
        )}
        <PlugCardDialog />
        <OpenDialog />
        <ShareDialog />
        <UnsavedGuardDialog />
        <ImportFindingsDialog />
        <AutosaveDialog
          onRestored={() => {
            setStarted(true);
          }}
        />
        <LegendDialog
          open={help === "legend"}
          onClose={() => {
            setHelp(null);
          }}
        />
        <ShortcutsDialog
          open={help === "keys"}
          onChange={(open) => {
            setHelp(open ? "keys" : null);
          }}
        />
        <ImpressumDialog
          open={help === "impressum"}
          onClose={() => {
            setHelp(null);
          }}
        />
      </div>
    </ToastProvider>
  );
}
