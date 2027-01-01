import {
  ArrowLeft,
  BookOpen,
  Ellipsis,
  Eye,
  Network,
  Share2,
} from "lucide-react";
import { useEffect, useState, type ComponentProps } from "react";
import { isPhone, leaveEditor, useLexicon, useUi } from "../store";
import { Button } from "../ui/Button";
import { lexiconHref } from "../ui/lexiconHash";
import { ThemeToggle } from "../ui/ThemeToggle";
import { EditShortcuts } from "./EditShortcuts";
import { HelpMenu } from "./HelpMenu";
import { ModeSwitch } from "./ModeSwitch";
import { SaveControls } from "./SaveControls";

export function AppHeader({
  started,
  lexicon,
  onHome,
  onHelp,
}: {
  started: boolean;
  lexicon: boolean;
  onHome: () => void;
  onHelp: ComponentProps<typeof HelpMenu>["onOpen"];
}) {
  // Auf dem Handy liegen die Knöpfe der Kopfzeile in einem Menü (M-11)
  const [more, setMore] = useState(false);
  const { tab, entry, pinned, mini } = useLexicon();
  const pinOpen = started && pinned !== "" && !mini;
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
  return (
    <header className="tiv-header">
      <h1>
        <button
          type="button"
          className="tiv-home"
          aria-label="TI Visualizer, zur Startansicht"
          title="Zur Startansicht"
          onClick={onHome}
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
          // Auf das angepinnte Fenster zeigt der Knopf mit dessen Spitze
          <a
            className={`tiv-btn tiv-btn--${pinOpen ? "primary" : "ghost"}`}
            href={
              started && pinned
                ? lexiconHref("aktion", pinned)
                : lexiconHref(tab, entry)
            }
            data-lexicon
          >
            <BookOpen size={16} aria-hidden="true" />
            Lexikon
          </a>
        )}
        <ThemeToggle />
        <HelpMenu canvas={started && !lexicon} onOpen={onHelp} />
      </div>
    </header>
  );
}
