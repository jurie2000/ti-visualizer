import { describe, expect, it } from "vitest";
import { loadCatalog, type Node } from "../../schema";
import { deviceName, tileText } from "./names";

const catalog = loadCatalog();
const node = (id: string, type: string, label?: string): Node => ({
  id,
  type,
  position: { x: 0, y: 0 },
  fault: false,
  ...(label !== undefined && { label }),
});
const name = (id: string, ...nodes: Node[]) =>
  deviceName({ nodes }, catalog, id);

describe("deviceName (#560)", () => {
  it("nummeriert gleichartige Geräte ohne eigenen Namen", () => {
    const two = [node("kon-1", "kon"), node("kon-2", "kon")];
    expect(name("kon-1", ...two)).toBe("Konnektor 1");
    expect(name("kon-2", ...two)).toBe("Konnektor 2");
  });

  it("lässt ein einzelnes Gerät ohne Nummer", () => {
    expect(name("kon-1", node("kon-1", "kon"), node("sw", "switch"))).toBe(
      "Konnektor",
    );
  });

  it("behält eigene Namen und zählt sie nicht mit", () => {
    const nodes = [node("a", "kon", "Empfang"), node("b", "kon")];
    expect(name("a", ...nodes)).toBe("Empfang");
    expect(name("b", ...nodes)).toBe("Konnektor");
  });

  it("zeigt nie eine interne ID", () => {
    expect(name("kon-9")).toBe("Gerät");
  });
});

describe("tileText (#561)", () => {
  const text = (n: Node, ...more: Node[]) =>
    tileText({ nodes: [n, ...more] }, catalog, n);

  it("trennt Kurznamen und Arbeitsplatz", () => {
    expect(text(node("k", "kt", "eHealth-Kartenterminal AP-1"))).toEqual({
      title: "eHealth-KT",
      sub: "AP-1",
    });
    expect(text(node("m", "mobil", "Dienst-Smartphone der Hebamme"))).toEqual({
      title: "Dienst-Smartphone",
      sub: "der Hebamme",
    });
    expect(text(node("m", "mobil", "Dienst-Smartphone")).sub).toBe("");
  });

  it("zeigt Nummer und freien Namen", () => {
    expect(text(node("a", "kon"), node("b", "kon"))).toEqual({
      title: "Konnektor 1",
      sub: "",
    });
    expect(text(node("p", "pc", "PCs Labor")).sub).toBe("PCs Labor");
    expect(text(node("a", "kon", "Empfang"))).toEqual({
      title: "Konnektor",
      sub: "Empfang",
    });
  });
});
