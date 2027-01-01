import { ReactFlowProvider } from "@xyflow/react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadCatalog } from "../schema";
import { useSettings, useSim, useTopology, useUi, useLexicon } from "../store";
import { ToastProvider } from "../ui/Toast";
import ActionsPanel from "./ActionsPanel";

const onStarted = vi.fn();
const open = (preset: string) => {
  const found = loadCatalog().presets.find((p) => p.id === preset);
  if (!found) throw new Error("Preset fehlt");
  useTopology.getState().reset(found.topology);
  render(
    <ToastProvider>
      <ReactFlowProvider>
        <ActionsPanel overlayOpen={false} onStarted={onStarted} />
      </ReactFlowProvider>
    </ToastProvider>,
  );
};
const select = (id: string | undefined) => {
  act(() => {
    useUi.getState().select(id ? { kind: "node", id } : undefined);
  });
};
const item = (name: string) => screen.getByRole("button", { name });
const aim = () => useUi.getState().aim;
const side = () => document.querySelector(".tiv-side--left");

beforeEach(() => {
  onStarted.mockClear();
  useSettings.setState({ mode: "advanced", pinnedPanels: [] });
  useUi.setState({
    selection: undefined,
    pendingAction: undefined,
    aim: undefined,
    guide: undefined,
  });
});

describe("[R-20] Leiste „Aktionen“ (#493)", () => {
  it("[M-20] startet als Insel, neben der Auswahl bleibt sie eingeklappt (#640)", () => {
    vi.useFakeTimers();
    open("klinikum");
    expect(side()).toHaveAttribute("data-expanded", "false");
    fireEvent.click(item("Aktionen"));
    fireEvent.click(item("KIM"));
    expect(side()).toHaveAttribute("data-expanded", "true");
    select(
      useTopology.getState().topology.nodes.find((n) => n.type === "pc")?.id,
    );
    fireEvent.pointerLeave(document.querySelector(".tiv-rail") as Element, {
      pointerType: "mouse",
    });
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(side()).toHaveAttribute("data-open", "true");
    expect(side()).toHaveAttribute("data-expanded", "false");
    vi.useRealTimers();
  });

  it("[M-20] während der Simulation öffnet die Insel nicht, auch angeheftet (#640)", () => {
    useSettings.setState({ pinnedPanels: ["actions"] });
    open("klinikum");
    expect(side()).toHaveAttribute("data-expanded", "true");
    act(() => {
      useSim.setState({ sim: { status: "running" } as never });
    });
    expect(item("Aktionen")).toBeDisabled();
    expect(side()).toHaveAttribute("data-expanded", "false");
    act(() => {
      useSim.setState(useSim.getInitialState());
    });
    expect(item("Aktionen")).toBeEnabled();
  });

  it("fragt nach dem Klick auf das Gerät erst nach dem Ziel (#631)", () => {
    open("zwei-kliniken");
    fireEvent.click(item("Aktionen"));
    fireEvent.click(item("KIM"));
    fireEvent.click(item("KIM-Nachricht senden"));
    select("pc1");
    expect(useUi.getState().pendingAction).toBeUndefined();
    expect(onStarted).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /^Klinikum St. Anna/ }));
    expect(useUi.getState().pendingAction).toMatchObject({
      nodeId: "pc1",
      target: "a_kis1",
    });
    expect(onStarted).toHaveBeenCalledOnce();
  });

  it("[M-1] öffnet erst auf Klick", () => {
    open("klinikum");
    expect(side()).toHaveAttribute("data-open", "false");
    fireEvent.click(item("Alle"));
    expect(side()).toHaveAttribute("data-open", "true");
  });

  it("die Suche filtert, unter der Maus leuchten die passenden Geräte auf", () => {
    open("klinikum");
    fireEvent.click(item("Alle"));
    const search = screen.getByRole("searchbox", { name: "Aktionen suchen" });
    fireEvent.change(search, { target: { value: "rezept" } });
    expect(
      within(
        screen.getByRole("complementary", { name: "Aktionen" }),
      ).queryByRole("button", {
        name: /KIM/,
      }),
    ).toBeNull();
    fireEvent.pointerEnter(item("E-Rezept ausstellen"));
    expect(aim()?.nodes.length).toBeGreaterThan(1);
    expect(aim()?.waiting).toBe(false);
    fireEvent.pointerLeave(item("E-Rezept ausstellen"));
    expect(aim()).toBeUndefined();
    fireEvent.change(search, { target: { value: "gibt es nicht" } });
    expect(screen.getByText("Keine Aktion gefunden.")).toBeInTheDocument();
  });

  it("bei mehreren Geräten spielt erst der Klick auf ein passendes ab", () => {
    open("klinikum");
    fireEvent.click(item("E-Rezept ausstellen"));
    expect(screen.getByText(/Klicke eines in der Szene an/)).toBeVisible();
    expect(useUi.getState().pendingAction).toBeUndefined();
    const node = aim()?.nodes[1];
    select(node);
    expect(useUi.getState().pendingAction).toMatchObject({
      nodeId: node,
      actionId: "erezept-ausstellen",
    });
    expect(aim()).toBeUndefined();
    expect(onStarted).toHaveBeenCalled();
  });

  it("ein zweiter Klick oder ein anderes Gerät bricht die Wahl ab", () => {
    open("klinikum");
    fireEvent.click(item("E-Rezept ausstellen"));
    fireEvent.click(item("E-Rezept ausstellen"));
    expect(aim()?.waiting).toBe(false);
    fireEvent.click(item("E-Rezept ausstellen"));
    const other = useTopology
      .getState()
      .topology.nodes.find((n) => !aim()?.nodes.includes(n.id));
    select(other?.id);
    expect(aim()).toBeUndefined();
    expect(useUi.getState().pendingAction).toBeUndefined();
  });

  it("mit nur einem passenden Gerät geht es sofort los", () => {
    open("klinikum");
    fireEvent.click(item("TI-Messenger-Nachricht senden"));
    const { pendingAction, selection } = useUi.getState();
    expect(pendingAction?.actionId).toBe("tim-senden");
    expect(selection).toEqual({ kind: "node", id: pendingAction?.nodeId });
  });

  it("zeigt am gewählten Gerät Ort, eigene und gesperrte Aktionen mit Grund", () => {
    open("klinikum");
    fireEvent.pointerEnter(item("E-Rezept ausstellen"));
    const node = aim()?.nodes[0];
    select(node);
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.getByText(/, \d\. OG$|, EG$|, UG$/)).toBeInTheDocument();
    expect(screen.getByText("6 gesperrt")).toBeInTheDocument();
    // #503
    const links = screen.getAllByText("Was brauche ich dafür?");
    expect(links).toHaveLength(6);
    const first = links[0];
    if (!first) throw new Error("kein Knopf");
    fireEvent.click(first);
    expect(useLexicon.getState()).toMatchObject({
      view: "open",
      tab: "aktion",
    });
    expect(
      screen.getByText("ZETA Guard fehlt in der Topologie."),
    ).toBeInTheDocument();
    fireEvent.click(item("Notfalldaten lesen"));
    expect(useUi.getState().pendingAction).toMatchObject({
      nodeId: node,
      actionId: "notfalldaten-lesen",
    });
    fireEvent.click(item("Alle Aktionen zeigen"));
    expect(useUi.getState().selection).toBeUndefined();
    expect(screen.getByRole("searchbox")).toBeInTheDocument();
  });

  it("[M-1] ein Thema zeigt nur seine Aktionen, die Suche geht über alle", () => {
    open("klinikum");
    fireEvent.click(item("Notfalldaten"));
    expect(item("Notfalldaten lesen")).toBeVisible();
    const other = () =>
      screen.queryByRole("button", { name: "E-Rezept ausstellen" });
    expect(other()).toBeNull();
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "rezept" },
    });
    expect(other()).toBeVisible();
  });
});
