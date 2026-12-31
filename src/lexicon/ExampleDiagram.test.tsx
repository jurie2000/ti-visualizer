import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { exampleTypes } from "../engine/flow/examples";
import { loadCatalog } from "../schema";
import { ExampleDiagram } from "./ExampleDiagram";

const catalog = loadCatalog();

describe("Schaubild des Beispielaufbaus (#506)", () => {
  it.each(catalog.examples)(
    "zeigt jedes Gerät und jede Verbindung: $actions",
    (x) => {
      const { container } = render(
        <ExampleDiagram example={x} catalog={catalog} dotOf={() => "red"} />,
      );
      const label = screen.getByRole("img").getAttribute("aria-label");
      for (const id of exampleTypes(x))
        expect(label).toContain(
          catalog.deviceTypes.find((t) => t.id === id)?.abbr,
        );
      expect(container.querySelectorAll(".tiv-lex__wire")).toHaveLength(
        x.connections.length,
      );
      // Geräte überlappen nicht
      const boxes = [...container.querySelectorAll(".tiv-lex__device")].map(
        (g) => {
          const r = g.querySelector("rect");
          return `${r?.getAttribute("x") ?? ""}/${r?.getAttribute("y") ?? ""}`;
        },
      );
      expect(new Set(boxes).size).toBe(exampleTypes(x).length);
    },
  );
});
