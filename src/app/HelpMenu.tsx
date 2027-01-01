import {
  CircleQuestionMark,
  GraduationCap,
  Keyboard,
  Map as MapIcon,
  MessagesSquare,
  Scale,
} from "lucide-react";
import { useRef } from "react";
import { isPhone } from "../store";
import { Button } from "../ui/Button";
import { OVERVIEW_KEY } from "../ui/keys";

/** Nur mit offener Fläche und nicht am Handy (M-24, M-25). */
const INTRO = [
  { key: "tour", label: "Einführung", Icon: GraduationCap },
  { key: "overview", label: "Alle Hinweise", Icon: MessagesSquare },
] as const;

const ITEMS = [
  { key: "legend", label: "Legende", Icon: MapIcon },
  { key: "keys", label: "Tastaturkürzel", Icon: Keyboard },
  { key: "impressum", label: "Impressum", Icon: Scale },
] as const;

/** „Hilfe“ in der Kopfzeile (M-13). Auf dem Handy stehen die Einträge direkt in „Weitere Einstellungen“. */
export function HelpMenu({
  canvas,
  onOpen,
}: {
  canvas: boolean;
  onOpen: (dialog: (typeof INTRO | typeof ITEMS)[number]["key"]) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <>
      <Button
        className="tiv-help"
        aria-label="Hilfe"
        title="Hilfe"
        popoverTarget="tiv-help"
      >
        <CircleQuestionMark size={20} aria-hidden="true" />
      </Button>
      <div ref={ref} id="tiv-help" popover="auto" className="tiv-help__menu">
        {[...(canvas && !isPhone() ? INTRO : []), ...ITEMS].map(
          ({ key, label, Icon }) => (
            <Button
              key={key}
              aria-keyshortcuts={key === "keys" ? "?" : undefined}
              onClick={() => {
                // Erst schließen: Der Fokus geht an „Hilfe“, dorthin gibt ihn der Dialog zurück
                ref.current?.hidePopover();
                onOpen(key);
              }}
            >
              <Icon size={18} aria-hidden="true" />
              {label}
              {key === "overview" && (
                <kbd className="tiv-help__key">{OVERVIEW_KEY}</kbd>
              )}
            </Button>
          ),
        )}
      </div>
    </>
  );
}
