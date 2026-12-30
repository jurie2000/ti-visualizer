import { deflateSync } from "fflate";
import DICTIONARY from "./dictionary2.txt?raw";
import { MAX_FILE_BYTES } from "./parse";

/** Fassung 2 mit Wörterbuch: base64url für Links. */
const LINK = "2.";
/** Fassung 2 als Ziffern: Ein QR-Code fasst davon rund ein Viertel mehr als von base64. */
const DIGITS = "2n.";
/** Fassung 1 kam ohne Wörterbuch und Trennzeichen aus, geteilte Links gehen weiter. */
const OLD_LINK = "1.";
const OLD_DIGITS = "1n.";
/** Mehr Ziffern passen in keinen QR-Code. */
const MAX_DIGITS = 7089;
/** Apples Link-Erkennung schneidet Adressen nach rund 300 Zeichen ohne Trennzeichen ab (#588). */
const GROUP = 250;

/**
 * Geräte, Verbindungen und Texte aus den Beispielen, höchstens 32 KB. Gehört fest
 * zu Fassung 2: Eine Änderung macht alle geteilten Links unlesbar.
 */
const dictionary = new TextEncoder().encode(DICTIONARY);
const joined = (...parts: Uint8Array[]) => {
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.length;
  }
  return all;
};
/** Kopf eines ungepackten Deflate-Blocks: So kennt auch `DecompressionStream` das Wörterbuch. */
const blockHead = () => {
  const n = dictionary.length;
  const size = [n & 255, n >> 8];
  return Uint8Array.of(0, ...size, ...size.map((b) => b ^ 255));
};

/** Entpackt höchstens `limit` Bytes, eine Zip-Bombe bricht dort ab. */
async function inflate(bytes: Uint8Array<ArrayBuffer>, limit = MAX_FILE_BYTES) {
  const reader = (new Response(bytes).body as ReadableStream)
    .pipeThrough(
      new DecompressionStream("deflate-raw") as unknown as TransformStream,
    )
    .getReader() as ReadableStreamDefaultReader<Uint8Array>;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "";
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      return undefined;
    }
    text += decoder.decode(value, { stream: true });
  }
}

async function inflateNew(bytes: Uint8Array<ArrayBuffer>) {
  const text = await inflate(
    joined(blockHead(), dictionary, bytes),
    dictionary.length + MAX_FILE_BYTES,
  );
  return text?.slice(DICTIONARY.length);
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
  /**
   * Inhalt für den QR-Code: Kennung und Zifferngruppen, zu verbinden mit „-“.
   * `undefined`, wenn er zu groß ist.
   */
  code: { head: string; groups: string[] } | undefined;
}

/** Packt einen Dateitext so klein, dass er in Link und QR-Code passt (H-6). */
export function pack(text: string): Packed {
  const bytes = deflateSync(new TextEncoder().encode(text), {
    level: 9,
    dictionary,
  });
  // Ein Byte braucht gut 2,4 Ziffern
  const digits = bytes.length * 2.4 > MAX_DIGITS ? undefined : toDigits(bytes);
  return {
    link: LINK + toBase64(bytes),
    code:
      digits && digits.length <= MAX_DIGITS
        ? {
            head: DIGITS,
            groups:
              digits.match(new RegExp(`.{1,${String(GROUP)}}`, "g")) ?? [],
          }
        : undefined,
  };
}

/** Bytes aus einem Inhalt mit der Kennung für Link oder Ziffern. */
const bytesOf = (content: string, link: string, code: string) => {
  if (content.startsWith(code)) {
    const digits = content.slice(code.length).replaceAll("-", "");
    return /^\d+$/.test(digits) && digits.length <= MAX_DIGITS
      ? fromDigits(digits)
      : undefined;
  }
  return content.startsWith(link)
    ? fromBase64(content.slice(link.length))
    : undefined;
};

/** Gegenstück zu `pack`. `undefined`, wenn der Inhalt beschädigt oder zu groß ist. */
export async function unpack(content: string): Promise<string | undefined> {
  if (content.length > MAX_FILE_BYTES * 2) return undefined;
  try {
    const bytes = bytesOf(content, LINK, DIGITS);
    if (bytes) return await inflateNew(bytes);
    const old = bytesOf(content, OLD_LINK, OLD_DIGITS);
    if (old) return await inflate(old);
  } catch {
    // Abgeschnittener oder veränderter Inhalt
  }
  return undefined;
}
