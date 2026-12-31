import type { Settings } from "../schema";

export type Theme = "light" | "dark";
export type Mode = "simple" | "advanced";

/** Einstellungen, die auf Wunsch in der Datei mitgespeichert werden (Architektur 3.1). */
export interface StoredSettings {
  theme: Theme;
  mode: Mode;
  /** Schritte pro Sekunde der Simulation. */
  simSpeed: number;
  pinnedPanels: string[];
  reduceMotion: boolean;
  tutorialProgress: number;
  saveSettingsWithFile: boolean;
}

const themeOut = { light: "hell", dark: "dunkel" } as const;
// „system“ gibt es nur noch in alten Dateien und gilt als Hell
const themeIn = { system: "light", hell: "light", dunkel: "dark" } as const;

/** Einstellungen des Stores im Format der Datei (Speichern mit Häkchen). */
export function toFileSettings(s: StoredSettings): Settings {
  return {
    theme: themeOut[s.theme],
    mode: s.mode === "advanced" ? "erweitert" : "einfach",
    simSpeed: Math.min(4, Math.max(0.25, s.simSpeed)),
    reducedMotion: s.reduceMotion,
    tutorialStep: s.tutorialProgress,
    pinnedPanels: s.pinnedPanels,
    saveSettings: s.saveSettingsWithFile,
  };
}

/** Einstellungen aus der Datei als Patch für `useSettings.set` (Öffnen nach Rückfrage). */
export function fromFileSettings(s: Settings): StoredSettings {
  return {
    theme: themeIn[s.theme],
    mode: s.mode === "erweitert" ? "advanced" : "simple",
    simSpeed: s.simSpeed,
    pinnedPanels: s.pinnedPanels,
    reduceMotion: s.reducedMotion,
    tutorialProgress: s.tutorialStep,
    saveSettingsWithFile: s.saveSettings,
  };
}
