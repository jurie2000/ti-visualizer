import { useSyncExternalStore } from "react";

const subscribe = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => {
    window.removeEventListener("hashchange", cb);
  };
};

/** Teil der Adresse hinter `#`, er wählt die Seite. */
export const useHash = () =>
  useSyncExternalStore(subscribe, () => location.hash);
