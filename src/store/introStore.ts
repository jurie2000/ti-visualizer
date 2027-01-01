import { create } from "zustand";

/** `welcome` kommt nur von selbst, `hint` nur nach „Überspringen“ (M-24). */
export type Intro = "welcome" | "tour" | "overview" | "hint";

const KEY = "tiv.intro";
let seen = false;

export function introSeen() {
  try {
    return seen || localStorage.getItem(KEY) === "1";
  } catch {
    return seen; // Speicher gesperrt: einmal je Sitzung
  }
}

interface IntroState {
  intro: Intro | undefined;
  /** Leiste, die für den gezeigten Schritt ausgeklappt ist. */
  rail: "left" | "right" | undefined;
  open: (intro: Intro | undefined) => void;
}

export const useIntro = create<IntroState>((set) => ({
  intro: undefined,
  rail: undefined,
  open: (intro) => {
    // Gilt ab dem Erscheinen als gesehen, auch bei Neuladen mittendrin
    if (intro === "welcome") {
      seen = true;
      try {
        localStorage.setItem(KEY, "1");
      } catch {
        /* Speicher gesperrt */
      }
    }
    set({ intro, rail: undefined });
  },
}));
