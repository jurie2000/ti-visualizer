import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_VIEW, useCatalog, useTopology, useUi } from "../store";
import { ToastProvider } from "../ui/Toast";
import { DetailPanel } from "./DetailPanel";

const area = () => screen.queryByRole("group", { name: "Bereich" });
const show = (id: string) => {
  act(() => {
    useUi.getState().select({ kind: "node", id });
  });
};

beforeEach(() => {
  const praxis = useCatalog
    .getState()
    .catalog.presets.find((p) => p.id === "praxis");
  if (!praxis) throw new Error("Preset praxis fehlt");
  useTopology.getState().reset(praxis.topology);
  useUi.setState({
    selection: undefined,
    view: DEFAULT_VIEW,
    pendingAction: undefined,
  });
  render(
    <ToastProvider>
      <DetailPanel />
    </ToastProvider>,
  );
});

describe("[M-8] Aktionen und Details im Menü „Auswahl“ (#527)", () => {
  it("startet eine Aktion mit einem Klick", async () => {
    show("pc1");
    await userEvent.click(
      screen.getByRole("button", { name: "E-Rezept ausstellen" }),
    );
    expect(useUi.getState().pendingAction).toMatchObject({
      nodeId: "pc1",
      actionId: "erezept-ausstellen",
    });
  });

  it("wechselt zu den Details, ein anderes Gerät beginnt wieder bei den Aktionen", async () => {
    show("pc1");
    const details = screen.getByRole("button", { name: "Details" });
    await userEvent.click(details);
    expect(screen.getByRole("list", { name: "Quellen" })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "E-Rezept ausstellen" }),
    ).toBeNull();
    show("kon1");
    show("pc1");
    expect(
      screen.getByRole("button", { name: "E-Rezept ausstellen" }),
    ).toBeInTheDocument();
  });

  it("nennt den Grund gesperrter Aktionen", () => {
    show("pc1");
    expect(screen.getByText(/^\d+ gesperrt$/)).toBeInTheDocument();
  });

  it("zeigt ein Gerät ohne Aktionen ohne Umschaltung", () => {
    show("kon1");
    expect(area()).toBeNull();
    expect(screen.getByRole("list", { name: "Quellen" })).toBeInTheDocument();
  });

  it("[R-20] zeigt in der 3D-Ansicht nur die Details", () => {
    act(() => {
      useUi.setState({ view: { ...DEFAULT_VIEW, space: true } });
    });
    show("pc1");
    expect(area()).toBeNull();
  });
});
