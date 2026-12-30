import { ReactFlowProvider } from "@xyflow/react";
import {
  ArrowLeft,
  BookOpen,
  Clapperboard,
  Compass,
  Ellipsis,
  Eye,
  Info,
  LayoutGrid,
  Network,
  Play,
  Share2,
  ShieldCheck,
} from "lucide-react";
import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
} from "react";
import { flushSync } from "react-dom";
import { Canvas } from "../canvas/Canvas";
import { AutosaveDialog } from "../dialogs/AutosaveDialog";
import { ImportFindingsDialog } from "../dialogs/ImportFindingsDialog";
import { OpenDialog } from "../dialogs/OpenDialog";
import { SaveDialog } from "../dialogs/SaveDialog";
import { ShareDialog } from "../dialogs/ShareDialog";
import { UnsavedGuardDialog } from "../dialogs/UnsavedGuardDialog";
import { ShortcutsDialog } from "../dialogs/ShortcutsDialog";
import { PlugCardDialog } from "../dialogs/PlugCardDialog";
import { ImpressumDialog } from "../dialogs/ImpressumDialog";
import { LegendDialog } from "../dialogs/LegendDialog";
import { availableActions } from "../engine/actions";
import { DetailPanel } from "../panels/DetailPanel";
import { PalettePanel, usePaletteRail } from "../panels/PalettePanel";
import { ALL } from "../panels/Palette";
import { SecurityPanel } from "../panels/SecurityPanel";
import { ViewPanel } from "../panels/ViewPanel";
import {
  isPhone,
  leaveEditor,
  openCopy,
  simLocked,
  startAutosave,
  useCatalog,
  useOpen,
  useScenario,
  useSettings,
  useSim,
  useTopology,
  useUi,
} from "../store";
import { Button } from "../ui/Button";
import { ToastProvider } from "../ui/Toast";
import { EditShortcuts } from "./EditShortcuts";
import { HelpMenu } from "./HelpMenu";
import { LexiconPage } from "./LexiconPage";
import { LEXICON_HASH } from "./lexiconHash";
import { PRESETS_HASH, PresetLibrary } from "./PresetLibrary";
import { ModeSwitch } from "./ModeSwitch";
import { isNarrow } from "./narrow";
import { OPEN_MS, SidePanel, usePressed } from "./SidePanel";
import { UpdateHint } from "./PwaHints";
import { SaveControls } from "./SaveControls";
import { StartScreen } from "./StartScreen";
import { ThemeToggle } from "./ThemeToggle";
import "./app.css";
import "./islands.css";

/** Lädt wie die 3D-Bibliothek erst beim Öffnen der Ansicht (R-1). */
const ActionsPanel = lazy(() => import("../panels/ActionsPanel"));

/** Menüs der rechten Leiste (M-2). */
const DETAIL_MENUS = ["Auswahl", "Ansicht", "Sicherheit prüfen"] as const;

const onHash = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => {
    window.removeEventListener("hashchange", cb);
  };
};

export function App() {
  const [help, setHelp] = useState<"legend" | "keys" | "impressum" | null>(
    null,
  );
  const hash = useSyncExternalStore(onHash, () => location.hash);
  const lexicon = hash === LEXICON_HASH || hash.startsWith(`${LEXICON_HASH}/`);
  const library = hash === PRESETS_HASH;
  const [started, setStarted] = useState(false);
  // Auf dem Handy liegen die Knöpfe der Kopfzeile in einem Menü (M-11)
  const [more, setMore] = useState(false);
  useEffect(() => {
    if (!more) return;
    const onClick = (e: MouseEvent) => {
      // Die Umschalter lassen sich nacheinander stellen
      if (!(e.target as Element).closest(".tiv-more, .tiv-header .tiv-theme"))
        setMore(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setMore(false);
      document.querySelector<HTMLElement>(".tiv-more")?.focus();
    };
    // Die Fläche hält `click` bei Gesten zurück
    document.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [more]);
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
  const plugging = useUi((s) => s.dialog?.startsWith("plugCard:") ?? false);
  const paletteRail = usePaletteRail();
  // Unter 1100 px sind Palette und Detailpanel Überlagerungen (T-703)
  const [overlay, setOverlay] = useState<
    "palette" | (typeof DETAIL_MENUS)[number] | null
  >(null);
  const overlayDetail = overlay === "palette" ? null : overlay;
  const closeOverlay = useCallback(() => {
    setOverlay(null);
  }, []);
  // Eine neue Auswahl öffnet ihr Menü auch als Überlagerung (M-2, #527)
  const pressed = usePressed();
  const target = detail
    ? "Auswahl"
    : space && selection?.kind === "node"
      ? "palette"
      : undefined;
  // Sonst läge sie über dem Namen, der gerade im Plan bearbeitet wird (B-24)
  const naming = useUi((s) => s.naming !== undefined);
  useEffect(() => {
    if (!selection || !target || naming) return;
    const t = window.setTimeout(() => {
      if (pressed.current || !isNarrow()) return;
      if (target === "palette" && simLocked(useSim.getState().sim)) return;
      setOverlay(target);
    }, OPEN_MS);
    return () => {
      window.clearTimeout(t);
      setOverlay((o) => (o === target ? null : o));
    };
  }, [selection, target, naming, pressed]);
  // Simulation (#446) und Verbinden (M-9) brauchen die Fläche unter der Überlagerung
  useEffect(() => {
    const offSim = useSim.subscribe((s, prev) => {
      if (simLocked(s.sim) && !simLocked(prev.sim)) setOverlay(null);
    });
    const offConnect = useUi.subscribe((s, prev) => {
      if (s.connectPort && !prev.connectPort) setOverlay(null);
    });
    const offMenu = useUi.subscribe(({ menu }, prev) => {
      const name = DETAIL_MENUS.find((m) => m === menu?.name);
      if (name && menu !== prev.menu && isNarrow()) setOverlay(name);
    });
    return () => {
      offSim();
      offConnect();
      offMenu();
    };
  }, []);
  useEffect(() => {
    if (!overlay) return;
    const onKey = (e: KeyboardEvent) => {
      // Nur aus der Überlagerung selbst; Dialoge, Verbinden und Menüs behalten ihr Escape
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (
        !(e.target as Element).closest(
          ".tiv-palette, .tiv-detail, .tiv-overlaybar",
        )
      )
        return;
      document
        .querySelector<HTMLElement>('.tiv-overlaybar [aria-expanded="true"]')
        ?.focus();
      setOverlay(null);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [overlay]);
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
        <header className="tiv-header">
          <h1>
            <button
              type="button"
              className="tiv-home"
              aria-label="TI Visualizer, zur Startansicht"
              title="Zur Startansicht"
              onClick={() => {
                if (lexicon || library) location.hash = "";
                setStarted(false);
              }}
            >
              <span className="tiv-home__logo" aria-hidden="true">
                <Network size={19} />
              </span>
              <span className="tiv-home__name">TI Visualizer</span>
            </button>
          </h1>
          <Button
            className="tiv-more"
            aria-label="Weitere Einstellungen"
            aria-expanded={more}
            onClick={() => {
              setMore(!more);
            }}
          >
            <Ellipsis size={20} aria-hidden="true" />
          </Button>
          <div className="tiv-header__actions" data-open={more}>
            {isPhone() && (
              <Button className="tiv-share-open" onClick={leaveEditor}>
                <Eye size={16} aria-hidden="true" />
                Nur ansehen
              </Button>
            )}
            {started && <EditShortcuts />}
            {/* Bleibt gemountet (Strg+S, Schutz vor Verlust beim Schließen), nur ausgeblendet (#157) */}
            <span hidden={!started}>
              <SaveControls />
            </span>
            {started && (
              <Button
                className="tiv-share-open"
                onClick={() => {
                  useUi.getState().openDialog("share");
                }}
              >
                <Share2 size={16} aria-hidden="true" />
                Teilen
              </Button>
            )}
            {started && <ModeSwitch />}
            {lexicon ? (
              <a className="tiv-btn tiv-btn--primary" href="#/">
                <ArrowLeft size={16} aria-hidden="true" />
                {started ? "Zurück zum Canvas" : "Zurück zur Startansicht"}
              </a>
            ) : (
              <a className="tiv-btn tiv-btn--ghost" href={LEXICON_HASH}>
                <BookOpen size={16} aria-hidden="true" />
                Lexikon
              </a>
            )}
            <ThemeToggle />
            <HelpMenu onOpen={setHelp} />
          </div>
        </header>
        <p className="tiv-smallhint" role="note">
          Der Baukasten ist für größere Bildschirme gedacht. Presets und Dateien
          lassen sich trotzdem ansehen und abspielen.
        </p>
        {lexicon && <LexiconPage entry={hash.slice(LEXICON_HASH.length + 1)} />}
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
                  <div className="tiv-overlaybar">
                    {[
                      {
                        label: space ? "Aktionen" : "Palette",
                        icon: space ? Play : LayoutGrid,
                      },
                      ...detailRail,
                    ].map((r, i) => {
                      const key =
                        i === 0
                          ? "palette"
                          : DETAIL_MENUS.find((m) => m === r.label);
                      return (
                        <Button
                          key={r.label}
                          aria-expanded={key && overlay === key}
                          onClick={() => {
                            if (!key) {
                              setOverlay(null);
                              r.onClick?.();
                              return;
                            }
                            // Erst sichtbar nimmt die Überlagerung den Fokus an
                            flushSync(() => {
                              setOverlay(overlay === key ? null : key);
                            });
                            document
                              .querySelector<HTMLElement>(
                                '.tiv-main aside[data-open="true"]',
                              )
                              ?.focus();
                          }}
                        >
                          <r.icon size={20} aria-hidden="true" />
                          <span>{r.label}</span>
                        </Button>
                      );
                    })}
                  </div>
                  <Canvas />
                </section>
                <SidePanel
                  side="right"
                  id="detail"
                  label="Detailpanel"
                  overlay={overlayDetail ?? undefined}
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
        <PlugCardDialog />
        <OpenDialog />
        <SaveDialog />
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
