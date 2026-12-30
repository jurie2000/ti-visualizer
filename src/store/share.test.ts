import "fake-indexeddb/auto";
import * as idb from "idb-keyval";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  emptyTopology,
  leaveEditor,
  openCopy,
  openShared,
  resolveGuard,
  saveNow,
  shareProject,
  startAutosave,
  surface,
  useAutosave,
  useCatalog,
  useOpen,
  useSettings,
  useTopology,
  useUi,
  VIEW_HASH,
  type SharedView,
} from ".";

const preset = (id: string) => {
  const p = useCatalog.getState().catalog.presets.find((x) => x.id === id);
  if (!p) throw new Error(id);
  return p.topology;
};
const contentOf = async (id: string, view: SharedView) =>
  (await shareProject(preset(id), view)).link.split(VIEW_HASH)[1] ?? "";

const phone = (coarse: boolean, width: number, height: number) => {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) =>
      ({ matches: coarse && query === "(pointer: coarse)" }) as MediaQueryList,
  );
  vi.stubGlobal("screen", { width, height });
};

let stop: (() => void) | undefined;
beforeEach(async () => {
  await idb.clear();
  sessionStorage.clear();
  location.hash = "";
  useAutosave.setState({ start: undefined, failed: false });
  useOpen.setState({ guard: undefined });
  useSettings.getState().set({ mode: "simple" });
  useTopology.getState().reset(emptyTopology());
});
afterEach(() => {
  stop?.();
  stop = undefined;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Projekt teilen (H-6, H-7)", () => {
  it("öffnet dasselbe Projekt mit Ablauf und Ansicht", async () => {
    const view = {
      start: { node: "pc1", action: "eau-senden" },
      space: true,
    };
    const r = await openShared(await contentOf("praxis", view));
    expect(r).toEqual({ ok: true, view, incomplete: false });
    expect(useTopology.getState().topology).toEqual(preset("praxis"));
    expect(useUi.getState().view.space).toBe(true);
    // Räume und Szenarien gibt es nur in Erweitert
    expect(useSettings.getState().mode).toBe("advanced");
  });

  it("nennt bei einem kaputten Link den Grund", async () => {
    const r = await openShared("1.kaputt");
    expect(r).toMatchObject({ ok: false });
    expect(!r.ok && r.reason).toMatch(/unvollständig oder beschädigt/);
  });

  it("lässt den gesicherten eigenen Stand liegen", async () => {
    useTopology.getState().addNode("pc", { x: 0, y: 0 });
    await saveNow();
    const before = await idb.get<string>("autosave");
    await openShared(await contentOf("klinikum", { space: false }));
    expect(await idb.get("autosave")).toBe(before);
  });

  it("„Kopie bearbeiten“ fragt vor dem Ersetzen nach dem eigenen Stand", async () => {
    useTopology.getState().addNode("pc", { x: 0, y: 0 });
    await saveNow();
    useTopology.getState().reset(emptyTopology());
    sessionStorage.setItem(
      "tiv-kopie",
      await contentOf("klinikum", { space: false }),
    );
    const restored = vi.fn();
    stop = await startAutosave(restored);
    await openCopy(restored);
    expect(restored).toHaveBeenCalledOnce();
    expect(useOpen.getState().guard).toBeDefined();
    expect(useTopology.getState().topology.nodes).toHaveLength(1);

    await resolveGuard("discard");
    expect(useTopology.getState().topology).toEqual(preset("klinikum"));
    expect(useSettings.getState().mode).toBe("advanced");
  });
});

describe("Oberfläche wählen (H-1, H-8)", () => {
  it.each([
    ["Handy", true, 390, 844, "", "viewer"],
    ["Handy quer", true, 844, 390, "", "viewer"],
    ["Handy im Lexikon", true, 390, 844, "#/lexikon", "editor"],
    ["iPad mini", true, 744, 1133, "", "editor"],
    ["Computer mit kleinem Bildschirm", false, 500, 400, "", "editor"],
    ["Computer mit Link", false, 1440, 900, "#/ansehen/1.x", "viewer"],
  ])("%s", (_, coarse, width, height, hash, expected) => {
    phone(coarse, width, height);
    location.hash = hash;
    expect(surface()).toBe(expected);
  });

  it("bleibt nach „Trotzdem modellieren“ im Editor", () => {
    phone(true, 390, 844);
    sessionStorage.setItem("tiv-modellieren", "1");
    expect(surface()).toBe("editor");
  });
});

describe("Zurück aus dem Editor auf dem Handy (H-8)", () => {
  beforeEach(() => {
    sessionStorage.setItem("tiv-modellieren", "1");
    location.hash = "#/modellieren";
  });

  it("zeigt das eigene Projekt in der Ansicht", async () => {
    useTopology.getState().reset(preset("praxis"));
    leaveEditor();
    await vi.waitFor(() => {
      expect(location.hash).toMatch(/^#\/ansehen\/1\./);
    });
    expect(sessionStorage.getItem("tiv-modellieren")).toBeNull();
  });

  it("führt ohne Projekt zur Startseite", () => {
    leaveEditor();
    expect(location.hash).toBe("#/");
    expect(sessionStorage.getItem("tiv-modellieren")).toBeNull();
  });
});
