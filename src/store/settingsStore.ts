import { create } from "zustand";
import type { StoredSettings } from "../persistence";

export type { Mode, Theme } from "../persistence";

interface SettingsState extends StoredSettings {
  set: (patch: Partial<StoredSettings>) => void;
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
