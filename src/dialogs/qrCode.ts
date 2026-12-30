import qrcode from "qrcode-generator";

/** Heller Rand, den Kameras brauchen, in Modulen. */
const QUIET = 4;
/** Anteil des Logos an der Kante. Fehlerkorrektur M gleicht die verdeckten Module aus. */
const LOGO = 0.19;
/** Pixel je Modul im gespeicherten Bild. */
const PIXELS = 8;

/** Feste Farben: Kameras lesen dunkel auf hell, auch im dunklen Farbschema. */
const DARK = "#402310";
const BROWN = "#944d1e";
const LIGHT = "#fff2eb";

/** Symbol aus der Kopfzeile (Lucide „Network“) auf 24 mal 24 Einheiten. */
const ICON =
  "M17 16h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1zM3 16h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1zM10 2h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3M12 12V8";

export interface QrCode {
  /** Kantenlänge samt Rand in Modulen. */
  size: number;
  /** Gefüllte Flächen als SVG-Pfade. */
  shapes: { path: string; color: string }[];
  /** Linien des Logos. Fehlt, wenn das Projekt den Platz braucht. */
  icon: { path: string; color: string; at: number; scale: number } | undefined;
}

/** Quadrat mit runden Ecken als SVG-Pfad. */
const box = (x: number, y: number, side: number, r: number) => {
  const s = String(side - 2 * r);
  const a = `a${String(r)} ${String(r)} 0 0 1 `;
  return `M${String(x + r)} ${String(y)}h${s}${a}${String(r)} ${String(r)}v${s}${a}-${String(r)} ${String(r)}h-${s}${a}-${String(r)}-${String(r)}v-${s}${a}${String(r)}-${String(r)}z`;
};

/** Adresse als Text, das Projekt als Zifferngruppen mit „-“ dazwischen. `undefined`, wenn beides zusammen nicht passt. */
export function qrCode(text: string, groups: string[]): QrCode | undefined {
  for (const level of ["M", "L"] as const) {
    const qr = qrcode(0, level);
    qr.addData(text, "Byte");
    groups.forEach((digits, i) => {
      if (i > 0) qr.addData("-", "Alphanumeric");
      qr.addData(digits, "Numeric");
    });
    try {
      qr.make();
    } catch {
      continue;
    }
    return draw(qr, level === "M");
  }
  return undefined;
}

function draw(qr: ReturnType<typeof qrcode>, withLogo: boolean): QrCode {
  const n = qr.getModuleCount();
  // Ungerade wie die Zahl der Module, damit das Logo genau in der Mitte sitzt
  const hole = withLogo ? 2 * Math.round((n * LOGO) / 2) + 1 : 0;
  const from = (n - hole) / 2;
  const eyes = [
    [0, 0],
    [n - 7, 0],
    [0, n - 7],
  ] as const;
  const within = (v: number, start: number, length: number) =>
    v >= start && v < start + length;
  const dark = (x: number, y: number) =>
    within(x, 0, n) &&
    within(y, 0, n) &&
    qr.isDark(y, x) &&
    !(within(x, from, hole) && within(y, from, hole)) &&
    !eyes.some(([ex, ey]) => within(x, ex, 7) && within(y, ey, 7));

  let dots = "";
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (!dark(x, y)) continue;
      const start = x;
      while (dark(x + 1, y)) x++;
      // Eine Ecke ist rund, wenn dort kein dunkles Modul anschließt
      const r = (at: number, side: number) => (dark(at, y + side) ? 0 : 0.5);
      const [tl, tr, br, bl] = [r(start, -1), r(x, -1), r(x, 1), r(start, 1)];
      const arc = (rad: number, dx: number, dy: number) =>
        rad ? `a.5 .5 0 0 1 ${String(dx * rad)} ${String(dy * rad)}` : "";
      const [X, Y, E] = [start + QUIET, y + QUIET, x + QUIET + 1];
      dots += `M${String(X + tl)} ${String(Y)}H${String(E - tr)}${arc(tr, 1, 1)}V${String(Y + 1 - br)}${arc(br, -1, 1)}H${String(X + bl)}${arc(bl, -1, -1)}V${String(Y + tl)}${arc(tl, 1, -1)}z`;
    }

  const shapes = [{ path: dots, color: DARK }];
  for (const [ex, ey] of eyes) {
    const [x, y] = [ex + QUIET, ey + QUIET];
    shapes.push(
      { path: box(x, y, 7, 2.2), color: DARK },
      { path: box(x + 1, y + 1, 5, 1.3), color: "#fff" },
      { path: box(x + 2, y + 2, 3, 1), color: BROWN },
    );
  }
  const at = from + QUIET;
  if (withLogo)
    shapes.push({
      path: box(at + hole * 0.07, at + hole * 0.07, hole * 0.86, hole * 0.24),
      color: BROWN,
    });
  return {
    size: n + 2 * QUIET,
    shapes,
    icon: withLogo
      ? {
          path: ICON,
          color: LIGHT,
          at: at + hole * 0.22,
          scale: (hole * 0.56) / 24,
        }
      : undefined,
  };
}

/** Kürzt eine Zeile, bis sie in `width` passt. */
const fitted = (
  ctx: CanvasRenderingContext2D,
  text: string,
  width: number,
): string => {
  if (ctx.measureText(text).width <= width) return text;
  const letters = Array.from(text);
  while (
    letters.length > 1 &&
    ctx.measureText(`${letters.join("")}…`).width > width
  )
    letters.pop();
  return `${letters.join("").trimEnd()}…`;
};

/** Das Bild zum Speichern: Karte mit Code und Name des Projekts (H-5). */
export async function qrPicture(
  { size, shapes, icon }: QrCode,
  name: string,
): Promise<Blob> {
  const side = size * PIXELS;
  // Alle Maße hängen an der Kante, damit große und kleine Codes gleich aussehen
  const edge = Math.round(side * 0.047);
  const canvas = document.createElement("canvas");
  canvas.width = side + 2 * edge;
  canvas.height = side + Math.round(side * 0.26);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas fehlt");
  const big = Math.round(side * 0.068);
  const small = Math.round(side * 0.044);
  // Lädt nicht jede Schrift, nimmt das Bild die Ersatzschrift
  await Promise.allSettled([
    document.fonts.load(`${String(big)}px Caprasimo`, name),
    document.fonts.load(`${String(small)}px Figtree`),
  ]);

  const card = (
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    color: string,
  ) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = color;
    ctx.fill();
  };
  card(0, 0, canvas.width, canvas.height, side * 0.094, BROWN);
  card(edge, edge, side, side, side * 0.057, "#fff");

  ctx.save();
  ctx.translate(edge, edge);
  ctx.scale(PIXELS, PIXELS);
  for (const { path, color } of shapes) {
    ctx.fillStyle = color;
    ctx.fill(new Path2D(path));
  }
  if (icon) {
    ctx.translate(icon.at, icon.at);
    ctx.scale(icon.scale, icon.scale);
    ctx.strokeStyle = icon.color;
    ctx.lineWidth = 2;
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.stroke(new Path2D(icon.path));
  }
  ctx.restore();

  ctx.fillStyle = LIGHT;
  ctx.textAlign = "center";
  const middle = canvas.width / 2;
  const heading = (px: number) => {
    ctx.font = `${String(px)}px Caprasimo, sans-serif`;
  };
  heading(big);
  // Lange Namen erst kleiner, dann gekürzt
  const share = Math.max(Math.min(side / ctx.measureText(name).width, 1), 0.6);
  heading(Math.floor(big * share));
  ctx.fillText(fitted(ctx, name, side), middle, edge + side * 1.09);
  ctx.font = `${String(small)}px Figtree, sans-serif`;
  ctx.fillText("Scannen und ansehen", middle, edge + side * 1.157);

  return new Promise((done, failed) => {
    canvas.toBlob((blob) => {
      if (blob) done(blob);
      else failed(new Error("Bild fehlt"));
    });
  });
}
