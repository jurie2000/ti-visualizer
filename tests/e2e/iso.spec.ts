import { expect, test, type Page } from "@playwright/test";
import { öffneDetails, räumePanelsAuf, schliesseBegleitkarte } from "./leisten";

const gerät = (page: Page, id: string) =>
  page.locator(`.react-flow__node[data-id="${id}"]`);
const fläche = (page: Page) => page.locator(".react-flow");

async function schalteIso(page: Page) {
  await öffneDetails(page);
  await page.getByRole("button", { name: "Isometrische Ansicht" }).click();
  await räumePanelsAuf(page);
  // Das zuklappende Panel liegt sonst noch über Etiketten am rechten Rand (#290)
  await expect(page.locator(".tiv-detail")).toBeHidden({ timeout: 10_000 });
}

/** Wartet, bis die Kippung (I-6) beendet ist; flach heißt, die Projektion ist ausgehängt. */
const warteAufKippung = (page: Page, winkel: "45" | "flach") =>
  expect
    .poll(() =>
      fläche(page).evaluate((el) => el.style.getPropertyValue("--tiv-iso")),
    )
    .toBe(winkel === "flach" ? "" : "scaleY(0.5) rotate(45deg)");

/** Abstand PC zu Switch: bleibt gleich, wenn nur die Ansicht wandert und kein Gerät. */
async function abstand(page: Page) {
  const [a, b] = await Promise.all([
    gerät(page, "pc1").boundingBox(),
    gerät(page, "sw1").boundingBox(),
  ]);
  if (!a || !b) throw new Error("Geräte nicht sichtbar");
  return { x: b.x - a.x, y: b.y - a.y };
}

/** Zieht ein Rechteck als Zone auf (das Preset hat keine). */
async function zeichneZone(page: Page) {
  await page.getByRole("button", { name: "Zone zeichnen" }).click();
  await page
    .getByRole("button", { name: "Rechteck als Zone aufziehen" })
    .click();
  const f = await fläche(page).boundingBox();
  if (!f) throw new Error("Fläche fehlt");
  await page.mouse.move(f.x + f.width * 0.3, f.y + f.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(f.x + f.width * 0.6, f.y + f.height * 0.6, {
    steps: 6,
  });
  await page.mouse.up();
  await expect(page.locator(".react-flow__node-zone")).toHaveCount(1);
  // Die gewählte Zone würde im Detailpanel das Ansicht-Panel verdrängen
  await page.mouse.click(f.x + 10, f.y + 10);
}

/** Schaltet die laufende Simulation Schritt für Schritt bis „Ablauf beendet.“ (statt 4 s je Schritt zu warten). */
async function laufeBisEnde(page: Page) {
  const spieler = page.getByRole("group", { name: /^Simulation/ });
  const schritt = page.getByRole("button", { name: "Schritt", exact: true });
  // Angehalten sind die Knöpfe stabil, sonst wartet der Klick auf den laufenden Takt
  await page.getByRole("button", { name: "Pause" }).click();
  for (let i = 0; i < 40; i++) {
    if ((await spieler.innerText()).includes("Ablauf beendet.")) break;
    await schritt.click();
  }
  await expect(spieler).toContainText("Ablauf beendet.");
}

async function ziehe(page: Page, id: string) {
  const von = await gerät(page, id).boundingBox();
  if (!von) throw new Error("Gerät nicht sichtbar");
  await page.mouse.move(von.x + 20, von.y + von.height / 2);
  await page.mouse.down();
  await page.mouse.move(von.x + 90, von.y + 60, { steps: 8 });
  await page.mouse.up();
}

test.describe("iso", { tag: "@iso" }, () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("./");
    await page.getByRole("button", { name: /^Arztpraxis Dr/ }).click();
    await expect(page.locator(".react-flow__node").first()).toBeVisible();
    await schliesseBegleitkarte(page);
    await page.getByRole("button", { name: "Erweitert" }).click();
  });

  test("I-2, I-3: Projektion gedreht, alle Geräte im Bild, Simulationspaket sichtbar", async ({
    page,
  }) => {
    const matrix = () =>
      page
        .locator(".react-flow__viewport")
        .evaluate((el) => getComputedStyle(el).transform);
    const flach = await matrix();
    await zeichneZone(page);
    await schalteIso(page);
    await expect(fläche(page)).toHaveClass(/is-iso/);
    await warteAufKippung(page, "45");
    // Gedreht: b und c der Matrix sind nicht mehr null
    await expect.poll(matrix).not.toBe(flach);
    const m = (await matrix()).match(/-?[\d.]+(e-?\d+)?/g)?.map(Number) ?? [];
    expect(Math.abs(m[1] ?? 0)).toBeGreaterThan(0.01);
    expect(Math.abs(m[2] ?? 0)).toBeGreaterThan(0.01);

    const rahmen = await fläche(page).boundingBox();
    if (!rahmen) throw new Error("Fläche fehlt");
    for (const box of await page
      .locator(".react-flow__node-device, .react-flow__node-zone")
      .evaluateAll((els) =>
        els.map((e) => {
          const r = e.getBoundingClientRect();
          return { x: r.x, y: r.y, w: r.width, h: r.height };
        }),
      )) {
      expect(box.x).toBeGreaterThanOrEqual(rahmen.x - 1);
      expect(box.y).toBeGreaterThanOrEqual(rahmen.y - 1);
      expect(box.x + box.w).toBeLessThanOrEqual(rahmen.x + rahmen.width + 1);
      expect(box.y + box.h).toBeLessThanOrEqual(rahmen.y + rahmen.height + 1);
    }

    await gerät(page, "pc1").click({ button: "right" });
    await page
      .getByRole("menuitem", { name: /^Medikationsplan auslesen/ })
      .click();
    const paket = page.locator(".tiv-packet");
    await expect(paket).toBeVisible();
    const p = await paket.boundingBox();
    if (!p) throw new Error("Paket fehlt");
    expect(p.x).toBeGreaterThanOrEqual(rahmen.x - 1);
    expect(p.x + p.width).toBeLessThanOrEqual(rahmen.x + rahmen.width + 1);
    expect(p.y).toBeGreaterThanOrEqual(rahmen.y - 1);
    expect(p.y + p.height).toBeLessThanOrEqual(rahmen.y + rahmen.height + 1);
  });

  test("I-6: Umschalten mitten in der Simulation, Paket bleibt im Bild und die Simulation läuft zu Ende", async ({
    page,
  }) => {
    await gerät(page, "pc1").click({ button: "right" });
    await page
      .getByRole("menuitem", { name: /^Medikationsplan auslesen/ })
      .click();
    await expect(page.locator(".tiv-packet")).toBeVisible();
    await schalteIso(page);
    await expect(fläche(page)).toHaveClass(/is-iso/);
    await warteAufKippung(page, "45");
    const rahmen = await fläche(page).boundingBox();
    const p = await page.locator(".tiv-packet").boundingBox();
    if (!rahmen || !p) throw new Error("Fläche oder Paket fehlt");
    expect(p.x).toBeGreaterThanOrEqual(rahmen.x - 1);
    expect(p.x + p.width).toBeLessThanOrEqual(rahmen.x + rahmen.width + 1);
    expect(p.y).toBeGreaterThanOrEqual(rahmen.y - 1);
    expect(p.y + p.height).toBeLessThanOrEqual(rahmen.y + rahmen.height + 1);
    // Die Simulation läuft in der Ansicht Schritt für Schritt bis zum Ende
    await laufeBisEnde(page);
  });

  test("I-4: Ziehen verschiebt kein Gerät, Zurückschalten gibt es frei", async ({
    page,
  }) => {
    await schalteIso(page);
    await warteAufKippung(page, "45");
    const vorher = await abstand(page);
    await ziehe(page, "pc1");
    const nachher = await abstand(page);
    expect(nachher.x).toBeCloseTo(vorher.x, 1);
    expect(nachher.y).toBeCloseTo(vorher.y, 1);

    await schalteIso(page);
    await expect(fläche(page)).not.toHaveClass(/is-iso/);
    await warteAufKippung(page, "flach");
    const flach = await abstand(page);
    await ziehe(page, "pc1");
    const bewegt = await abstand(page);
    expect(bewegt).not.toEqual(flach);
  });

  test("I-7, I-8: Gerät als Quader, Etikett aufrecht und treffbar, Kachel flach unverändert, Simulation läuft", async ({
    page,
  }) => {
    const pc = gerät(page, "pc1");
    const kachel = pc.locator(".tiv-node");
    const maß = () =>
      kachel.evaluate((el) => ({
        w: (el as HTMLElement).offsetWidth,
        h: (el as HTMLElement).offsetHeight,
      }));
    await expect(pc.locator(".tiv-node__cube")).toBeHidden();
    const flach = await maß();

    await schalteIso(page);
    await warteAufKippung(page, "45");
    await expect(pc.locator(".tiv-node__cube")).toBeVisible();
    const etikett = page.locator(
      '.react-flow__node[data-id="pc1~label"] .tiv-node__body',
    );
    const box = await etikett.boundingBox();
    const größe = await etikett.evaluate((el) => ({
      w: (el as HTMLElement).offsetWidth,
      h: (el as HTMLElement).offsetHeight,
    }));
    if (!box) throw new Error("Etikett fehlt");
    // Aufrecht: Das Seitenverhältnis der Hülle bleibt das des Etiketts (gedreht und gestaucht wäre es breiter)
    expect(box.width / box.height).toBeCloseTo(größe.w / größe.h, 1);
    const trifft = await page.evaluate(
      ([x, y]) =>
        document
          .elementFromPoint(x ?? 0, y ?? 0)
          ?.closest(".tiv-node__body") !== null,
      [box.x + box.width / 2, box.y + box.height / 2],
    );
    expect(trifft).toBe(true);

    await gerät(page, "pc1").click({ button: "right" });
    await page
      .getByRole("menuitem", { name: /^Medikationsplan auslesen/ })
      .click();
    await laufeBisEnde(page);
    await page.getByRole("button", { name: "Schließen", exact: true }).click();

    await schalteIso(page);
    await warteAufKippung(page, "flach");
    await expect(pc.locator(".tiv-node__cube")).toBeHidden();
    await expect(page.locator(".react-flow__node-isoLabel")).toHaveCount(0);
    expect(await maß()).toEqual(flach);
  });

  test("I-7, I-8: kein Etikett wird vom Quader eines anderen Geräts verdeckt", async ({
    page,
  }) => {
    await schalteIso(page);
    await warteAufKippung(page, "45");
    const ids = await page
      .locator(".react-flow__node-device")
      .evaluateAll((els) => els.map((e) => e.getAttribute("data-id") ?? ""));
    expect(ids.length).toBeGreaterThan(10);
    const verdeckt = await page.evaluate((alle) => {
      const out: string[] = [];
      for (const id of alle) {
        const body = document.querySelector(
          `.react-flow__node[data-id="${id}~label"] .tiv-node__body`,
        );
        if (!body) {
          out.push(`${id}: Etikett fehlt`);
          continue;
        }
        const r = body.getBoundingClientRect();
        // Mitte des Namens: oben im Etikett, dort steht immer Text
        const hit = document.elementFromPoint(
          r.x + r.width / 2,
          r.y + Math.min(r.height / 2, 12),
        );
        if (hit?.closest(".tiv-node__body") !== body) out.push(id);
      }
      return out;
    }, ids);
    expect(verdeckt).toEqual([]);
  });
});
