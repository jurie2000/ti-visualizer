import { ReactFlowProvider } from "@xyflow/react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Info } from "lucide-react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IDLE } from "../engine/simulation";
import { useSettings, useSim } from "../store";
import { SidePanel } from "./SidePanel";

const onClick = vi.fn();
const view = (autoOpen?: unknown, hold?: boolean) => (
  <ReactFlowProvider>
    <SidePanel
      side="right"
      id="detail"
      label="Detailpanel"
      overlayOpen={false}
      autoOpen={autoOpen}
      hold={hold}
      rail={[{ label: "Details", icon: Info, onClick }]}
    >
      <button type="button">Inhalt</button>
    </SidePanel>
  </ReactFlowProvider>
);
const wrap = () => document.querySelector(".tiv-side") as HTMLElement;
const wait = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

beforeEach(() => {
  vi.useFakeTimers();
  useSettings.setState({ pinnedPanels: [] });
});
afterEach(() => {
  vi.useRealTimers();
  onClick.mockClear();
});

describe("T-711 Seitenleiste (FR-22)", () => {
  it("T-723: bleibt mit `hold` offen, auch wenn der Fokus den Bereich verlässt", () => {
    render(view(undefined, true));
    expect(wrap()).toHaveAttribute("data-open", "true");
    fireEvent.blur(screen.getByRole("button", { name: "Details" }));
    wait(500);
    expect(wrap()).toHaveAttribute("data-open", "true");
  });

  it("öffnet bei Hover nach 150 ms und schließt nach 280 ms", () => {
    render(view());
    expect(wrap()).toHaveAttribute("data-open", "false");
    fireEvent.mouseEnter(wrap());
    wait(149);
    expect(wrap()).toHaveAttribute("data-open", "false");
    wait(1);
    expect(wrap()).toHaveAttribute("data-open", "true");
    fireEvent.mouseLeave(wrap());
    wait(279);
    expect(wrap()).toHaveAttribute("data-open", "true");
    wait(1);
    expect(wrap()).toHaveAttribute("data-open", "false");
  });

  it("fährt ein, wenn die Auswahl endet und die Maus nicht darin ist (3D-Ansicht)", () => {
    const { rerender } = render(view({ id: "pc1" }));
    wait(150);
    expect(wrap()).toHaveAttribute("data-open", "true");
    fireEvent.mouseEnter(wrap());
    rerender(view(undefined));
    wait(500);
    expect(wrap()).toHaveAttribute("data-open", "true");
    fireEvent.mouseLeave(wrap());
    wait(280);
    expect(wrap()).toHaveAttribute("data-open", "false");
    rerender(view({ id: "pc2" }));
    wait(150);
    expect(wrap()).toHaveAttribute("data-open", "true");
    rerender(view(undefined));
    wait(280);
    expect(wrap()).toHaveAttribute("data-open", "false");
  });

  it("#442: gibt beim Ziehen nach draußen die Fläche frei, nach einem Abbruch ist es wieder da", () => {
    render(view(undefined));
    const item = screen.getByRole("button", { name: "Inhalt" });
    const ends = (dropEffect: string) => {
      fireEvent.focus(item);
      fireEvent.dragStart(item);
      fireEvent.dragOver(item);
      expect(wrap()).toHaveAttribute("data-open", "true");
      fireEvent.dragOver(document.body);
      expect(wrap()).toHaveAttribute("data-open", "false");
      fireEvent.dragEnd(item, { dataTransfer: { dropEffect } });
      return wrap().dataset["open"];
    };
    expect(ends("none")).toBe("true");
    expect(ends("copy")).toBe("false");
    act(() => {
      useSettings.setState({ pinnedPanels: ["detail"] });
    });
    fireEvent.dragStart(item);
    fireEvent.dragOver(document.body);
    expect(wrap()).toHaveAttribute("data-open", "true");
  });

  it("öffnet nicht, solange die Maustaste gedrückt ist (Ziehen, Verbinden)", () => {
    render(view());
    fireEvent.pointerDown(document.body);
    fireEvent.mouseEnter(wrap());
    wait(500);
    expect(wrap()).toHaveAttribute("data-open", "false");
    fireEvent.pointerUp(document.body);
    fireEvent.mouseLeave(wrap());
    fireEvent.mouseEnter(wrap());
    wait(150);
    expect(wrap()).toHaveAttribute("data-open", "true");
  });

  it("Fokus auf die Schiene öffnet, Escape schließt und der Fokus bleibt auf dem Symbol", () => {
    render(view());
    const symbol = screen.getByRole("button", { name: "Details" });
    act(() => {
      symbol.focus();
    });
    expect(wrap()).toHaveAttribute("data-open", "true");
    act(() => {
      screen.getByRole("button", { name: "Inhalt" }).focus();
    });
    fireEvent.keyDown(screen.getByRole("button", { name: "Inhalt" }), {
      key: "Escape",
    });
    expect(wrap()).toHaveAttribute("data-open", "false");
    expect(symbol).toHaveFocus();
  });

  it("Fokus nach einem Mausklick, etwa beim Schließen einer Karte, öffnet nicht", () => {
    render(view());
    const symbol = screen.getByRole("button", { name: "Details" });
    vi.spyOn(symbol, "matches").mockReturnValue(false);
    act(() => {
      symbol.focus();
    });
    expect(wrap()).toHaveAttribute("data-open", "false");
  });

  it("Klick auf ein Schienen-Symbol öffnet das Panel und ruft die Aktion", () => {
    render(view());
    fireEvent.click(screen.getByRole("button", { name: "Details" }));
    expect(onClick).toHaveBeenCalledOnce();
    expect(wrap()).toHaveAttribute("data-open", "true");
    expect(screen.getByLabelText("Detailpanel")).toHaveFocus();
  });

  it("Anheften hält das Panel offen und steht in pinnedPanels", () => {
    render(view());
    fireEvent.click(screen.getByRole("button", { name: /anheften$/ }));
    expect(useSettings.getState().pinnedPanels).toEqual(["detail"]);
    expect(wrap()).toHaveAttribute("data-open", "true");
    fireEvent.mouseLeave(wrap());
    wait(1000);
    expect(wrap()).toHaveAttribute("data-open", "true");
    fireEvent.keyDown(screen.getByRole("button", { name: "Inhalt" }), {
      key: "Escape",
    });
    expect(wrap()).toHaveAttribute("data-open", "true");
    fireEvent.click(screen.getByRole("button", { name: /anheften$/ }));
    expect(useSettings.getState().pinnedPanels).toEqual([]);
    expect(wrap()).toHaveAttribute("data-open", "false");
  });

  it("#446: der Start der Simulation schließt es, angeheftet bleibt es offen", () => {
    const start = () => {
      act(() => {
        useSim.setState({ sim: IDLE });
        useSim.setState({ sim: { ...IDLE, status: "running" } });
      });
    };
    render(view({ id: "pc1" }));
    wait(150);
    expect(wrap()).toHaveAttribute("data-open", "true");
    start();
    expect(wrap()).toHaveAttribute("data-open", "false");
    act(() => {
      useSettings.setState({ pinnedPanels: ["detail"] });
    });
    start();
    expect(wrap()).toHaveAttribute("data-open", "true");
    act(() => {
      useSim.setState({ sim: IDLE });
    });
  });

  it("Anheften kommt aus den Einstellungen zurück", () => {
    useSettings.setState({ pinnedPanels: ["detail"] });
    render(view());
    expect(wrap()).toHaveAttribute("data-open", "true");
    expect(wrap()).toHaveAttribute("data-pinned", "true");
    expect(screen.getByRole("button", { name: /anheften$/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("#181: öffnet bei Auswahl und bleibt offen, auch nach Mauszeiger-Austritt; Klick auf die Fläche schließt", () => {
    const pane = <div className="react-flow__pane">Fläche</div>;
    const { rerender } = render(
      <>
        {view()}
        {pane}
      </>,
    );
    rerender(
      <>
        {view({ kind: "node", id: "n1" })}
        {pane}
      </>,
    );
    wait(150);
    expect(wrap()).toHaveAttribute("data-open", "true");
    fireEvent.mouseEnter(wrap());
    fireEvent.mouseLeave(wrap());
    wait(5000);
    expect(wrap()).toHaveAttribute("data-open", "true");
    fireEvent.pointerDown(screen.getByText("Fläche"));
    expect(wrap()).toHaveAttribute("data-open", "false");
  });

  it("Escape ohne vorherigen Schienen-Fokus setzt den Fokus auf das erste Symbol", () => {
    render(view());
    const inhalt = screen.getByRole("button", { name: "Inhalt" });
    act(() => {
      inhalt.focus();
    });
    fireEvent.keyDown(inhalt, { key: "Escape" });
    expect(wrap()).toHaveAttribute("data-open", "false");
    expect(screen.getByRole("button", { name: "Details" })).toHaveFocus();
  });

  it("Klick auf die Fläche fährt das Panel sofort ein, auch bei Fokus darin; angeheftet bleibt es", () => {
    render(
      <>
        {view()}
        <div className="react-flow__pane">Fläche</div>
      </>,
    );
    const pane = screen.getByText("Fläche");
    fireEvent.mouseEnter(wrap());
    wait(150);
    act(() => {
      screen.getByRole("button", { name: "Inhalt" }).focus();
    });
    expect(wrap()).toHaveAttribute("data-open", "true");
    fireEvent.pointerDown(pane);
    expect(wrap()).toHaveAttribute("data-open", "false");
    useSettings.setState({ pinnedPanels: ["detail"] });
    fireEvent.pointerDown(pane);
    expect(wrap()).toHaveAttribute("data-open", "true");
  });
});
