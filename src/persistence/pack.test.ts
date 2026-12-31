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
      const { link, code } = pack(text);
      expect(link).toMatch(/^2\.[\w-]+$/);
      expect(await unpack(link)).toBe(text);
      if (!code) throw new Error("zu groß");
      expect(await unpack(code.head + code.groups.join("-"))).toBe(text);
      expect(qrCode("https://example.org/#/", code.groups)).toBeDefined();
      // Apples Link-Erkennung bricht nach rund 300 Zeichen ab (#588)
      expect(Math.max(...code.groups.map((g) => g.length))).toBeLessThanOrEqual(
        250,
      );
    },
  );

  // Schlägt das fehl, öffnen sich schon geteilte Links nicht mehr
  it.each([
    ["1.CyhKrMgsVvA9vCcnJ7UIAA", "Praxis Müller"],
    ["1n.355113081336419159103051778623658067968", "Praxis Müller"],
    [
      "2.w6MfZRekgu_hPaAjXpRqAQ",
      '{"format":"ti-visualizer","name":"Praxis Müller"}',
    ],
    [
      "2n.600328807250997400118501341542493743617",
      '{"format":"ti-visualizer","name":"Praxis Müller"}',
    ],
  ])("öffnet den geteilten Inhalt %s weiter (H-7)", async (content, text) => {
    expect(await unpack(content)).toBe(text);
  });

  it("behält führende Nullen und Umlaute", async () => {
    const text = "\u0000\u0000Praxis Müller 🏥";
    const { link, code } = pack(text);
    expect(await unpack(link)).toBe(text);
    expect(
      await unpack((code?.head ?? "") + (code?.groups.join("-") ?? "")),
    ).toBe(text);
  });

  it("bietet für zu große Projekte nur den Link an", async () => {
    let seed = 1;
    const noise = Array.from({ length: 9000 }, () => {
      seed = (seed * 48271) % 2147483647;
      return String.fromCharCode(33 + (seed % 90));
    }).join("");
    const { link, code } = pack(noise);
    expect(code).toBeUndefined();
    expect(await unpack(link)).toBe(noise);
  });

  it("bricht beim Entpacken über 1 MB ab", async () => {
    const { link } = pack("a".repeat(MAX_FILE_BYTES + 1));
    expect(link.length).toBeLessThan(3000);
    expect(await unpack(link)).toBeUndefined();
  });

  it.each([
    "",
    "1.",
    "2.",
    "2.%%%",
    "2n.",
    "2n.-",
    "2n.12x",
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

  // Beides ließe sich entpacken, stammt aber aus keinem QR-Code
  it("lehnt Ziffern in anderer Schreibweise und zu lange Ziffernfolgen ab", async () => {
    const digits = 600328807250997400118501341542493743617n;
    expect(await unpack(`2n.${String(digits)}`)).toBeDefined();
    expect(await unpack(`2n.0x${digits.toString(16)}`)).toBeUndefined();

    const bytes = (n: number) => {
      const text = "ä".repeat(n);
      // Ungepackter Deflate-Block, vorn die 1 wie in `toDigits`
      const raw = new TextEncoder().encode(text);
      const size = [raw.length & 255, raw.length >> 8];
      const all = [1, 1, ...size, ...size.map((b) => b ^ 255), ...raw];
      const hex = all.map((b) => b.toString(16).padStart(2, "0")).join("");
      return { text, digits: BigInt(`0x${hex}`).toString() };
    };
    const fits = bytes(1400);
    expect(fits.digits.length).toBeLessThanOrEqual(7089);
    expect(await unpack(`1n.${fits.digits}`)).toBe(fits.text);
    const long = bytes(1500);
    expect(long.digits.length).toBeGreaterThan(7089);
    expect(await unpack(`1n.${long.digits}`)).toBeUndefined();
  });

  it("lehnt einen abgeschnittenen Link ab", async () => {
    const { link } = pack(JSON.stringify(presets[0]));
    expect(await unpack(link.slice(0, -40))).toBeUndefined();
  });
});
