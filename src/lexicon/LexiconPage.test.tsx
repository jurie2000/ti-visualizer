import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { loadCatalog } from "../schema";
import { App } from "../app/App";
import { useLexicon } from "../store";

const catalog = loadCatalog();

const go = (hash: string) => {
  act(() => {
    location.hash = hash;
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });
};
const open = async (hash = "#/lexikon") => {
  render(<App />);
  go(hash);
  await screen.findByRole("heading", { name: "TI-Lexikon" });
};

afterEach(() => {
  location.hash = "";
  useLexicon.setState(useLexicon.getInitialState());
});

describe("Lexikon-Seite (#188)", () => {
  it("[M-22] „Lexikon“ führt zurück an die letzte Stelle, angepinnt zum Pin", async () => {
    useLexicon.getState().patch({ tab: "komponenten", entry: "switch" });
    const user = userEvent.setup();
    render(<App />);
    const link = () => screen.getByRole("link", { name: "Lexikon" });
    expect(link()).toHaveAttribute("href", "#/lexikon/switch");
    await user.click(screen.getByRole("button", { name: /Leer starten/ }));
    act(() => {
      useLexicon.getState().patch({ pinned: "erezept-ausstellen" });
    });
    expect(link()).toHaveAttribute(
      "href",
      "#/lexikon/aktion/erezept-ausstellen",
    );
  });

  it("der Link in der Kopfleiste führt zur Seite, Konnektor ist vorgewählt", async () => {
    render(<App />);
    expect(screen.getByRole("link", { name: "Lexikon" })).toHaveAttribute(
      "href",
      "#/lexikon",
    );
    expect(screen.queryByRole("heading", { name: "TI-Lexikon" })).toBeNull();
    go("#/lexikon");
    const heading = await screen.findByRole("heading", { name: "TI-Lexikon" });
    const page = heading.closest("main");
    expect(page).toHaveFocus();
    expect(screen.queryByRole("link", { name: "Lexikon" })).toBeNull();
    expect(
      screen.getByRole("link", { name: "Zurück zur Startansicht" }),
    ).toHaveAttribute("href", "#/");
    expect(
      screen.getByRole("heading", { level: 3, name: "Konnektor" }),
    ).toBeVisible();
    expect(
      within(screen.getByRole("region", { name: "Begriffe" })).getAllByRole(
        "button",
      ),
    ).toHaveLength(catalog.deviceTypes.length);
  });

  it("#/lexikon/<id> wählt den Eintrag, ein Verweis springt zum anderen", async () => {
    const user = userEvent.setup();
    await open("#/lexikon/kis");
    expect(
      screen.getByRole("heading", { level: 3, name: /Krankenhausinformation/ }),
    ).toBeVisible();
    await user.click(
      screen.getByRole("button", { name: /→ Praxisverwaltung/ }),
    );
    expect(location.hash).toBe("#/lexikon/pvs");
  });

  it("[M-21] „Alle Komponenten“ zeigt einklappbare Gruppen je Kategorie", async () => {
    await open();
    const list = screen.getByRole("region", { name: "Begriffe" });
    const titles = within(list)
      .getAllByRole("heading", { level: 4 })
      .map((h) => h.textContent);
    expect(titles).toEqual(
      [...catalog.categories]
        .sort((a, b) => a.order - b.order)
        .filter((c) => catalog.deviceTypes.some((t) => t.category === c.id))
        .map((c) => c.name),
    );
    expect(list.querySelectorAll("details[open]")).toHaveLength(titles.length);
  });

  it("[M-21] ein Klick auf eine Kachel öffnet ihren Eintrag", async () => {
    const user = userEvent.setup();
    await open();
    await user.click(
      within(screen.getByRole("region", { name: "Begriffe" })).getByRole(
        "button",
        { name: /Krankenhausinformation/ },
      ),
    );
    expect(location.hash).toBe("#/lexikon/kis");
  });

  it("Suche und Kategorien filtern die Liste samt Zähler", async () => {
    const user = userEvent.setup();
    await open();
    await user.type(screen.getByLabelText("Begriff suchen"), "smc-b");
    const list = screen.getByRole("region", { name: "Begriffe" });
    expect(within(list).getAllByRole("button").length).toBeGreaterThan(0);
    expect(within(list).queryByText("Server")).toBeNull();
    await user.clear(screen.getByLabelText("Begriff suchen"));
    await user.type(screen.getByLabelText("Begriff suchen"), "zzzz");
    expect(screen.getByText("Kein Begriff passt zu „zzzz“.")).toBeVisible();
    await user.clear(screen.getByLabelText("Begriff suchen"));
    await user.click(screen.getByRole("button", { name: /^Smartcards/ }));
    expect(
      within(screen.getByRole("region", { name: "Begriffe" })).getAllByRole(
        "button",
      ),
    ).toHaveLength(4);
  });

  it("[#318] zeigt „Im Modell vereinfacht“ nur bei Einträgen mit Modellhinweis und findet ihn in der Suche", async () => {
    const user = userEvent.setup();
    const heading = () =>
      screen.queryByRole("heading", { name: "Im Modell vereinfacht" });
    await open("#/lexikon/vpn");
    expect(heading()).toBeVisible();
    go("#/lexikon/hba");
    expect(heading()).toBeNull();
    // steht beim Switch nur im Modellhinweis
    await user.type(screen.getByLabelText("Begriff suchen"), "acht Anschlüsse");
    const list = screen.getByRole("region", { name: "Begriffe" });
    expect(within(list).getAllByRole("button")).toHaveLength(1);
  });

  it("zeigt das Abkürzungsglossar als Tabelle", async () => {
    const user = userEvent.setup();
    await open();
    await user.click(
      screen.getByRole("button", { name: /^Abkürzungsglossar/ }),
    );
    expect(screen.getAllByRole("row")).toHaveLength(
      catalog.glossary.length + 1,
    );
  });

  it("der Link „Zurück“ blendet die Seite wieder aus und heißt wieder „Lexikon“", async () => {
    await open();
    go("");
    await screen.findByRole("heading", { name: /Womit/ });
    expect(screen.queryByRole("heading", { name: "TI-Lexikon" })).toBeNull();
    expect(screen.getByRole("link", { name: "Lexikon" })).toBeVisible();
  });
});
