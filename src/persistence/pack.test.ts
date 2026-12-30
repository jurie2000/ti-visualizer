import { describe, expect, it } from "vitest";
import presets from "../../catalog/1/presets.json";
import { qrCode } from "../dialogs/qrCode";
import { pack, unpack } from "./pack";
import { MAX_FILE_BYTES } from "./parse";

describe("Projekt packen (H-6)", () => {
  it.each(presets.map((p) => [p.id, p.topology] as const))(
    "%s kommt aus Link und Ziffern unverändert zurück und passt in einen QR-Code",
    async (_, topology) => {
      const text = JSON.stringify({ topology });
      const { link, code } = await pack(text);
      expect(link).toMatch(/^1\.[\w-]+$/);
      expect(await unpack(link)).toBe(text);
      if (!code) throw new Error("zu groß");
      expect(await unpack(code.head + code.digits)).toBe(text);
      expect(qrCode("https://example.org/#/", code.digits)).toBeDefined();
    },
  );

  it("behält führende Nullen und Umlaute", async () => {
    const text = "\u0000\u0000Praxis Müller 🏥";
    const { link, code } = await pack(text);
    expect(await unpack(link)).toBe(text);
    expect(await unpack(`${code?.head ?? ""}${code?.digits ?? ""}`)).toBe(text);
  });

  it("bietet für zu große Projekte nur den Link an", async () => {
    let seed = 1;
    const noise = Array.from({ length: 9000 }, () => {
      seed = (seed * 48271) % 2147483647;
      return String.fromCharCode(33 + (seed % 90));
    }).join("");
    const { link, code } = await pack(noise);
    expect(code).toBeUndefined();
    expect(await unpack(link)).toBe(noise);
  });

  it("bricht beim Entpacken über 1 MB ab", async () => {
    const { link } = await pack("a".repeat(MAX_FILE_BYTES + 1));
    expect(link.length).toBeLessThan(3000);
    expect(await unpack(link)).toBeUndefined();
  });

  it.each([
    "",
    "1.",
    "1.%%%",
    "1.abc",
    "1n.",
    "1n.12",
    "1n.12x",
    `1n.${"9".repeat(8000)}`,
    "9.abc",
  ])("lehnt „%s“ ab", async (content) => {
    expect(await unpack(content)).toBeUndefined();
  });

  it("lehnt einen abgeschnittenen Link ab", async () => {
    const { link } = await pack(JSON.stringify(presets[0]));
    expect(await unpack(link.slice(0, -40))).toBeUndefined();
  });
});
