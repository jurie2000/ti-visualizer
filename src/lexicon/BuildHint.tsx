import { useLexicon, useScenario, useTopology, useUi } from "../store";
import { Button } from "../ui/Button";

/** Hinweis auf der leeren Fläche zu den Aktionen im Lexikon (#658). */
export function BuildHint() {
  const empty = useTopology((s) => s.topology.nodes.length === 0);
  const closed = useLexicon((s) => s.view === "closed");
  const busy = useUi((s) => s.tutorial || s.view.space);
  const scenario = useScenario((s) => s.open);
  if (!empty || !closed || busy || scenario) return null;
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
          useLexicon.getState().show("aktion");
        }}
      >
        Aktionen ansehen
      </Button>
      <p>Oder zieh ein Gerät aus der Palette auf die Fläche.</p>
    </div>
  );
}
