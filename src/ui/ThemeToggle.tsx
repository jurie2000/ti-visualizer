import { useEffect } from "react";
import { useSettings, type Theme } from "../store";
import { Toggle } from "./Toggle";

const OPTIONS: [Theme, string][] = [
  ["light", "Hell"],
  ["dark", "Dunkel"],
];

export function ThemeToggle() {
  const theme = useSettings((s) => s.theme);
  const set = useSettings((s) => s.set);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  return (
    <Toggle
      label="Farbschema"
      options={OPTIONS}
      value={theme}
      onChange={(theme) => {
        set({ theme });
      }}
    />
  );
}
