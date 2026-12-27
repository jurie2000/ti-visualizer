import "fake-indexeddb/auto";
import * as idb from "idb-keyval";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAutosave } from "./autosave";
import { applyUpdate, startAutosave, usePwa } from "./pwa";
import { emptyTopology, useTopology } from "./topologyStore";

vi.mock("idb-keyval", { spy: true });

describe("Neue Version laden (#529)", () => {
  let stop: (() => void) | undefined;
  beforeEach(async () => {
    await idb.clear();
    sessionStorage.clear();
    useAutosave.setState({ start: undefined, failed: false });
    usePwa.setState({ update: undefined, reloading: false });
    useTopology.getState().reset(emptyTopology());
  });
  afterEach(() => {
    stop?.();
    vi.restoreAllMocks();
  });

  it("sichert den Aufbau und holt ihn nach dem Laden ohne Rückfrage", async () => {
    useTopology.getState().addNode("pc", { x: 0, y: 0 });
    const update = vi.fn();
    usePwa.setState({ update });
    await applyUpdate();
    expect(update).toHaveBeenCalledOnce();
    expect(usePwa.getState().reloading).toBe(true);

    // Neu geladen: leerer Stand, dann der gesicherte
    useTopology.getState().reset(emptyTopology());
    const restored = vi.fn();
    stop = await startAutosave(restored);
    expect(restored).toHaveBeenCalledOnce();
    expect(useTopology.getState().topology.nodes).toHaveLength(1);
    expect(useAutosave.getState().start).toBeUndefined();
  });

  it("bleibt bei der alten Version, wenn das Sichern fehlschlägt", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.mocked(idb.set).mockRejectedValueOnce(new Error("Speicher voll"));
    const update = vi.fn();
    usePwa.setState({ update });
    await applyUpdate();
    expect(update).not.toHaveBeenCalled();
    expect(usePwa.getState().update).toBe(update);
    expect(useAutosave.getState().failed).toBe(true);
  });

  it("fragt nach einem gewöhnlichen Start weiter nach", async () => {
    useTopology.getState().addNode("pc", { x: 0, y: 0 });
    await applyUpdate();
    sessionStorage.clear();
    const restored = vi.fn();
    stop = await startAutosave(restored);
    expect(restored).not.toHaveBeenCalled();
    expect(useAutosave.getState().start?.kind).toBe("wiederherstellen");
  });
});
