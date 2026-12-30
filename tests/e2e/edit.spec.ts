import { expect, test, type Page } from "@playwright/test";
import { öffneDetails } from "./leisten";

const gerät = (page: Page, id: string) =>
  page.locator(`.react-flow__node[data-id="${id}"]`);
const kanten = (page: Page) => page.locator(".react-flow__edge");

test.describe("edit", { tag: "@edit" }, () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("./");
    await page.getByRole("button", { name: /^Arztpraxis Dr/ }).click();
    await page.getByRole("button", { name: "Erweitert" }).click();
    await expect(gerät(page, "sw1")).toBeVisible();
    await expect(kanten(page).first()).toBeVisible();
  });

  test("Gerät ziehen: Position bleibt", async ({ page }) => {
    const knoten = gerät(page, "sw1");
    const vorher = await knoten.boundingBox();
    if (!vorher) throw new Error("Switch nicht sichtbar");
    const x = vorher.x + vorher.width * 0.25;
    const y = vorher.y + vorher.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 80, y + 50, { steps: 10 });
    await page.mouse.up();
    const nachher = await knoten.boundingBox();
    expect(nachher?.x).toBeGreaterThan(vorher.x + 50);
  });

  test("Gerät löschen samt Kanten", async ({ page }) => {
    const alle = await page.locator(".react-flow__node").count();
    const verbunden = await kanten(page).count();
    await gerät(page, "sw1").click();
    await page.keyboard.press("Delete");
    await expect(gerät(page, "sw1")).toHaveCount(0);
    await expect(page.locator(".react-flow__node")).toHaveCount(alle - 1);
    expect(await kanten(page).count()).toBeLessThan(verbunden);
  });

  test("Sortieren sitzt in der Zoomleiste und behält alle Geräte", async ({
    page,
  }) => {
    // Nur Einfach kennt „Sortieren“ (B-6)
    await page.getByRole("button", { name: "Einfach", exact: true }).click();
    const alle = await page.locator(".react-flow__node").count();
    await page.getByRole("button", { name: "Sortieren" }).click();
    await expect(page.locator(".react-flow__node")).toHaveCount(alle);
  });
});

test.describe("edit Sortieren", { tag: "@edit" }, () => {
  for (const [preset, name] of [
    ["Arztpraxis", /^Arztpraxis Dr/],
    ["Apotheke", /^Apotheke am/],
    ["Reha-Klinik", /^Reha/],
    // Krankenhäuser und MVZ haben Räume, dort ist „Sortieren“ gesperrt (B-6)
    ["Hebamme und Krankenhaus", /^KIM: Hebamme/],
  ] as const) {
    test(`T-720a Sortieren ohne Überlappung, mindestens 16 px Abstand: ${preset}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1600, height: 900 });
      await page.goto("./#/presets");
      await page.getByRole("button", { name }).click();
      await page.getByRole("button", { name: "Einfach", exact: true }).click();
      await expect(
        page.locator(".react-flow__node-device").first(),
      ).toBeVisible();
      await page.getByRole("button", { name: "Sortieren" }).click();
      // nach „Sortieren“ passt die Ansicht an (30 ms); gemessen wird in Flusskoordinaten
      await page.waitForTimeout(400);
      const r = await page.evaluate(() =>
        [
          ...document.querySelectorAll<HTMLElement>(".react-flow__node-device"),
        ].map((e) => {
          const b = e.getBoundingClientRect();
          const z = b.width / e.offsetWidth;
          return {
            id: e.dataset["id"] ?? "",
            x: b.x / z,
            y: b.y / z,
            w: e.offsetWidth,
            h: e.offsetHeight,
          };
        }),
      );
      expect(r.length).toBeGreaterThan(5);
      for (const a of r)
        for (const b of r) {
          if (a.id >= b.id) continue;
          const gx = Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w));
          const gy = Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h));
          expect(Math.max(gx, gy), `${a.id}/${b.id}`).toBeGreaterThanOrEqual(
            16,
          );
        }
    });
  }
});

test("Issue #554, #437: Zone nach dem Aufziehen und per Klick im Plan benennen", async ({
  page,
}) => {
  await page.goto("#/start");
  await page.getByRole("button", { name: /^Leer starten/ }).click();
  await page.getByRole("button", { name: "Zone zeichnen" }).hover();
  await page.getByRole("button", { name: "Rechteck als Zone" }).click();
  await page.mouse.move(250, 250);
  await page.mouse.down();
  await page.mouse.move(550, 450, { steps: 4 });
  await page.mouse.up();
  const feld = page.getByLabel("Name der Zone");
  await expect(feld).toBeFocused();
  await page.keyboard.type("Praxis");
  await page.keyboard.press("Enter");
  const name = page.locator(".tiv-zone__name");
  await expect(name).toHaveText("Praxis");
  // Auch ohne vorherige Auswahl reicht ein Klick
  await page.mouse.click(300, 600);
  await name.click();
  await expect(feld).toBeFocused();
  await page.keyboard.type("Empfang");
  await page.keyboard.press("Tab");
  await expect(name).toHaveText("Empfang");
});

test("Issue #555: das Schloss bestimmt, ob Geräte mitziehen, und bleibt gleich groß", async ({
  page,
}) => {
  await page.goto("#/presets");
  await page.getByRole("button", { name: /^MVZ Stadtmitte/ }).click();
  const raum = page.locator(".react-flow__node-zone", {
    has: page.locator(".is-raum"),
  });
  const gerät = page.locator(".react-flow__node-device").first();
  const x = async (l: typeof raum) => (await l.first().boundingBox())?.x ?? 0;
  const schloss = page.getByRole("switch", { name: "Inhalt mitverschieben" });
  await raum.first().locator(".tiv-zone__name").click();
  await page.keyboard.press("Enter");
  await expect(schloss).toBeChecked();
  const groß = (await schloss.boundingBox())?.width;
  const ziehe = async () => {
    const b = await raum.first().boundingBox();
    if (!b) throw new Error("Raum fehlt");
    await page.mouse.move(b.x + 7, b.y + b.height * 0.6);
    await page.mouse.down();
    await page.mouse.move(b.x + 57, b.y + b.height * 0.6, { steps: 5 });
    await page.mouse.up();
  };
  const start = await x(gerät);
  await ziehe();
  await expect.poll(() => x(gerät)).toBeGreaterThan(start + 20);
  const danach = await x(gerät);
  const vorher = await x(raum);
  await schloss.click();
  await expect(schloss).not.toBeChecked();
  await ziehe();
  await expect.poll(() => x(raum)).toBeGreaterThan(vorher + 20);
  expect(await x(gerät)).toBeCloseTo(danach, 0);
  await page.getByRole("button", { name: "Vergrößern" }).click();
  await expect
    .poll(async () => (await schloss.boundingBox())?.width)
    .toBeCloseTo(groß ?? 0, 0);
});

test("Issue #419: das erste Element auf leerer Fläche bleibt, wo es aufgezogen wurde", async ({
  page,
}) => {
  await page.goto("#/start");
  await page.getByRole("button", { name: /^Leer starten/ }).click();
  await page.getByRole("button", { name: "Zone zeichnen" }).hover();
  await page.getByRole("button", { name: "Rechteck als Zone" }).click();
  await page.mouse.move(150, 250);
  await page.mouse.down();
  await page.mouse.move(350, 400, { steps: 4 });
  await page.mouse.up();
  const zone = page.locator(".react-flow__node-zone");
  await expect(zone).toBeVisible();
  await expect
    .poll(async () => Math.round((await zone.boundingBox())?.x ?? 0))
    .toBe(150);
});

test("Issue #434: „Zone zeichnen“ klappt nur auf und lässt die Gebäudeauswahl frei", async ({
  page,
}) => {
  await page.goto("#/presets");
  await page.getByRole("button", { name: /^MVZ Stadtmitte/ }).click();
  const titel = page.getByRole("button", { name: "Zone zeichnen" });
  const rechteck = page.getByRole("button", { name: "Rechteck als Zone" });
  const frei = async () => {
    const leiste = await page
      .getByRole("group", { name: "Zone zeichnen" })
      .boundingBox();
    const auswahl = await page.locator(".tiv-floorbar").boundingBox();
    if (!leiste || !auswahl) throw new Error("Leisten fehlen");
    expect(leiste.x).toBeGreaterThanOrEqual(auswahl.x + auswahl.width);
  };
  const b = await titel.boundingBox();
  if (!b) throw new Error("Zonenleiste fehlt");
  // Echter Mausweg: erst zeigen, dann an derselben Stelle klicken
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await expect(rechteck).toBeVisible();
  await page.mouse.down();
  await page.mouse.up();
  await expect(titel).toHaveAttribute("aria-expanded", "true");
  await expect(
    page
      .getByRole("group", { name: "Zone zeichnen" })
      .getByRole("button", { pressed: true }),
  ).toHaveCount(0);
  await frei();
  // Offenes Detailpanel schiebt die Leiste zur Mitte
  await öffneDetails(page);
  await expect(page.locator(".tiv-side--right")).toHaveAttribute(
    "data-open",
    "true",
  );
  await expect(rechteck).toBeVisible();
  await frei();
});
