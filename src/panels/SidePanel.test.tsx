import { ReactFlowProvider } from "@xyflow/react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Eye, Info, ShieldCheck } from "lucide-react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IDLE } from "../engine/flow/player";
import { useSettings, useSim } from "../store";
import { SidePanel } from "./SidePanel";

const onClick = vi.fn();
const view = (autoOpen?: unknown, hold?: boolean) => (
  <ReactFlowProvider>
    <SidePanel
      side="right"
      id="detail"
      label="Detailpanel"
      overlay={undefined}
      autoOpen={autoOpen}
      hold={hold}
      rail={[
        { label: "Auswahl", icon: Info },
        { label: "Ansicht", icon: Eye },
        { label: "Prüfen", icon: ShieldCheck, onClick },
      ]}
    >
      {(menu) => <button type="button">Inhalt {menu}</button>}
    </SidePanel>
  </ReactFlowProvider>
);
const wrap = () => document.querySelector(".tiv-side") as HTMLElement;
const symbol = (name: string) => screen.getByRole("button", { name });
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
    fireEvent.blur(symbol("Auswahl"));
    wait(500);
    expect(wrap()).toHaveAttribute("data-open", "true");
  });

  it("[M-1] ein Symbol öffnet genau sein Menü, der zweite Klick schließt es", () => {
    render(view());
    fireEvent.click(symbol("Ansicht"));
    expect(wrap()).toHaveAttribute("data-open", "true");
    expect(symbol("Ansicht")).toHaveAttribute("aria-expanded", "true");
    expect(symbol("Auswahl")).toHaveAttribute("aria-expanded", "false");
    expect(symbol("Inhalt Ansicht")).toBeInTheDocument();
    expect(screen.getByLabelText("Detailpanel")).toHaveFocus();
    fireEvent.click(symbol("Auswahl"));
    expect(symbol("Inhalt Auswahl")).toBeInTheDocument();
    fireEvent.click(symbol("Auswahl"));
    expect(wrap()).toHaveAttribute("data-open", "false");
  });

  it("ein Klick gleich nach dem Ende der Auswahl hält das Menü offen", () => {
    const { rerender } = render(view({ id: "pc1" }));
    rerender(view(undefined));
    fireEvent.click(symbol("Auswahl"));
    wait(1000);
    expect(wrap()).toHaveAttribute("data-open", "true");
  });

  it("[M-1] weder Mauszeiger noch Fokus öffnen ein Menü", () => {
    render(view());
    fireEvent.mouseEnter(wrap());
    fireEvent.mouseOver(symbol("Ansicht"));
    act(() => {
      symbol("Ansicht").focus();
    });
    wait(1000);
    expect(wrap()).toHaveAttribute("data-open", "false");
  });

  it("[M-2] ein Fenster-Symbol öffnet kein Menü", () => {
    render(view());
    fireEvent.click(symbol("Prüfen"));
    expect(onClick).toHaveBeenCalledOnce();
    expect(wrap()).toHaveAttribute("data-open", "false");
    expect(symbol("Prüfen")).not.toHaveAttribute("aria-expanded");
  });

  it("fährt ein, wenn die Auswahl endet, ein anderes Menü bleibt offen", () => {
    const { rerender } = render(view({ id: "pc1" }));
    wait(150);
    expect(wrap()).toHaveAttribute("data-open", "true");
    rerender(view(undefined));
    wait(280);
    expect(wrap()).toHaveAttribute("data-open", "false");
    fireEvent.click(symbol("Ansicht"));
    rerender(view({ id: "pc2" }));
    wait(150);
    expect(symbol("Auswahl")).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(symbol("Ansicht"));
    rerender(view(undefined));
    wait(280);
    expect(symbol("Ansicht")).toHaveAttribute("aria-expanded", "true");
  });

  it("#442: gibt beim Ziehen nach draußen die Fläche frei, nach einem Abbruch ist es wieder da", () => {
    render(view());
    const ends = (dropEffect: string) => {
      fireEvent.click(symbol("Ansicht"));
      const item = symbol("Inhalt Ansicht");
      fireEvent.dragStart(item);
      fireEvent.dragOver(item);
      expect(wrap()).toHaveAttribute("data-open", "true");
      fireEvent.dragOver(document.body);
      expect(wrap()).toHaveAttribute("data-open", "false");
      fireEvent.dragEnd(item, { dataTransfer: { dropEffect } });
      return wrap().dataset["open"];
    };
    expect(ends("copy")).toBe("false");
    expect(ends("none")).toBe("true");
    act(() => {
      useSettings.setState({ pinnedPanels: ["detail"] });
    });
    fireEvent.dragStart(symbol("Inhalt Ansicht"));
    fireEvent.dragOver(document.body);
    expect(wrap()).toHaveAttribute("data-open", "true");
  });

  it("öffnet bei neuer Auswahl nicht, solange die Maustaste gedrückt ist (Ziehen, Verbinden)", () => {
    const { rerender } = render(view());
    fireEvent.pointerDown(document.body);
    rerender(view({ id: "pc1" }));
    wait(500);
    expect(wrap()).toHaveAttribute("data-open", "false");
    fireEvent.pointerUp(document.body);
  });

  it("Escape schließt und gibt den Fokus an das Symbol des Menüs zurück", () => {
    render(view());
    fireEvent.click(symbol("Ansicht"));
    fireEvent.keyDown(symbol("Inhalt Ansicht"), { key: "Escape" });
    expect(wrap()).toHaveAttribute("data-open", "false");
    expect(symbol("Ansicht")).toHaveFocus();
  });

  it("Anheften hält das Panel offen und steht in pinnedPanels", () => {
    render(view());
    fireEvent.click(screen.getByRole("button", { name: /anheften$/ }));
    expect(useSettings.getState().pinnedPanels).toEqual(["detail"]);
    expect(wrap()).toHaveAttribute("data-open", "true");
    fireEvent.keyDown(symbol("Inhalt Auswahl"), {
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

  it("#181: öffnet bei Auswahl und bleibt offen; Klick auf die Fläche schließt", () => {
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
    wait(5000);
    expect(wrap()).toHaveAttribute("data-open", "true");
    fireEvent.pointerDown(screen.getByText("Fläche"));
    expect(wrap()).toHaveAttribute("data-open", "false");
  });

  it("Klick auf die Fläche fährt das Panel sofort ein; angeheftet bleibt es", () => {
    render(
      <>
        {view()}
        <div className="react-flow__pane">Fläche</div>
      </>,
    );
    const pane = screen.getByText("Fläche");
    fireEvent.click(symbol("Ansicht"));
    expect(wrap()).toHaveAttribute("data-open", "true");
    fireEvent.pointerDown(pane);
    expect(wrap()).toHaveAttribute("data-open", "false");
    useSettings.setState({ pinnedPanels: ["detail"] });
    fireEvent.pointerDown(pane);
    expect(wrap()).toHaveAttribute("data-open", "true");
  });
});

describe("[M-20] Leisten als Inseln", () => {
  const palette = () =>
    render(
      <>
        <SidePanel
          side="left"
          id="palette"
          label="Palette"
          overlay={undefined}
          rail={[
            { label: "Alle", icon: Info },
            { label: "Netzwerk", icon: Eye },
          ]}
        >
          {(menu) => <button type="button">Inhalt {menu}</button>}
        </SidePanel>
        <button type="button" className="react-flow__pane">
          Fläche
        </button>
      </>,
    );
  const expanded = () => wrap().dataset["expanded"];
  const rail = () => document.querySelector(".tiv-rail") as HTMLElement;
  const mouse = { pointerType: "mouse" };
  const touch = { pointerType: "touch" };
  const tap = (name: string) => {
    fireEvent.pointerEnter(symbol(name), touch);
    fireEvent.pointerDown(symbol(name), touch);
    fireEvent.pointerUp(symbol(name), touch);
    fireEvent.pointerLeave(symbol(name), touch);
    fireEvent.click(symbol(name));
  };

  it("der Mauszeiger klappt sie aus und ein, mit gedrückter Taste nicht", () => {
    palette();
    fireEvent.pointerDown(document.body);
    fireEvent.pointerEnter(symbol("Komponenten"), mouse);
    wait(500);
    expect(expanded()).toBe("false");
    fireEvent.pointerUp(document.body);
    fireEvent.pointerLeave(symbol("Komponenten"), mouse);
    fireEvent.pointerEnter(symbol("Komponenten"), mouse);
    wait(150);
    expect(expanded()).toBe("true");
    expect(wrap()).toHaveAttribute("data-open", "false");
    wait(5000);
    expect(expanded()).toBe("true");
    fireEvent.pointerLeave(rail(), mouse);
    wait(280);
    expect(expanded()).toBe("false");
  });

  it("Antippen klappt sie aus, 3 Sekunden ohne Berührung ein", () => {
    palette();
    tap("Komponenten");
    wait(2900);
    expect(expanded()).toBe("true");
    fireEvent.pointerDown(symbol("Netzwerk"), touch);
    fireEvent.pointerUp(symbol("Netzwerk"), touch);
    wait(2900);
    expect(expanded()).toBe("true");
    wait(100);
    expect(expanded()).toBe("false");
  });

  it("bleibt mit offenem Menü ausgeklappt, ein Klick auf die Fläche klappt alles ein", () => {
    palette();
    tap("Komponenten");
    tap("Netzwerk");
    wait(5000);
    expect(expanded()).toBe("true");
    expect(symbol("Inhalt Netzwerk")).toBeInTheDocument();
    fireEvent.pointerDown(symbol("Fläche"));
    expect(wrap()).toHaveAttribute("data-open", "false");
    expect(expanded()).toBe("false");
  });

  it("Tastatur: Enter klappt aus, Escape schließt erst das Menü, dann die Leiste", () => {
    palette();
    fireEvent.click(symbol("Komponenten"));
    expect(symbol("Alle")).toHaveFocus();
    fireEvent.click(symbol("Alle"));
    fireEvent.keyDown(symbol("Inhalt Alle"), { key: "Escape" });
    expect(symbol("Alle")).toHaveFocus();
    expect(expanded()).toBe("true");
    fireEvent.keyDown(symbol("Alle"), { key: "Escape" });
    expect(symbol("Komponenten")).toHaveFocus();
    expect(expanded()).toBe("false");
    fireEvent.click(symbol("Komponenten"));
    act(() => {
      symbol("Fläche").focus();
    });
    wait(280);
    expect(expanded()).toBe("false");
  });

  it("rechts: über die Leiste geöffnet bleibt sie offen, bei einer Auswahl oder angeheftet nicht", () => {
    const { rerender } = render(view());
    expect(expanded()).toBe("false");
    fireEvent.click(symbol("Auswahl und Ansicht"));
    fireEvent.click(symbol("Ansicht"));
    expect(expanded()).toBe("true");
    rerender(view({ id: "pc1" }));
    fireEvent.pointerLeave(rail(), mouse);
    wait(280);
    expect(wrap()).toHaveAttribute("data-open", "true");
    expect(expanded()).toBe("false");
    fireEvent.pointerEnter(screen.getByLabelText("Detailpanel"), mouse);
    wait(500);
    expect(expanded()).toBe("false");
    fireEvent.keyDown(symbol("Inhalt Auswahl"), { key: "Escape" });
    expect(wrap()).toHaveAttribute("data-open", "false");
    expect(symbol("Auswahl und Ansicht")).toHaveFocus();

    fireEvent.click(symbol("Auswahl und Ansicht"));
    fireEvent.click(symbol("Ansicht"));
    fireEvent.click(screen.getByRole("button", { name: /anheften$/ }));
    expect(wrap()).toHaveAttribute("data-open", "true");
    expect(expanded()).toBe("false");
  });
});
