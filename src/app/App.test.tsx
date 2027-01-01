import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useCatalog, useSettings, useTopology, useUi } from "../store";
import { App } from "./App";

describe("App-Shell", () => {
  afterEach(() => {
    location.hash = "";
  });

  it("[M-11] „Weitere Einstellungen“ schließt mit Escape und Klick daneben, nicht beim Umschalten (#531)", async () => {
    const user = userEvent.setup();
    render(<App />);
    const more = screen.getByRole("button", { name: "Weitere Einstellungen" });
    await user.click(more);
    await user.click(screen.getByRole("button", { name: "Dunkel" }));
    await user.click(screen.getByRole("button", { name: "Hell" }));
    expect(more).toHaveAttribute("aria-expanded", "true");
    await user.keyboard("{Escape}");
    expect(more).toHaveAttribute("aria-expanded", "false");
    expect(more).toHaveFocus();
    await user.click(more);
    await user.click(screen.getByRole("heading", { level: 2 }));
    expect(more).toHaveAttribute("aria-expanded", "false");
  });

  it("zeigt Überschrift, Bereiche und Impressum-Link", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: /Leer starten/ }));
    expect(
      screen.getByRole("heading", { level: 1, name: "TI Visualizer" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Palette")).toBeInTheDocument();
    expect(screen.getByLabelText("Canvas")).toBeInTheDocument();
    expect(screen.getByLabelText("Detailpanel")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Impressum", hidden: true }),
    ).toBeInTheDocument();
  });

  it("[R-1, R-20] in der 3D-Ansicht stehen Aktionen statt der Palette (#484, #493)", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: /Leer starten/ }));
    act(() => {
      useUi.getState().setView({ space: true });
    });
    expect(screen.queryByLabelText("Palette")).toBeNull();
    expect(
      await screen.findByRole("complementary", { name: "Aktionen" }),
    ).toBeInTheDocument();
    act(() => {
      useUi.getState().setView({ space: false });
    });
    expect(screen.getByLabelText("Palette")).toBeInTheDocument();
  });

  it("[R-8] in 3D öffnet nur ein Gerät ohne Aktionen das Detailpanel (#493)", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: /^Arztpraxis Dr/ }));
    act(() => {
      useUi.getState().setView({ space: true });
    });
    await screen.findByRole("complementary", { name: "Aktionen" });
    const right = document.querySelector(".tiv-side--right");
    const pick = async (type: string) => {
      const { nodes } = useTopology.getState().topology;
      const id = nodes.find((n) => n.type === type)?.id ?? "";
      act(() => {
        useUi.getState().select({ kind: "node", id });
      });
      await act(() => new Promise((done) => setTimeout(done, 350)));
    };
    await pick("router");
    expect(right).toHaveAttribute("data-open", "true");
    await pick("pc");
    expect(right).toHaveAttribute("data-open", "false");
    expect(document.querySelector(".tiv-side--left")).toHaveAttribute(
      "data-open",
      "true",
    );
    act(() => {
      useUi.getState().setView({ space: false });
    });
  });

  it("zeigt die Startansicht mit Leer, drei Presets und Bibliothek, öffnet eines und führt zurück", async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
    // #651: die drei Presets nennen ihren Modus, „Leer starten“ nicht
    expect(screen.getAllByText(/^(Einfach|Erweitert)$/)).toHaveLength(3);
    await user.click(screen.getByRole("button", { name: /^Arztpraxis Dr/ }));
    expect(useTopology.getState().topology.nodes.length).toBeGreaterThan(0);
    expect(screen.getByLabelText("Canvas")).toBeInTheDocument();
    expect(screen.getByRole("main")).toHaveFocus();
    await user.click(
      screen.getByRole("button", { name: "TI Visualizer, zur Startansicht" }),
    );
    expect(screen.getByRole("main")).toHaveFocus();
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
    // Leer starten ersetzt die Topologie
    await user.click(screen.getByRole("button", { name: /Leer starten/ }));
    expect(useTopology.getState().topology.nodes).toHaveLength(0);
  });

  it("Issue #225: Bibliothek zeigt alle Presets, Klinikum öffnet die Canvas, Home führt zurück", async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.queryByRole("button", { name: /^Klinikum/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Praxis, TI 2/ })).toBeNull();
    for (const name of [/^Arztpraxis/, /^Apotheke/, /^Kreiskrankenhaus/])
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: /Preset-Bibliothek/ }));
    expect(
      await screen.findByRole("heading", { name: "Preset-Bibliothek" }),
    ).toBeInTheDocument();
    expect(location.hash).toBe("#/presets");
    expect(screen.getAllByRole("listitem")).toHaveLength(
      useCatalog.getState().catalog.presets.length,
    );
    expect(
      screen.getByRole("button", {
        name: /^Praxis, TI 2\.0 im Parallelbetrieb/,
      }),
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "TI Visualizer, zur Startansicht" }),
    );
    expect(location.hash).toBe("");
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
    await user.click(screen.getByRole("link", { name: /Preset-Bibliothek/ }));
    await user.click(await screen.findByRole("button", { name: /^Klinikum/ }));
    expect(screen.getByLabelText("Canvas")).toBeInTheDocument();
    expect(location.hash).toBe("");
  });

  it("Issue #225: Direkteinstieg über #/presets zeigt die Bibliothek, Rücklink führt zur Startansicht", async () => {
    const user = userEvent.setup();
    location.hash = "#/presets";
    render(<App />);
    expect(
      screen.getByRole("heading", { name: "Preset-Bibliothek" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "Zur Startansicht" }));
    expect(await screen.findAllByRole("listitem")).toHaveLength(5);
  });

  it("Issue #184: laufendes Tutorial macht das Tutorial-Feld zum Fortsetzen-Feld, kein zweiter Button", async () => {
    const user = userEvent.setup();
    act(() => {
      useSettings.getState().set({ tutorialProgress: 2 });
    });
    render(<App />);
    const fortsetzen = screen.getByRole("button", {
      name: /Tutorial fortsetzen \(Schritt 3 von/,
    });
    expect(screen.queryByText(/Grundlagen: Frau Hoffmanns/)).toBeNull();
    await user.click(fortsetzen);
    expect(screen.getByLabelText("Canvas")).toBeInTheDocument();
  });

  it("Issue #151: Startfelder in der Reihenfolge Öffnen, Tutorial; Öffnen-Feld öffnet den Dialog; keine Herausforderungen", async () => {
    const user = userEvent.setup();
    render(<App />);
    const modes = [...document.querySelectorAll(".tiv-mode__kicker")].map(
      (e) => e.textContent,
    );
    expect(modes).toEqual(["Datei · Öffnen", "Tutorial · Einsteiger"]);
    expect(screen.queryByText(/Herausforderungen/)).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: /Topologie aus Datei öffnen/ }),
    );
    expect(screen.getByLabelText("Datei auswählen")).toBeInTheDocument();
    await user.keyboard("{Escape}");
  });

  it("Issue #157: Speichern und Modus-Umschalter nur mit geöffnetem Canvas sichtbar", async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getByTitle(/espeichert$/)).not.toBeVisible();
    expect(
      screen.queryByRole("group", { name: "Modus" }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Leer starten/ }));
    expect(screen.getByTitle(/espeichert$/)).toBeVisible();
    expect(screen.getByRole("group", { name: "Modus" })).toBeInTheDocument();
  });

  it("fragt in der Startansicht bei ungespeichertem Stand, bevor ein Preset ersetzt", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: /Leer starten/ }));
    act(() => {
      useTopology.getState().addNode("switch", { x: 0, y: 0 });
    });
    await user.click(
      screen.getByRole("button", { name: "TI Visualizer, zur Startansicht" }),
    );
    await user.click(screen.getByRole("button", { name: /^Arztpraxis Dr/ }));
    expect(await screen.findByText(/erst speichern\?/)).toBeVisible();
    expect(useTopology.getState().topology.nodes).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Verwerfen" }));
    expect(useTopology.getState().topology.nodes.length).toBeGreaterThan(1);
    expect(screen.getByLabelText("Canvas")).toBeInTheDocument();
  });

  it("öffnet das Impressum, schließt es mit Esc und gibt den Fokus zurück", async () => {
    const user = userEvent.setup();
    render(<App />);
    const link = screen.getByRole("button", {
      name: "Impressum",
      hidden: true,
    });
    await user.click(link);
    expect(
      screen.getByRole("dialog", { name: /Impressum/ }),
    ).toBeInTheDocument();
    expect(screen.getByText(/^Katalogversion:/)).toHaveTextContent(
      `Katalogversion: ${useCatalog.getState().catalog.meta.version}`,
    );
    expect(screen.getByText(/^Version /)).toHaveTextContent(
      /^Version \d+\.\d+\.\d+\S* · Stand \d{2}\.\d{2}\.\d{4} \([0-9a-f]{7,}\)$/,
    );
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hilfe" })).toHaveFocus();
  });

  it("[M-13] die Legende steht nur in „Hilfe“ und nennt die Verbindungsarten", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: /^Arztpraxis Dr/ }));
    await user.click(
      screen.getByRole("button", { name: "Legende", hidden: true }),
    );
    expect(screen.getByRole("dialog", { name: "Legende" })).toHaveTextContent(
      "VPN",
    );
    await user.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: "Hilfe" })).toHaveFocus();
  });

  it("[M-13] öffnet die Tastaturkürzel aus „Hilfe“", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(
      screen.getByRole("button", { name: "Tastaturkürzel", hidden: true }),
    );
    expect(
      screen.getByRole("dialog", { name: "Tastaturkürzel" }),
    ).toBeInTheDocument();
  });

  it("zeigt und wendet ein geladenes Theme an (Einstellungen aus Datei oder Autosave)", () => {
    useSettings.getState().set({ theme: "dark" });
    render(<App />);
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
    expect(screen.getByRole("button", { name: "Dunkel" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    useSettings.getState().set({ theme: "light" });
  });

  it("setzt data-theme über den Theme-Schalter", async () => {
    const user = userEvent.setup();
    render(<App />);
    const root = document.documentElement;
    expect(screen.queryByRole("button", { name: "System" })).toBeNull();
    expect(root).toHaveAttribute("data-theme", "light");
    await user.click(screen.getByRole("button", { name: "Dunkel" }));
    expect(root).toHaveAttribute("data-theme", "dark");
    await user.click(screen.getByRole("button", { name: "Hell" }));
    expect(root).toHaveAttribute("data-theme", "light");
  });

  it("T-703 Überlagerungen: Knöpfe öffnen, Fokus, Escape schließt nur aus der Überlagerung", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: /Leer starten/ }));
    const palette = screen.getByLabelText("Palette");
    const knopf = screen.getByRole("button", { name: "Palette" });
    expect(palette).toHaveAttribute("data-open", "false");
    await user.click(knopf);
    expect(knopf).toHaveAttribute("aria-expanded", "true");
    expect(palette).toHaveAttribute("data-open", "true");
    expect(palette).toHaveFocus();
    // Escape von außerhalb (z. B. Canvas, Dialog) lässt sie offen
    screen
      .getByLabelText("Canvas")
      .dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    expect(palette).toHaveAttribute("data-open", "true");
    await user.keyboard("{Escape}");
    expect(palette).toHaveAttribute("data-open", "false");
    expect(knopf).toHaveFocus();
    // Menüs rechts und Umschalten
    const bar = document.querySelector<HTMLElement>(".tiv-overlaybar");
    const details = within(bar as HTMLElement).getByRole("button", {
      name: "Ansicht",
    });
    await user.click(details);
    expect(screen.getByLabelText("Detailpanel")).toHaveAttribute(
      "data-open",
      "true",
    );
    expect(screen.getByRole("group", { name: "Führung" })).toBeInTheDocument();
    await user.click(details);
    expect(screen.getByLabelText("Detailpanel")).toHaveAttribute(
      "data-open",
      "false",
    );
  });

  it("T-703 Hinzufügen aus der Palette schließt die Überlagerung", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: /Leer starten/ }));
    await user.click(screen.getByRole("button", { name: "Palette" }));
    await user.click(
      screen.getAllByRole("button", { name: / hinzufügen$/ })[0] as HTMLElement,
    );
    expect(screen.getByLabelText("Palette")).toHaveAttribute(
      "data-open",
      "false",
    );
  });

  it("T-703 Hinweis für kleine Bildschirme ist als Notiz vorhanden", () => {
    render(<App />);
    expect(screen.getByRole("note")).toHaveTextContent(
      "für größere Bildschirme gedacht",
    );
  });
});
