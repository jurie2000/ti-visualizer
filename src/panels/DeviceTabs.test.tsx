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

  describe("Ziel im Plan (#631)", () => {
    const open = async (id = "pc1") => {
      const preset = useCatalog
        .getState()
        .catalog.presets.find((p) => p.id === "zwei-kliniken");
      if (!preset) throw new Error("Preset fehlt");
      act(() => {
        useTopology.getState().reset(preset.topology);
      });
      show(id);
      await userEvent.click(
        screen.getByRole("button", { name: "KIM-Nachricht senden" }),
      );
    };

    it("klappt die Ziele auf, ohne zu starten, und wieder zu", async () => {
      await open();
      expect(screen.getByRole("group", { name: "An wen?" })).toBeVisible();
      expect(useUi.getState().pendingAction).toBeUndefined();
      await userEvent.click(
        screen.getByRole("button", { name: "KIM-Nachricht senden" }),
      );
      expect(screen.queryByRole("group", { name: "An wen?" })).toBeNull();
    });

    it("startet ohne Ziel", async () => {
      await open();
      await userEvent.click(screen.getByRole("button", { name: /^Ohne Ziel/ }));
      const { pendingAction } = useUi.getState();
      expect(pendingAction).toMatchObject({ actionId: "kim-senden" });
      expect(pendingAction).not.toHaveProperty("target");
    });

    it("nennt das Haus und startet mit dem Klick darauf", async () => {
      await open();
      await userEvent.click(
        screen.getByRole("button", { name: /^Klinikum St. Anna.*KIS 2/ }),
      );
      expect(useUi.getState().pendingAction).toMatchObject({
        target: "a_kis1",
      });
      expect(screen.queryByRole("group", { name: "An wen?" })).toBeNull();
    });

    it("fragt am Server nach Terminal und Ziel zusammen", async () => {
      await open("srv1");
      await userEvent.click(screen.getByRole("radio", { name: /AP-2/ }));
      await userEvent.click(
        screen.getByRole("button", { name: /^Klinikum St. Anna/ }),
      );
      expect(useUi.getState().pendingAction).toMatchObject({
        nodeId: "srv1",
        terminal: "kt2",
        target: "a_kis1",
      });
    });
  });

  describe("mehrere passende Kartenterminals (Regelwerk 6.0)", () => {
    beforeEach(async () => {
      const { topology } = useTopology.getState();
      const twin = topology.nodes.find((n) => n.id === "kt1");
      if (!twin) throw new Error("kt1 fehlt");
      act(() => {
        useTopology.getState().reset({
          ...topology,
          nodes: [...topology.nodes, { ...twin, id: "kt9", label: "Zweites" }],
          edges: [
            ...topology.edges,
            ...topology.edges
              .filter((e) => e.ends.some((x) => x.node === "kt1"))
              .map((e) => ({
                ...e,
                id: `${e.id}-9`,
                ends: e.ends.map((x) =>
                  x.node === "kt1" ? { ...x, node: "kt9" } : x,
                ) as typeof e.ends,
              })),
          ],
        });
      });
      show("pc1");
      await userEvent.click(
        screen.getByRole("button", { name: "E-Rezept ausstellen" }),
      );
    });
    const group = () =>
      screen.queryByRole("group", { name: "Über welches Kartenterminal?" });

    it("fragt erst und startet dann mit dem Klick auf das Terminal", async () => {
      expect(group()).toBeVisible();
      expect(useUi.getState().pendingAction).toBeUndefined();
      await userEvent.click(screen.getByRole("button", { name: /Zweites/ }));
      expect(useUi.getState().pendingAction).toMatchObject({
        nodeId: "pc1",
        actionId: "erezept-ausstellen",
        terminal: "kt9",
      });
      expect(group()).toBeNull();
    });

    it("startet nichts, wenn man ein anderes Gerät wählt", () => {
      expect(group()).toBeVisible();
      show("kon1");
      show("pc1");
      expect(group()).toBeNull();
      expect(useUi.getState().pendingAction).toBeUndefined();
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
