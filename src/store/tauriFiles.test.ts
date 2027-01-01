import { beforeEach, describe, expect, it, vi } from "vitest";

const save = vi.fn();
const open = vi.fn();
const writeTextFile = vi.fn();
const readTextFile = vi.fn();
vi.mock("@tauri-apps/plugin-dialog", () => ({ save, open }));
vi.mock("@tauri-apps/plugin-fs", () => ({ writeTextFile, readTextFile }));

const { inTauri } = await import("./inTauri");
const { installTauriFilePickers } = await import("./tauriFiles");

type W = {
  showSaveFilePicker: (o: { suggestedName: string }) => Promise<{
    name: string;
    createWritable: () => Promise<{
      write: (d: string) => Promise<void>;
      close: () => Promise<void>;
    }>;
  }>;
  showOpenFilePicker: () => Promise<
    { name: string; getFile: () => Promise<File> }[]
  >;
};
const w = window as unknown as W;

describe("Tauri-Dateidialoge", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    installTauriFilePickers();
  });

  it("erkennt das Tauri-Fenster", () => {
    expect(inTauri()).toBe(false);
    Object.assign(window, { __TAURI_INTERNALS__: {} });
    expect(inTauri()).toBe(true);
    Reflect.deleteProperty(window, "__TAURI_INTERNALS__");
  });

  it("Speichern schreibt in den gewählten Pfad (Mac und Windows)", async () => {
    save.mockResolvedValue("C:\\Users\\a\\praxis.tiv.json");
    const handle = await w.showSaveFilePicker({
      suggestedName: "praxis.tiv.json",
    });
    expect(handle.name).toBe("praxis.tiv.json");
    const stream = await handle.createWritable();
    await stream.write("{}");
    expect(writeTextFile).not.toHaveBeenCalled();
    await stream.close();
    expect(writeTextFile).toHaveBeenCalledWith(
      "C:\\Users\\a\\praxis.tiv.json",
      "{}",
    );
  });

  it("Abbruch im Dialog ist ein AbortError", async () => {
    save.mockResolvedValue(null);
    open.mockResolvedValue(null);
    await expect(
      w.showSaveFilePicker({ suggestedName: "x" }),
    ).rejects.toMatchObject({ name: "AbortError" });
    await expect(w.showOpenFilePicker()).rejects.toMatchObject({
      name: "AbortError",
    });
  });

  it("Öffnen liest die gewählte Datei", async () => {
    open.mockResolvedValue("/Users/a/praxis.tiv.json");
    readTextFile.mockResolvedValue('{"a":1}');
    const [handle] = await w.showOpenFilePicker();
    const file = await handle?.getFile();
    expect(file?.name).toBe("praxis.tiv.json");
    expect(await file?.text()).toBe('{"a":1}');
  });
});
