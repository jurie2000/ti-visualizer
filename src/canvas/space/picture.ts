/** Bildpunkte je Pixel der Ansicht. */
const SCALE = 2;

/** Symbol eines Namens als Bild. Die Farbe steht nur im Stil der Seite, das Bild braucht sie als Attribut. */
async function imageOf(svg: SVGElement) {
  const copy = svg.cloneNode(true) as SVGElement;
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copy.setAttribute("color", getComputedStyle(svg).color);
  const image = new Image();
  image.src = `data:image/svg+xml,${encodeURIComponent(copy.outerHTML)}`;
  await image.decode();
  return image;
}

/** Kürzt wie `text-overflow: ellipsis`. */
export function shorten(
  text: string,
  width: number,
  measure: (text: string) => number,
) {
  // Die Breite aus dem Layout ist gerundet
  if (measure(text) <= width + 1) return text;
  let end = text.length;
  while (end > 0 && measure(`${text.slice(0, end)}…`) > width) end--;
  return `${text.slice(0, end).trimEnd()}…`;
}

/**
 * Bild der 3D-Ansicht samt Namen (R-13). Die Namen sind HTML über der Szene und
 * werden mit ihrem berechneten Stil nachgezeichnet.
 *
 * @param render zeichnet die Szene mit der gegebenen Zahl von Bildpunkten je Pixel
 * @throws wenn der Browser kein Bild erzeugt
 */
export async function pictureOf(
  scene: HTMLCanvasElement,
  labels: Iterable<HTMLElement>,
  render: (scale: number) => void,
): Promise<Blob> {
  const at = scene.getBoundingClientRect();
  const sheet = document.createElement("canvas");
  sheet.width = Math.round(at.width * SCALE);
  sheet.height = Math.round(at.height * SCALE);
  const pen = sheet.getContext("2d");
  if (!pen) throw new Error("Kein Bild möglich");
  pen.scale(SCALE, SCALE);
  pen.fillStyle = getComputedStyle(document.body).backgroundColor;
  pen.fillRect(0, 0, at.width, at.height);
  // WebGL behält sein Bild nur bis zum Ende des Zeichnens
  render(SCALE);
  pen.drawImage(scene, 0, 0, at.width, at.height);
  pen.translate(-at.x, -at.y);
  // Lage und Stil vor dem ersten Warten lesen, die Ansicht könnte sich weiterdrehen
  const drawn = [...labels]
    .filter((el) => !el.classList.contains("is-off"))
    .map((el) => {
      const { backgroundColor, borderTopColor, borderTopLeftRadius, font } =
        getComputedStyle(el);
      return {
        box: el.getBoundingClientRect(),
        fill: backgroundColor,
        stroke: borderTopColor,
        radius: parseFloat(borderTopLeftRadius) || 0,
        font,
        color: getComputedStyle(el).color,
        texts: [...el.querySelectorAll("span")].map((span) => ({
          text: span.textContent,
          box: span.getBoundingClientRect(),
        })),
        icons: [...el.querySelectorAll("svg")].map((svg) => ({
          box: svg.getBoundingClientRect(),
          image: imageOf(svg),
        })),
      };
    });
  for (const {
    box,
    fill,
    stroke,
    radius,
    font,
    color,
    texts,
    icons,
  } of drawn) {
    pen.beginPath();
    pen.roundRect(box.x, box.y, box.width, box.height, radius);
    pen.fillStyle = fill;
    pen.strokeStyle = stroke;
    pen.fill();
    pen.stroke();
    pen.font = font;
    pen.fillStyle = color;
    pen.textBaseline = "middle";
    for (const { text, box: b } of texts)
      if (b.width > 0)
        pen.fillText(
          shorten(text, b.width, (t) => pen.measureText(t).width),
          b.x,
          b.y + b.height / 2,
        );
    for (const { image, box: b } of icons)
      pen.drawImage(await image, b.x, b.y, b.width, b.height);
  }
  return new Promise((done, fail) => {
    sheet.toBlob((blob) => {
      if (blob) done(blob);
      else fail(new Error("Kein Bild möglich"));
    }, "image/png");
  });
}
