import { beforeEach, describe, expect, it } from "vitest";
import { parse, serialize } from "../persistence";
import { LIMITS, loadCatalog } from "../schema";
import { emptyTopology, useTopology } from "./topologyStore";

const s = () => useTopology.getState();
const zones = () => s().topology.zones;
const area = { x: 0, y: 0, w: 400, h: 300 };
const zone = () => {
  const r = s().addZone(area);
  if (!r.ok || !r.id) throw new Error("addZone");
  return r.id;
};
const device = (x: number, y: number) => {
  const r = s().addNode("pc", { x, y });
  if (!r.ok || !r.id) throw new Error("addNode");
  return r.id;
};
const pos = (id: string) =>
  s().topology.nodes.find((n) => n.id === id)?.position;

beforeEach(() => {
  s().reset(emptyTopology());
});

describe("FR-15 Zonen im Store", () => {
  it("legt eine benannte Zone in einem Rückgängig-Schritt an", () => {
    s().addZone(area, "Apotheke am Markt");
    expect(zones()[0]?.label).toBe("Apotheke am Markt");
    s().undo();
    expect(zones()).toHaveLength(0);
  });

  it("legt Zonen mit eindeutiger ID an und macht es rückgängig", () => {
    expect(zone()).toBe("zone-1");
    expect(zone()).toBe("zone-2");
    s().undo();
    expect(zones().map((z) => z.id)).toEqual(["zone-1"]);
  });

  it("lehnt die 51. Zone ab", () => {
    for (let i = 0; i < LIMITS.zones; i++) zone();
    expect(s().addZone(area).ok).toBe(false);
    expect(zones()).toHaveLength(LIMITS.zones);
  });

  it("benennt: entfernt Steuer- und Formatzeichen, leerer Name löscht ihn", () => {
    const id = zone();
    expect(s().setZone(id, { label: "  Pra\u202eis\u0000  " }).ok).toBe(true);
    expect(zones()[0]?.label).toBe("Prais");
    s().setZone(id, { label: " " });
    expect(zones()[0]).not.toHaveProperty("label");
  });

  it("lehnt zu lange Namen und ungültige Größen ab", () => {
    const id = zone();
    expect(s().setZone(id, { label: "x".repeat(LIMITS.name + 1) }).ok).toBe(
      false,
    );
    expect(s().setZone(id, { w: 0 }).ok).toBe(false);
    expect(s().setZone(id, { h: Number.NaN }).ok).toBe(false);
    expect(s().setZone("nix", { label: "a" }).ok).toBe(false);
    expect(zones()[0]?.area).toEqual(area);
  });

  it("färbt und macht es rückgängig", () => {
    const id = zone();
    s().setZone(id, { tone: "accent" });
    expect(zones()[0]?.tone).toBe("accent");
    s().undo();
    expect(zones()[0]?.tone).toBe("sage");
  });

  it("T-715: ohne Einstellung bewegt Verschieben nur die Zone, die Geräte darin bleiben", () => {
    const id = zone();
    const inside = device(50, 50);
    s().moveZone(id, { x: 100, y: 20 });
    expect(zones()[0]?.area).toMatchObject({ x: 100, y: 20 });
    expect(pos(inside)).toEqual({ x: 50, y: 50 });
  });

  it("T-715: Einstellung Zone mit Elementen: Verschieben nimmt die Geräte darin mit, als ein Schritt, Geräte außerhalb bleiben", () => {
    const id = zone();
    s().setZone(id, { withContents: true });
    const inside = device(50, 50);
    const outside = device(900, 50);
    const before = s().past.length;
    s().moveZone(id, { x: 100, y: 20 });
    expect(zones()[0]?.area).toMatchObject({ x: 100, y: 20 });
    expect(pos(inside)).toEqual({ x: 150, y: 70 });
    expect(pos(outside)).toEqual({ x: 900, y: 50 });
    expect(s().past.length).toBe(before + 1);
    s().undo();
    expect(pos(inside)).toEqual({ x: 50, y: 50 });
    expect(zones()[0]?.area.x).toBe(0);
    expect(zones()[0]?.withContents).toBe(true);
  });

  it("entfernt nur die Zone, Geräte bleiben, rückgängig bringt sie zurück", () => {
    const id = zone();
    device(50, 50);
    s().removeZone(id);
    expect(zones()).toEqual([]);
    expect(s().topology.nodes).toHaveLength(1);
    s().undo();
    expect(zones()).toHaveLength(1);
  });

  it("[B-12] samt Inhalt gehen Geräte und Räume mit, Äußeres bleibt, ein Schritt", () => {
    s().addZone({ ...area, h: 400 }, undefined, "stockwerk");
    const floor = "zone-1";
    s().addZone({ x: 10, y: 10, w: 200, h: 200 }, undefined, "raum");
    device(50, 50);
    const outside = device(900, 50);
    const before = s().topology;
    s().removeZone(floor, true);
    expect(zones()).toEqual([]);
    expect(s().topology.nodes.map((n) => n.id)).toEqual([outside]);
    s().undo();
    expect(s().topology).toEqual(before);
  });

  it("T-716: setZone setzt Lage und Größe in einem Schritt, Form bleibt", () => {
    const id = zone();
    s().setZone(id, { shape: "ellipse" });
    const before = s().past.length;
    s().setZone(id, { x: -20, y: 5, w: 120, h: 90 });
    expect(zones()[0]).toMatchObject({
      shape: "ellipse",
      area: { x: -20, y: 5, w: 120, h: 90 },
    });
    expect(s().past.length).toBe(before + 1);
  });

  it("T-715: Form bei Anlegen und Ändern, ohne Angabe bleibt sie leer (= Rechteck)", () => {
    const plain = zone();
    expect(zones().find((z) => z.id === plain)).not.toHaveProperty("shape");
    s().addZone(area, undefined, "ellipse");
    expect(zones().at(-1)?.shape).toBe("ellipse");
    s().setZone(plain, { shape: "ellipse" });
    expect(zones().find((z) => z.id === plain)?.shape).toBe("ellipse");
    s().undo();
    expect(zones().find((z) => z.id === plain)).not.toHaveProperty("shape");
  });
});

describe("[B-17] Gebäude im Store", () => {
  const add = (tool: "gebaeude" | "stockwerk" | "raum", x: number, y = 0) => {
    const side = { gebaeude: 1000, stockwerk: 400, raum: 100 }[tool];
    const r = s().addZone({ x, y, w: side, h: side }, undefined, tool);
    if (!r.ok || !r.id) throw new Error("addZone");
    return r.id;
  };
  const get = (id: string) => zones().find((z) => z.id === id);
  /** Gebäude ohne Erdgeschoss, wie es ältere Dateien enthalten. */
  const shell = (x: number) => {
    const id = add("gebaeude", x);
    const eg = zones().at(-1)?.id ?? "";
    s().removeZone(eg);
    return id;
  };

  it("jedes Gebäude hat einen Namen, eigene Ebenen und ein eigenes Treppenhaus", () => {
    const [a, b] = [shell(0), shell(2000)];
    expect([get(a)?.label, get(b)?.label]).toEqual(["Gebäude 1", "Gebäude 2"]);
    const aEg = add("stockwerk", 10);
    const aUg = add("stockwerk", 10, 500);
    const bEg = add("stockwerk", 2010);
    expect([aEg, aUg, bEg].map((id) => get(id)?.label)).toEqual([
      "EG",
      "UG",
      "EG",
    ]);
    s().setZone(aEg, { access: "fahrstuhl" });
    expect(get(aUg)?.access).toBe("fahrstuhl");
    expect(get(bEg)?.access).toBeUndefined();
    expect(get(add("stockwerk", 2010, 500))?.access).toBeUndefined();
  });

  it("#556: eigene Farbe und neue Standardfarben bleiben in der Datei, Ungültiges fällt weg", () => {
    const catalog = loadCatalog();
    const load = (tone: string) => {
      const file = parse(
        serialize(s().topology, catalog).replace('"sage"', `"${tone}"`),
        catalog,
      );
      return file.ok ? file.topology.zones[0]?.tone : undefined;
    };
    zone();
    expect(["#3a7ca5", "sky", "accent"].map(load)).toEqual([
      "#3a7ca5",
      "sky",
      "accent",
    ]);
    expect(["#12", "red;x", "url(x)"].map(load)).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
  });

  it("[R-10] Platz im Raum: ein Schritt, der Plan bleibt, die Datei behält ihn", () => {
    const id = add("gebaeude", 0);
    const area = get(id)?.area;
    const place = { dx: 200, dy: -40, turn: 90 };
    expect(s().setZone(id, { place }).ok).toBe(true);
    expect(get(id)).toMatchObject({ place, area });
    const catalog = loadCatalog();
    const file = parse(serialize(s().topology, catalog), catalog);
    expect(file.ok && file.topology.zones[0]?.place).toEqual(place);
    s().undo();
    expect(get(id)?.place).toBeUndefined();
    s().redo();
    // Zurück im Plan oder ohne Gebäude steht nichts mehr in der Datei
    s().setZone(id, { place: { dx: 0, dy: 0, turn: 0 } });
    expect(get(id)).not.toHaveProperty("place");
    expect(s().setZone(id, { place: { ...place, turn: 400 } }).ok).toBe(false);
  });

  it("nimmt Stockwerke, Räume und Geräte beim Verschieben und Entfernen mit", () => {
    const a = shell(0);
    const eg = add("stockwerk", 10);
    const raum = add("raum", 20);
    const pc = device(30, 30);
    s().moveZone(a, { x: 100, y: 0 });
    expect([get(eg)?.area.x, get(raum)?.area.x, pos(pc)?.x]).toEqual([
      110, 120, 130,
    ]);
    s().removeZone(a, true);
    expect(zones()).toEqual([]);
    expect(s().topology.nodes).toEqual([]);
  });

  it("[B-20] ein Raum unterhalb des Flurs bekommt seine Tür oben", () => {
    add("stockwerk", 0);
    const oben = add("raum", 20, 20);
    const unten = add("raum", 20, 220);
    expect(get(oben)).not.toHaveProperty("door");
    expect(get(unten)?.door).toEqual({ side: "top", at: "end" });
  });

  it("[B-22] #557: ein neues Gebäude hat ein Erdgeschoss, beides in einem Schritt", () => {
    const steps = s().past.length;
    const id = add("gebaeude", 0);
    expect(zones()).toHaveLength(2);
    expect(zones()[1]).toMatchObject({
      kind: "stockwerk",
      level: 0,
      label: "EG",
      area: { x: 110, y: 30, w: 730, h: 940 },
    });
    expect(s().past).toHaveLength(steps + 1);
    s().undo();
    expect(get(id)).toBeUndefined();
    expect(zones()).toEqual([]);
  });

  it("[B-22] #557: Obergeschoss und Keller: das Gebäude wächst, Inhalt und Darunterliegendes rücken nach", () => {
    const a = add("gebaeude", 0);
    const eg = zones()[1]?.id ?? "";
    s().setZone(eg, { access: "fahrstuhl" });
    const pc = device(200, 100);
    const unten = device(200, 1100);
    // Beginnt neben dem Gebäude und reicht tiefer: bleibt samt Gerät stehen
    s().addZone({ x: 2000, y: 0, w: 400, h: 2000 });
    const daneben = device(2100, 1500);
    const steps = s().past.length;
    s().addFloor(a, 1);
    expect(s().past).toHaveLength(steps + 1);
    expect(zones().at(-1)).toMatchObject({
      label: "1. OG",
      level: 1,
      access: "fahrstuhl",
      area: { x: 110, y: 30, w: 730, h: 940 },
    });
    expect(get(eg)?.area.y).toBe(1020);
    expect(get(a)?.area.h).toBe(1990);
    expect([pc, unten, daneben].map((id) => pos(id)?.y)).toEqual([
      1090, 2090, 1500,
    ]);
    s().addFloor(a, -1);
    expect(zones().at(-1)).toMatchObject({
      label: "UG",
      level: -1,
      area: { x: 110, y: 2010, w: 730, h: 940 },
    });
    expect(get(a)?.area.h).toBe(2980);
    expect([pc, unten, daneben].map((id) => pos(id)?.y)).toEqual([
      1090, 3080, 1500,
    ]);
  });

  it("[B-22] ein leeres Gebäude beginnt mit dem Erdgeschoss, vorhandener Platz wird genutzt", () => {
    const a = shell(0);
    s().addFloor(a, -1);
    expect(zones().at(-1)?.label).toBe("EG");
    const eg = zones().at(-1)?.id ?? "";
    s().setZone(eg, { h: 300 });
    s().addFloor(a, -1);
    expect(zones().at(-1)?.area.y).toBe(380);
    expect(get(a)?.area.h).toBe(1000);
  });
});
