import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { loadCatalog } from "../schema";
import { useLexicon, useTopology } from "../store";
import { emptyTopology } from "../store/topologyStore";
import { App } from "../app/App";
import { requirementsOf } from "./requirements";

const catalog = loadCatalog();

const open = async (hash: string) => {
  render(<App />);
  act(() => {
    location.hash = hash;
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });
  await screen.findByRole("heading", { name: "TI-Lexikon" });
};
const region = (name: string) => screen.getByRole("region", { name });

afterEach(() => {
  location.hash = "";
  useLexicon.setState(useLexicon.getInitialState());
});

describe("Aktionen im Lexikon (#502)", () => {
  it("der Umschalter führt zu den Aktionen, alle stehen in der Liste", async () => {
    await open("#/lexikon");
    const tab = screen.getByRole("link", { name: "Aktionen" });
    expect(tab).toHaveAttribute("href", "#/lexikon/aktion");
    act(() => {
      location.hash = "#/lexikon/aktion";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(screen.getByRole("link", { name: "Aktionen" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(region("Aktionen")).getAllByRole("button")).toHaveLength(
      catalog.actions.length,
    );
  });

  it("#/lexikon/aktion/<id> zeigt Komponenten mit Verweis und nummerierte Verbindungen", async () => {
    await open("#/lexikon/aktion/kim-senden");
    expect(
      screen.getByRole("heading", { level: 3, name: "KIM-Nachricht senden" }),
    ).toBeVisible();
    const parts = within(region("Komponenten"));
    expect(
      parts.getByRole("link", { name: "Verzeichnisdienst" }),
    ).toHaveAttribute("href", "#/lexikon/vzd");
    expect(parts.getByRole("link", { name: "TI-Gateway" })).toBeVisible();
    const wires = within(region("Verbindungen")).getAllByRole("listitem");
    expect(wires).toHaveLength(9);
    expect(wires[0]).toHaveTextContent("KIM-Clientmodul – PVS");
  });

  it("[M-21] ein Klick auf eine Kachel wählt die Aktion", async () => {
    const user = userEvent.setup();
    await open("#/lexikon/aktion");
    await user.click(
      within(region("Aktionen")).getByRole("button", {
        name: "KIM-Nachricht senden",
      }),
    );
    expect(location.hash).toBe("#/lexikon/aktion/kim-senden");
  });

  it("[M-21] „Alle Aktionen“ zeigt Gruppen je Kategorie", async () => {
    await open("#/lexikon/aktion");
    expect(
      within(region("Aktionen"))
        .getAllByRole("heading", { level: 4 })
        .map((h) => h.textContent),
    ).toEqual([...new Set(catalog.actions.map((a) => a.category))]);
  });

  it("Suche und Kategorien filtern die Aktionen", async () => {
    const user = userEvent.setup();
    await open("#/lexikon/aktion");
    const nav = screen.getByRole("navigation", { name: "Kategorien" });
    await user.click(within(nav).getByRole("button", { name: /^KIM/ }));
    expect(within(region("Aktionen")).getAllByRole("button")).toHaveLength(3);
    await user.type(screen.getByLabelText("Begriff suchen"), "zzzz");
    expect(screen.getByText("Keine Aktion passt zu „zzzz“.")).toBeVisible();
  });

  it("jede Voraussetzung jeder Aktion hat einen Text", () => {
    for (const a of catalog.actions)
      for (const r of requirementsOf(a)) {
        expect(r.options.length, a.id).toBeGreaterThan(0);
        for (const o of r.options)
          expect([...(o.types ?? []), ...(o.actions ?? [])], a.id).not.toEqual(
            [],
          );
      }
  });
});

describe("Abgleich mit dem eigenen Aufbau (#504)", () => {
  const load = (id: string, drop?: string) => {
    const t = catalog.presets.find((p) => p.id === id)?.topology;
    if (!t) throw new Error(id);
    const gone = t.nodes.filter((n) => n.type === drop).map((n) => n.id);
    act(() => {
      useTopology.getState().reset({
        ...t,
        nodes: t.nodes.filter((n) => !gone.includes(n.id)),
        edges: t.edges.filter(
          (e) => !e.ends.some((x) => gone.includes(x.node)),
        ),
      });
    });
  };
  afterEach(() => {
    act(() => {
      useTopology.getState().reset(emptyTopology());
    });
  });

  it("leerer Canvas: kein Abgleich", async () => {
    await open("#/lexikon/aktion/kim-senden");
    expect(screen.queryByText(/Dein Aufbau|In deinem Aufbau/)).toBeNull();
    expect(screen.queryByText(/✓|✗/)).toBeNull();
  });

  it("nennt genau den fehlenden VZD und seine Verbindung, mit Grund", async () => {
    load("praxis", "vzd");
    await open("#/lexikon/aktion/kim-senden");
    expect(
      screen.getByText("In deinem Aufbau fehlt noch etwas."),
    ).toBeVisible();
    const rows = within(region("Komponenten"))
      .getAllByRole("listitem")
      .filter((r) => r.textContent.includes("✗"));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveTextContent(/Verzeichnisdienst.*fehlt in der/);
    const wires = within(region("Verbindungen"))
      .getAllByRole("listitem")
      .filter((r) => r.textContent.includes("✗"));
    expect(wires).toHaveLength(1);
    expect(wires[0]).toHaveTextContent("Zentrales Netz – VZD");
  });

  it("ohne auslösendes Gerät: nennt, was ganz fehlt, und lässt den Rest offen", async () => {
    load("praxis");
    await open("#/lexikon/aktion/erezept-cardlink-einloesen");
    const missing = within(region("Komponenten"))
      .getAllByRole("listitem")
      .filter((r) => r.textContent.includes("✗"));
    expect(missing).toHaveLength(2);
    expect(missing[0]).toHaveTextContent("Apothekenverwaltungssystem");
    expect(missing[1]).toHaveTextContent("eHealth-CardLink");
    expect(within(region("Komponenten")).queryByText(/✓/)).toBeNull();
  });

  it("vollständiger Aufbau: nennt das Gerät, an dem die Aktion startet", async () => {
    load("krankenhaus");
    await open("#/lexikon/aktion/kim-senden");
    expect(screen.getByText("Dein Aufbau erfüllt alles.")).toBeVisible();
    expect(screen.queryByText(/✗/)).toBeNull();
    expect(screen.getByRole("img", { name: /Schaubild/ })).toHaveAccessibleName(
      /TI-Gateway/,
    );
  });
});

describe("Gründe je Gerät (#671)", () => {
  it("startet die Aktion nirgends, steht jedes Gerät mit Grund und „Im Plan zeigen“ da", async () => {
    const t = catalog.presets.find((p) => p.id === "zwei-kliniken")?.topology;
    if (!t) throw new Error("Preset fehlt");
    useTopology.getState().reset(structuredClone(t));
    await open("#/lexikon/aktion/kim-abholen");
    const verdict = screen
      .getByText(/Keines der/)
      .closest<HTMLElement>("[role=status]") as HTMLElement;
    const devices = within(verdict).getAllByRole("listitem");
    expect(devices.length).toBeGreaterThan(1);
    expect(verdict).toHaveTextContent(
      `Keines der ${String(devices.length)} Geräte kann die Aktion gerade starten.`,
    );
    for (const d of devices)
      expect(
        within(d).getByRole("button", { name: "Im Plan zeigen" }),
      ).toBeVisible();
    await userEvent.click(
      within(devices[0] as HTMLElement).getByRole("button"),
    );
    expect(location.hash).toBe("");
    useTopology.getState().reset(emptyTopology());
  });
});
