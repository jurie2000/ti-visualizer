import { ReactFlowProvider } from "@xyflow/react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ReactNode } from "react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { loadCatalog } from "../schema";
import {
  DEFAULT_VIEW,
  openTopology,
  useFile,
  useSettings,
  useTopology,
  useUi,
} from "../store";
import { ToastProvider } from "../ui/Toast";
import { Canvas } from "./Canvas";

const preset = (id: string) => {
  const p = loadCatalog().presets.find((x) => x.id === id);
  if (!p) throw new Error(`Preset ${id} fehlt`);
  return p.topology;
};

const wrapper = ({ children }: { children: ReactNode }) => (
  <ToastProvider>
    <ReactFlowProvider>{children}</ReactFlowProvider>
  </ToastProvider>
);
const bar = () => screen.getByRole("group", { name: "Stockwerke" });
const floorButton = (name: string) =>
  within(bar()).getByRole("button", { name });
const shownDevices = () =>
  [...document.querySelectorAll(".react-flow__node-device")].map((n) =>
    n.getAttribute("data-id"),
  );

beforeEach(() => {
  useSettings.setState({ mode: "advanced", reduceMotion: true });
  useUi.setState({ tilted: false, selection: undefined, view: DEFAULT_VIEW });
  useTopology.getState().reset(preset("klinikum"));
});

describe("Grundriss (B-7, B-8)", () => {
  it("[B-7] die Leiste nennt die Stockwerke von oben nach unten", () => {
    render(<Canvas />, { wrapper });
    expect(
      within(bar())
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["Alle", "2. OG", "1. OG", "EG", "UG"]);
    expect(floorButton("Alle")).toHaveAttribute("aria-pressed", "true");
  });

  it("[B-7] ohne Stockwerk gibt es keine Leiste", () => {
    useTopology.getState().reset(preset("praxis"));
    render(<Canvas />, { wrapper });
    expect(screen.queryByRole("group", { name: "Stockwerke" })).toBeNull();
  });

  it("[B-7] zeigt per Tastatur nur das gewählte Stockwerk, „Alle“ wieder jedes Gerät", async () => {
    const user = userEvent.setup();
    render(<Canvas />, { wrapper });
    const all = shownDevices().length;
    floorButton("EG").focus();
    await user.keyboard("{Enter}");
    expect(floorButton("EG")).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => {
      expect(shownDevices()).toContain("na_pc");
    });
    expect(shownDevices()).not.toContain("core");
    expect(shownDevices()).not.toContain("gw1");
    expect(screen.queryByRole("group", { name: /^Raum: Labor/ })).toBeNull();
    await user.click(floorButton("Alle"));
    expect(shownDevices()).toHaveLength(all);
  });

  it("[B-8] ein Verweis am Steigschacht wechselt das Stockwerk", async () => {
    const user = userEvent.setup();
    render(<Canvas />, { wrapper });
    await user.click(floorButton("EG"));
    const links = screen.getByRole("list", {
      name: "Weiter auf anderen Stockwerken",
    });
    await user.click(
      within(links).getByRole("button", { name: /▼ UG: .*\(Netzwerkraum\)/ }),
    );
    expect(useUi.getState().view.floor).toBe("z-ug");
    expect(
      within(
        screen.getByRole("list", { name: "Weiter auf anderen Stockwerken" }),
      ).getAllByRole("button", { name: /▶ Außerhalb/ }).length,
    ).toBeGreaterThan(0);
  });

  it("[B-7] ein woanders gewähltes oder neues Gerät bleibt sichtbar", () => {
    render(<Canvas />, { wrapper });
    act(() => {
      useUi.getState().setView({ floor: "z-eg" });
    });
    act(() => {
      useUi.getState().select({ kind: "node", id: "core" });
    });
    expect(useUi.getState().view.floor).toBe("z-ug");
    act(() => {
      useTopology.getState().addNode("pc", { x: 3000, y: 0 });
    });
    expect(useUi.getState().view.floor).toBeUndefined();
  });

  it("[B-9, B-10] isometrisch bleibt alles sichtbar, das Übrige tritt zurück, die Datei bleibt gleich", async () => {
    const user = userEvent.setup();
    const before = useTopology.getState().topology;
    render(<Canvas />, { wrapper });
    expect(screen.queryByLabelText("Abstand")).toBeNull();
    const all = shownDevices().length;
    act(() => {
      useUi.getState().setView({ iso: true });
    });
    await user.click(floorButton("EG"));
    expect(shownDevices()).toHaveLength(all);
    const dim = (id: string) =>
      document
        .querySelector(`.react-flow__node[data-id="${id}"]`)
        ?.classList.contains("is-dim");
    expect([dim("na_pc"), dim("core")]).toEqual([false, true]);
    expect(document.querySelectorAll(".tiv-solid.is-stockwerk")).toHaveLength(
      4,
    );
    const at = () =>
      document.querySelector<HTMLElement>('.react-flow__node[data-id="na_pc"]')
        ?.style.transform;
    const old = at();
    fireEvent.change(screen.getByLabelText("Abstand"), {
      target: { value: "600" },
    });
    expect(at()).not.toBe(old);
    expect(useTopology.getState().topology).toBe(before);
  });

  it("[B-7] ein gelöschtes Stockwerk oder eine andere Topologie zeigt wieder alles", () => {
    render(<Canvas />, { wrapper });
    act(() => {
      useUi.getState().setView({ floor: "z-eg" });
    });
    act(() => {
      useTopology.getState().removeZone("z-eg");
    });
    expect(useUi.getState().view.floor).toBeUndefined();
    act(() => {
      useUi.getState().setView({ floor: "z-ug" });
      useFile.setState({ baseline: useTopology.getState().topology });
      openTopology(preset("praxis"));
    });
    expect(useUi.getState().view.floor).toBeUndefined();
  });
});
