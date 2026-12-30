import { MAX_FILE_BYTES } from "./parse";

/** Fassung 1: base64url für Links. */
const LINK = "1.";
/** Fassung 1 als Ziffern: Ein QR-Code fasst davon rund ein Viertel mehr als von base64. */
const DIGITS = "1n.";
/** Mehr Ziffern passen in keinen QR-Code. */
export const MAX_DIGITS = 7089;

const through = (content: BodyInit, stream: GenericTransformStream) =>
  (new Response(content).body as ReadableStream).pipeThrough(
    stream as TransformStream,
  );

const deflate = async (text: string) =>
  new Uint8Array(
    await new Response(
      through(text, new CompressionStream("deflate-raw")),
    ).arrayBuffer(),
  );

/** Entpackt höchstens `MAX_FILE_BYTES`, eine Zip-Bombe bricht dort ab. */
async function inflate(bytes: Uint8Array<ArrayBuffer>) {
  const reader = through(
    bytes,
    new DecompressionStream("deflate-raw"),
  ).getReader() as ReadableStreamDefaultReader<Uint8Array>;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "";
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.length;
    if (size > MAX_FILE_BYTES) {
      await reader.cancel();
      return undefined;
    }
    text += decoder.decode(value, { stream: true });
  }
}

const toBase64 = (bytes: Uint8Array) => {
  let raw = "";
  for (const b of bytes) raw += String.fromCharCode(b);
  return btoa(raw)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
};
const fromBase64 = (text: string) =>
  Uint8Array.from(
    atob(text.replaceAll("-", "+").replaceAll("_", "/")),
    (c) => c.codePointAt(0) ?? 0,
  );

/** Die Bytes als eine Dezimalzahl, vorn eine 1, sonst gingen führende Nullen verloren. */
const toDigits = (bytes: Uint8Array) =>
  BigInt(
    `0x01${[...bytes].map((b) => b.toString(16).padStart(2, "0")).join("")}`,
  ).toString();
const fromDigits = (digits: string) => {
  const hex = BigInt(digits).toString(16).slice(1);
  return Uint8Array.from(hex.match(/../g) ?? [], (h) => Number.parseInt(h, 16));
};

export interface Packed {
  /** Inhalt für den Link. */
  link: string;
  /** Inhalt für den QR-Code: Kennung und Ziffern, `undefined` wenn er zu groß ist. */
  code: { head: string; digits: string } | undefined;
}

/** Packt einen Dateitext so klein, dass er in Link und QR-Code passt (H-6). */
export async function pack(text: string): Promise<Packed> {
  const bytes = await deflate(text);
  // Ein Byte braucht gut 2,4 Ziffern
  const digits = bytes.length * 2.4 > MAX_DIGITS ? undefined : toDigits(bytes);
  return {
    link: LINK + toBase64(bytes),
    code:
      digits && digits.length <= MAX_DIGITS
        ? { head: DIGITS, digits }
        : undefined,
  };
}

/** Gegenstück zu `pack`. `undefined`, wenn der Inhalt beschädigt oder zu groß ist. */
export async function unpack(content: string): Promise<string | undefined> {
  try {
    if (content.startsWith(DIGITS)) {
      const digits = content.slice(DIGITS.length);
      return /^\d+$/.test(digits) && digits.length <= MAX_DIGITS
        ? await inflate(fromDigits(digits))
        : undefined;
    }
    if (content.startsWith(LINK) && content.length <= MAX_FILE_BYTES * 2)
      return await inflate(fromBase64(content.slice(LINK.length)));
  } catch {
    // Abgeschnittener oder veränderter Inhalt
  }
  return undefined;
}
