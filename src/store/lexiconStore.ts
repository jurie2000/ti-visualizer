import { create } from "zustand";
import { persist } from "zustand/middleware";

export type LexiconTab = "komponenten" | "aktion";

interface Lexicon {
  /** An die Arbeitsfläche angepinnte Aktion, leer ohne Fenster. */
  pinned: string;
  mini: boolean;
  /** Letzte Stelle der Lexikon-Seite. */
  tab: LexiconTab;
  entry: string;
  query: string;
  /** Gewählte Kategorie je Reiter und Rollstand der Seite. */
  cat: string;
  actionCat: string | undefined;
  scroll: { at: string; top: number };
}

/** Stand des Lexikons (#656), überlebt das Neuladen. */
export const useLexicon = create<
  Lexicon & { patch: (p: Partial<Lexicon>) => void }
>()(
  persist(
    (set) => ({
      pinned: "",
      mini: false,
      tab: "komponenten",
      entry: "",
      query: "",
      cat: "all",
      actionCat: undefined,
      scroll: { at: "", top: 0 },
      patch: set,
    }),
    { name: "tiv-lexikon" },
  ),
);
