import type { FileSystemFileHandleLike } from "./fileStore";
import type { OpenHandle } from "./openFile";

const FILTER = { name: "TI-Visualizer-Topologie", extensions: ["json"] };

const abbruch = () => new DOMException("Abgebrochen", "AbortError");

/** Läuft die App im Tauri-Fenster (Mac, Windows)? */
export const inTauri = () => "__TAURI_INTERNALS__" in window;

function handleFor(path: string): OpenHandle {
  const name = path.split(/[\\/]/).pop() ?? path;
  return {
    name,
    createWritable: () => {
      let text = "";
      return Promise.resolve({
        write: (data: string) => {
          text = data;
          return Promise.resolve();
        },
        close: async () => {
          const { writeTextFile } = await import("@tauri-apps/plugin-fs");
          await writeTextFile(path, text);
        },
      });
    },
    getFile: async () => {
      const { readTextFile } = await import("@tauri-apps/plugin-fs");
      return new File([await readTextFile(path)], name);
    },
  };
}

/**
 * Stellt `showSaveFilePicker` und `showOpenFilePicker` mit den Systemdialogen
 * von Tauri bereit. `fileStore` und `openFile` brauchen dann keinen eigenen
 * Zweig: Strg+S schreibt wie in Chrome in dieselbe Datei zurück.
 */
export function installTauriFilePickers() {
  const w = window as {
    showSaveFilePicker?: unknown;
    showOpenFilePicker?: unknown;
  };
  w.showSaveFilePicker = async (options: {
    suggestedName: string;
  }): Promise<FileSystemFileHandleLike> => {
    const { save } = await import("@tauri-apps/plugin-dialog");
    const path = await save({
      defaultPath: options.suggestedName,
      filters: [FILTER],
    });
    if (!path) throw abbruch();
    return handleFor(path);
  };
  w.showOpenFilePicker = async (): Promise<OpenHandle[]> => {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const path = await open({ multiple: false, filters: [FILTER] });
    if (!path) throw abbruch();
    return [handleFor(path)];
  };
}
