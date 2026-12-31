import { useSettings, type Mode } from "../store";
import { Toggle } from "../ui/Toggle";

const OPTIONS: [Mode, string][] = [
  ["simple", "Einfach"],
  ["advanced", "Erweitert"],
];

/** Wechselt die Darstellung (Regelwerk 11). Der Modus gehört zu den Einstellungen, nicht zur Topologie. */
export function ModeSwitch() {
  const mode = useSettings((s) => s.mode);
  const set = useSettings((s) => s.set);
  return (
    <Toggle
      label="Modus"
      options={OPTIONS}
      value={mode}
      onChange={(mode) => {
        set({ mode });
      }}
    />
  );
}
