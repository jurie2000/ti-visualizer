import { useLexicon, useScenario, useTopology, useUi } from "../store";
import { Button } from "../ui/Button";
import { ACTION_HASH } from "../ui/lexiconHash";

/** Hinweis auf der leeren Fläche zu den Aktionen im Lexikon (#658). */
export function BuildHint() {
  const empty = useTopology((s) => s.topology.nodes.length === 0);
  const unpinned = useLexicon((s) => s.pinned === "");
  const busy = useUi((s) => s.tutorial || s.view.space);
  const scenario = useScenario((s) => s.open);
  if (!empty || !unpinned || busy || scenario) return null;
  return (
    <div className="tiv-buildhint">
      <h2>Möchtest du etwas bauen?</h2>
      <p>
        Im Lexikon steht zu jeder Aktion, welche Geräte und Verbindungen du
        dafür brauchst.
      </p>
      <Button
        className="tiv-btn--primary"
        onClick={() => {
          location.hash = ACTION_HASH;
        }}
      >
        Aktionen ansehen
      </Button>
      <p>Oder zieh ein Gerät aus der Palette auf die Fläche.</p>
    </div>
  );
}
