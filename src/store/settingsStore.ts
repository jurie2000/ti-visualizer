import { create } from "zustand";

export type Theme = "light" | "dark";
export type Mode = "simple" | "advanced";

/** Einstellungen, die auf Wunsch in der Datei mitgespeichert werden (Architektur 3.1). */
export interface SettingsState {
  theme: Theme;
  mode: Mode;
  /** Schritte pro Sekunde der Simulation. */
  simSpeed: number;
  pinnedPanels: string[];
  reduceMotion: boolean;
  tutorialProgress: number;
  saveSettingsWithFile: boolean;
  set: (patch: Partial<Omit<SettingsState, "set">>) => void;
}

export const useSettings = create<SettingsState>((set) => ({
  theme: "light",
  mode: "simple",
  simSpeed: 1,
  pinnedPanels: [],
  reduceMotion: false,
  tutorialProgress: 0,
  saveSettingsWithFile: false,
  set,
}));
