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
const contentOf = (id: string, view: SharedView) =>
  shareProject(preset(id), view).link.split(VIEW_HASH)[1] ?? "";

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
  useOpen.setState({
    guard: undefined,
    findings: undefined,
    imported: undefined,
  });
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
    const r = await openShared(contentOf("praxis", view));
    expect(r).toEqual({ ok: true, view, incomplete: false });
    expect(useTopology.getState().topology).toEqual(preset("praxis"));
    expect(useUi.getState().view.space).toBe(true);
    // Räume und Szenarien gibt es nur in Erweitert
    expect(useSettings.getState().mode).toBe("advanced");
  });

  it("nennt bei einem kaputten Link den Grund", async () => {
    const r = await openShared("2.kaputt");
    expect(r).toMatchObject({ ok: false });
    expect(!r.ok && r.reason).toMatch(/unvollständig oder beschädigt/);
  });

  it("lässt den gesicherten eigenen Stand liegen", async () => {
    useTopology.getState().addNode("pc", { x: 0, y: 0 });
    await saveNow();
    const before = await idb.get<string>("autosave");
    await openShared(contentOf("klinikum", { space: false }));
    expect(await idb.get("autosave")).toBe(before);
  });

  it("„Kopie bearbeiten“ fragt vor dem Ersetzen nach dem eigenen Stand", async () => {
    useTopology.getState().addNode("pc", { x: 0, y: 0 });
    await saveNow();
    useTopology.getState().reset(emptyTopology());
    sessionStorage.setItem(
      "tiv-kopie",
      contentOf("klinikum", { space: false }),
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

describe("Kopie im Editor öffnen (H-7)", () => {
  it("öffnet ohne eigenen Stand sofort, meldet Befunde und bleibt ohne Räume in Einfach", async () => {
    const node = { type: "pc", fault: false, position: { x: 0, y: 0 } };
    const topology = {
      ...emptyTopology(),
      name: "Kopie",
      nodes: [
        { ...node, id: "pc1" },
        { ...node, id: "x", type: "gibtEsNicht" },
      ],
    };
    const { link } = shareProject(topology, { space: false });
    sessionStorage.setItem("tiv-kopie", link.split(VIEW_HASH)[1] ?? "");
    const restored = vi.fn();
    await openCopy(restored);
    expect(restored).not.toHaveBeenCalled();
    expect(useTopology.getState().topology.nodes.map((n) => n.id)).toEqual([
      "pc1",
    ]);
    expect(useSettings.getState().mode).toBe("simple");
    const { findings, imported } = useOpen.getState();
    expect(findings).toMatchObject({
      fileName: "kopie.tiv.json",
      list: [{ code: "unbekannterTyp" }],
    });
    expect(imported).toBe(findings);
    expect(sessionStorage.getItem("tiv-kopie")).toBeNull();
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
      expect(location.hash).toMatch(/^#\/ansehen\/2\./);
    });
    expect(sessionStorage.getItem("tiv-modellieren")).toBeNull();
  });

  it("führt ohne Projekt zur Startseite", () => {
    leaveEditor();
    expect(location.hash).toBe("#/");
    expect(sessionStorage.getItem("tiv-modellieren")).toBeNull();
  });
});
