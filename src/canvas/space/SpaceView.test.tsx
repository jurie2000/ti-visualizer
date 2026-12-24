import { ReactFlowProvider } from "@xyflow/react";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { loadCatalog } from "../../schema";
import { DEFAULT_VIEW, useSettings, useTopology, useUi } from "../../store";
import { ToastProvider } from "../../ui/Toast";
import { Canvas } from "../Canvas";

// Die 3D-Bibliothek lädt nach, das dauert unter Last länger als die Wartezeit von `findBy`
beforeAll(async () => {
  await import("./SpaceView");
}, 30_000);

beforeEach(() => {
  useSettings.setState({ mode: "advanced", reduceMotion: true });
  useUi.setState({ tilted: false, selection: undefined, view: DEFAULT_VIEW });
  const praxis = loadCatalog().presets.find((p) => p.id === "praxis");
  if (praxis) useTopology.getState().reset(praxis.topology);
});

describe("[R-1] 3D-Ansicht öffnen", () => {
  // jsdom hat kein WebGL, die Szene selbst prüft der E2E-Test
  it("zeigt ohne WebGL einen Hinweis und führt zurück zum Plan", async () => {
    const before = useTopology.getState().topology;
    render(
      <ToastProvider>
        <ReactFlowProvider>
          <Canvas />
        </ReactFlowProvider>
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "3D-Ansicht" }));
    expect(await screen.findByText(/braucht WebGL/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sortieren" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Zum Plan" }));
    expect(screen.getByRole("button", { name: "Sortieren" })).toBeEnabled();
    expect(useTopology.getState().topology).toBe(before);
  });
});
