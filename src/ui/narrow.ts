import { useSyncExternalStore } from "react";

/** Wie in app/styles/shell.css: darunter gibt es keine Schienen und keine Inseln (M-15). */
const query = () => matchMedia("(max-width: 1100px)");

export const isNarrow = () => query().matches;

export const useNarrow = () =>
  useSyncExternalStore((cb) => {
    const q = query();
    q.addEventListener("change", cb);
    return () => {
      q.removeEventListener("change", cb);
    };
  }, isNarrow);
