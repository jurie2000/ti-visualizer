import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  emptyTopology,
  hasUnsaved,
  useCatalog,
  useFile,
  useSettings,
  useTopology,
  useUi,
} from "../store";
import { ToastProvider } from "../ui/Toast";
import { SaveControls } from "./SaveControls";

const ui = () =>
  render(
    <ToastProvider>
      <SaveControls />
    </ToastProvider>,
  );

beforeEach(() => {
  localStorage.clear();
  useTopology.getState().reset(emptyTopology());
  useFile.getState().markSaved(useTopology.getState().topology, null);
  useSettings.getState().set({ saveSettingsWithFile: false });
});

describe("Speicherstand und Schutz", () => {
  it("Status-Icon: gespeichert grün mit Haken, geändert rot mit Punkt, jeweils auch als Text", () => {
    ui();
    const stand = screen.getByTitle(/espeichert$/);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(stand).toHaveClass("is-saved");
    expect(stand).toHaveTextContent("Gespeichert");
    act(() => {
      useTopology.getState().addNode("switch", { x: 0, y: 0 });
    });
    expect(stand).toHaveClass("is-open");
    expect(stand).toHaveTextContent("Nicht gespeichert");
    act(() => {
      useFile
        .getState()
        .markSaved(useTopology.getState().topology, "x.tiv.json");
    });
    expect(stand).toHaveClass("is-saved");
  });

  it("meldet ein unverändertes Preset nicht, ein bearbeitetes schon", () => {
    const preset = useCatalog.getState().catalog.presets[0];
    if (!preset) throw new Error("kein Preset");
    useTopology.getState().replace(preset.topology);
    useFile.getState().markSaved(useTopology.getState().topology, null);
    expect(hasUnsaved()).toBe(false);
    useTopology.getState().addNode("switch", { x: 0, y: 0 });
    expect(hasUnsaved()).toBe(true);
    useTopology.getState().undo();
    expect(hasUnsaved()).toBe(false);
  });

  it("fragt beim Schließen nur bei ungespeichertem Stand nach", () => {
    ui();
    const frei = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(frei);
    expect(frei.defaultPrevented).toBe(false);
    act(() => {
      useTopology.getState().addNode("switch", { x: 0, y: 0 });
    });
    const offen = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(offen);
    expect(offen.defaultPrevented).toBe(true);
  });

  it("Strg+S öffnet „Teilen“ bei der Datei", async () => {
    const user = userEvent.setup();
    ui();
    await user.keyboard("{Control>}s{/Control}");
    expect(useUi.getState().dialog).toBe("share-file");
  });

  it("meldet leere Fläche mit offener Datei als ungespeichert", () => {
    useTopology.getState().addNode("switch", { x: 0, y: 0 });
    useFile.getState().markSaved(useTopology.getState().topology, "a.tiv.json");
    useTopology.getState().removeNode("switch-1");
    expect(hasUnsaved()).toBe(true);
  });
});
