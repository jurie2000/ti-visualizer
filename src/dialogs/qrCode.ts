import qrcode from "qrcode-generator";

/** Heller Rand, den Kameras brauchen, in Modulen. */
const QUIET = 4;

export interface QrCode {
  /** Kantenlänge samt Rand in Modulen. */
  size: number;
  /** Dunkle Module als SVG-Pfad. */
  path: string;
}

/** Adresse als Text, das Projekt als Zifferngruppen mit „-“ dazwischen. `undefined`, wenn beides zusammen nicht passt. */
export function qrCode(text: string, groups: string[]): QrCode | undefined {
  const qr = qrcode(0, "L");
  qr.addData(text, "Byte");
  groups.forEach((digits, i) => {
    if (i > 0) qr.addData("-", "Alphanumeric");
    qr.addData(digits, "Numeric");
  });
  try {
    qr.make();
  } catch {
    return undefined;
  }
  const n = qr.getModuleCount();
  let path = "";
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      if (qr.isDark(y, x))
        path += `M${String(x + QUIET)} ${String(y + QUIET)}h1v1h-1z`;
  return { size: n + 2 * QUIET, path };
}

/** Das Bild zum Speichern, acht Pixel je Modul. */
export function qrPicture({ size, path }: QrCode): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size * 8;
  const ctx = canvas.getContext("2d");
  return new Promise((done, failed) => {
    if (!ctx) {
      failed(new Error("Canvas fehlt"));
      return;
    }
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(8, 8);
    ctx.fillStyle = "#000";
    ctx.fill(new Path2D(path));
    canvas.toBlob((blob) => {
      if (blob) done(blob);
      else failed(new Error("Bild fehlt"));
    });
  });
}
