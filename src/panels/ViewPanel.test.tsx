import { ReactFlowProvider } from "@xyflow/react";
import { act, render as mount, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { IDLE } from "../engine/simulation";
import type { Topology } from "../schema";
import { useSettings, useSim, useTopology, useUi } from "../store";
import { ToastProvider } from "../ui/Toast";
import { LegendPanel, ViewPanel } from "./ViewPanel";

const render = (ui: ReactElement) =>
  mount(ui, {
    wrapper: ({ children }) => (
      <ToastProvider>
        <ReactFlowProvider>{children}</ReactFlowProvider>
      </ToastProvider>
    ),
  });
const VIEW = useUi.getState().view;
const press = async (group: string, name: string) => {
  const button = within(screen.getByRole("group", { name: group })).getByRole(
    "button",
    { name },
  );
  await userEvent.click(button);
  expect(button).toHaveAttribute("aria-pressed", "true");
};

beforeEach(() => {
  useSettings.setState({ mode: "advanced" });
  useUi.setState({ view: VIEW });
});

describe("Menüs „Ansicht“ und „Legende“ (M-2, M-3)", () => {
  it("T-713b: Führung und Beschriftung stellen die Linien um", async () => {
    render(<ViewPanel />);
    await press("Führung", "Gebündelt");
    expect(useUi.getState().view.route).toBe("ortho");
    await press("Beschriftung", "Wichtige");
    expect(useUi.getState().view.labels).toBe("key");
    await press("Beschriftung", "Keine");
    expect(useUi.getState().view.labels).toBe("none");
  });

  it("T-713a: Schalter blenden ein und aus", async () => {
    render(<ViewPanel />);
    for (const [key, name] of [
      ["edges", "Verbindungen"],
      ["zones", "Zonen"],
      ["handles", "Anschlusspunkte"],
      ["minimap", "Minimap"],
    ] as const) {
      const toggle = screen.getByRole("button", { name });
      expect(toggle).toHaveAttribute("aria-pressed", "true");
      await userEvent.click(toggle);
      expect(toggle).toHaveAttribute("aria-pressed", "false");
      expect(useUi.getState().view[key]).toBe(false);
    }
  });

  it("[R-1, R-18] 3D nur in Erweitert, dort die Umgebung statt der Minimap (#564)", async () => {
    const { rerender } = render(<ViewPanel />);
    expect(useUi.getState().view.space).toBe(false);
    await press("Darstellung", "3D");
    expect(useUi.getState().view.space).toBe(true);
    expect(screen.queryByRole("group", { name: "Umgebung" })).not.toBeNull();
    const tile = (name: string) => screen.getByRole("button", { name });
    expect(tile("Ort")).toHaveAttribute("aria-pressed", "true");
    await press("Umgebung", "Berge");
    expect(tile("Ort")).toHaveAttribute("aria-pressed", "false");
    expect(useTopology.getState().topology.environment).toBe("berge");
    act(() => {
      useTopology.getState().undo();
    });
    expect(tile("Ort")).toHaveAttribute("aria-pressed", "true");
    act(() => {
      useSim.setState({ sim: { ...IDLE, status: "running" } });
    });
    expect(tile("Berge")).toBeDisabled();
    act(() => {
      useSim.setState({ sim: IDLE });
    });
    expect(screen.queryByRole("button", { name: "Minimap" })).toBeNull();
    useUi.setState({ view: VIEW });
    useSettings.setState({ mode: "simple" });
    rerender(<ViewPanel />);
    expect(screen.queryByRole("group", { name: "Darstellung" })).toBeNull();
  });

  it("[M-4] ein Knopf unter „Anordnen“ ist ein Rückgängig-Schritt, ohne Wirkung nur ein Hinweis", async () => {
    const floor = (id: string, level: number, x: number) => ({
      id,
      tone: "sage" as const,
      kind: "stockwerk" as const,
      level,
      area: { x, y: -level * 500, w: 400, h: 300 },
    });
    const topology: Topology = {
      ...useTopology.getState().topology,
      nodes: [],
      edges: [],
      zones: [floor("og", 1, 40), floor("eg", 0, 0)],
    };
    useTopology.getState().reset(topology);
    render(<ViewPanel />);
    const click = (name: RegExp) =>
      userEvent.click(screen.getByRole("button", { name }));
    await click(/^Stockwerke bündig/);
    expect(useTopology.getState().topology.zones[0]?.area.x).toBe(0);
    expect(useTopology.getState().past).toHaveLength(1);
    await click(/^Stockwerke bündig/);
    expect(screen.getByText(/keine Stockwerke mit versch/)).toBeInTheDocument();
    await click(/^Leitungen begradigen/);
    await click(/^Gebäude in Reihe/);
    expect(screen.getByText(/keine Gebäude, die versetzt/)).toBeInTheDocument();
    expect(useTopology.getState().past).toHaveLength(1);
  });

  it("[M-4] gesperrt während der Simulation, nicht in Einfach und nicht in 3D", () => {
    useSim.setState({ sim: { ...IDLE, status: "running" } });
    render(<ViewPanel />);
    const button = () =>
      screen.queryByRole("button", { name: /^Stockwerke bündig/ });
    expect(button()).toBeDisabled();
    act(() => {
      useSim.setState({ sim: IDLE });
    });
    expect(button()).toBeEnabled();
    act(() => {
      useUi.getState().setView({ space: true });
    });
    expect(button()).toBeNull();
    act(() => {
      useUi.setState({ view: VIEW });
      useSettings.setState({ mode: "simple" });
    });
    expect(button()).toBeNull();
  });

  it("die Legende nennt die Verbindungsarten", () => {
    render(<LegendPanel />);
    expect(screen.getByText("VPN")).toBeInTheDocument();
  });
});
