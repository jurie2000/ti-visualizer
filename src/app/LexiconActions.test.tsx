import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { loadCatalog } from "../schema";
import { App } from "./App";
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
