import { create } from "zustand";
import { persist } from "zustand/middleware";

export type LexiconTab = "komponenten" | "aktion";

/** Lexikon-Karte auf der Arbeitsfläche (#656). Der letzte Stand überlebt das Neuladen. */
export const useLexicon = create<{
  view: "closed" | "open" | "mini";
  tab: LexiconTab;
  /** Gezeigte Komponente oder Aktion, leer zeigt die Liste. */
  entry: string;
  query: string;
  /** Zählt die Aufrufe von `show`, auch wenn sich sonst nichts ändert. */
  shown: number;
  show: (tab: LexiconTab, entry?: string) => void;
  patch: (p: {
    view?: "closed" | "open" | "mini";
    tab?: LexiconTab;
    entry?: string;
    query?: string;
  }) => void;
}>()(
  persist(
    (set) => ({
      view: "closed",
      tab: "komponenten",
      entry: "",
      query: "",
      shown: 0,
      show: (tab, entry = "") => {
        set((s) => ({ view: "open", tab, entry, shown: s.shown + 1 }));
      },
      patch: set,
    }),
    {
      name: "tiv-lexikon",
      partialize: ({ tab, entry, query }) => ({ tab, entry, query }),
    },
  ),
);
