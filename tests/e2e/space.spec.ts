import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { öffneDetails, öffneMenü } from "./leisten";

/** Häuser starten geschlossen, ein Klick auf die Fassade öffnet das Klinikum (R-15). */
async function öffneHaus(page: Page) {
  await page.getByRole("button", { name: /^Begleitkarte ·/ }).click();
  await page.getByRole("button", { name: "Begleitkarte schließen" }).click();
  const scene = page.getByRole("img", { name: /^3D-Ansicht/ });
  const pc = page
    .getByRole("group", { name: "Elemente der 3D-Ansicht" })
    .getByRole("button", { name: /^PC: / });
  await expect(pc).toHaveCount(0);
  const aufFassade = async () => {
    const box = await scene.boundingBox();
    return { x: (box?.width ?? 0) * 0.5, y: (box?.height ?? 0) * 0.45 };
  };
  // Der Hinweis zeigt, dass die Maus das Haus trifft. Ein zweiter Klick schlösse es wieder.
  await expect(async () => {
    await scene.hover({ position: await aufFassade() });
    await expect(page.getByText("Haus öffnen")).toBeVisible({ timeout: 1000 });
  }).toPass();
  await scene.click({ position: await aufFassade() });
  await expect(pc.first()).toBeAttached({ timeout: 15_000 });
}

async function laufeBisEnde(page: Page) {
  const player = page.getByRole("group", { name: /^Simulation/ });
  // Angehalten sind die Knöpfe stabil, sonst wartet der Klick auf den laufenden Takt
  await page.getByRole("button", { name: "Pause" }).click();
  for (let i = 0; i < 40; i++) {
    if ((await player.innerText()).includes("Ablauf beendet.")) break;
    await page.getByRole("button", { name: "Schritt", exact: true }).click();
  }
  await expect(player).toContainText("Ablauf beendet.");
}

test.describe("space", { tag: "@space" }, () => {
  test("[R-1, R-5] öffnet, dreht, zeigt ein Stockwerk und führt zurück", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("#/presets");
    await page.getByRole("button", { name: /^Klinikum St. Anna/ }).click();
    await page.getByRole("button", { name: "3D-Ansicht" }).click();
    const scene = page.getByRole("img", { name: /^3D-Ansicht/ });
    await expect(scene).toBeVisible();
    const bar = page.getByRole("group", { name: "3D-Ansicht" });
    await bar.getByRole("button", { name: "Drehen" }).click();
    await bar.getByRole("button", { name: "Nach rechts drehen" }).click();
    await page
      .getByRole("group", { name: "Stockwerke" })
      .getByRole("button", { name: "UG" })
      .click();
    await bar.getByRole("button", { name: "Von oben" }).click();
    await bar.getByRole("button", { name: "Zum Plan" }).click();
    await expect(scene).toHaveCount(0);
    await expect(page.locator(".react-flow__node").first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("[R-13] speichert die Ansicht als PNG in doppelter Auflösung (#463)", async ({
    page,
  }) => {
    await page.goto("#/presets");
    await page.getByRole("button", { name: /^MVZ Stadtmitte/ }).click();
    await page.getByRole("button", { name: "3D-Ansicht" }).click();
    const scene = page.getByRole("img", { name: /^3D-Ansicht/ });
    await expect(scene).toBeVisible();
    const saved = page.waitForEvent("download");
    await page.getByRole("button", { name: "Bild", exact: true }).click();
    const file = await saved;
    expect(file.suggestedFilename()).toMatch(/-3d\.png$/);
    const png = await readFile(await file.path());
    const box = await scene.boundingBox();
    // Breite im Kopf der Datei
    expect(png.readUInt32BE(16)).toBe(Math.round((box?.width ?? 0) * 2));
  });

  test("[R-7, R-8] Name wählt ein Gerät und öffnet Details und Menü", async ({
    page,
  }) => {
    await page.goto("#/presets");
    await page.getByRole("button", { name: /^Klinikum St. Anna/ }).click();
    await page.getByRole("button", { name: "3D-Ansicht" }).click();
    const names = page.getByRole("group", { name: "Elemente der 3D-Ansicht" });
    const device = names.getByRole("button", { name: /^PC: / }).first();
    await öffneHaus(page);
    await device.press("Shift+F10");
    await page.getByRole("menuitem", { name: "Ausfall simulieren" }).click();
    await expect(
      names.getByRole("button", { name: /^PC: .*, gestört$/ }),
    ).toBeVisible();
    await device.press("Enter");
    await expect(device).toHaveAttribute("aria-pressed", "true");
    // Mit Aktionen öffnet links die Leiste, die Details stehen rechts unter „Auswahl“ bereit
    await expect(
      page.getByRole("button", { name: "Alle Aktionen zeigen" }),
    ).toBeVisible();
    await öffneDetails(page);
    await expect(
      page.getByRole("button", { name: "Wieder in Betrieb nehmen" }),
    ).toBeVisible();
  });

  test("[R-20] Aktion links wählen, passendes Gerät anklicken, abspielen (#493)", async ({
    page,
  }) => {
    await page.goto("#/presets");
    await page.getByRole("button", { name: /^Klinikum St. Anna/ }).click();
    await page.getByRole("button", { name: /^Begleitkarte ·/ }).click();
    await page.getByRole("button", { name: "Begleitkarte schließen" }).click();
    await page.getByRole("button", { name: "3D-Ansicht" }).click();
    await öffneMenü(page, "left", "Alle");
    const panel = page.getByRole("complementary", { name: "Aktionen" });
    await panel.getByRole("button", { name: "E-Rezept ausstellen" }).click();
    await expect(panel).toContainText("Klicke eines in der Szene an.");
    // Die Häuser mit passenden Geräten öffnen sich von selbst
    await page
      .getByRole("group", { name: "Elemente der 3D-Ansicht" })
      .getByRole("button", { name: /^PC: .*AP-4/ })
      .click();
    await expect(
      page.getByRole("group", { name: /^Simulation/ }),
    ).toContainText("E-Rezept ausstellen");
    await expect(panel).toBeHidden();
  });

  test("[R-9] Simulation läuft in 3D bis zum Ende", async ({ page }) => {
    // Ohne Grafikkarte braucht der ganze Ablauf in der CI fast die üblichen 30 s
    test.slow();
    await page.goto("#/presets");
    await page.getByRole("button", { name: /^Klinikum St. Anna/ }).click();
    await page.getByRole("button", { name: "3D-Ansicht" }).click();
    const names = page.getByRole("group", { name: "Elemente der 3D-Ansicht" });
    const pc = names.getByRole("button", { name: /^PC: / }).first();
    await öffneHaus(page);
    await pc.press("Enter");
    await page
      .getByRole("complementary", { name: "Aktionen" })
      .getByRole("button", { name: "E-Rezept ausstellen", exact: true })
      .click();
    const packet = page.locator(".tiv-space__packet");
    await expect(packet).toBeVisible();
    const from = await packet.evaluate((el) => el.getBoundingClientRect().x);
    // Schritte ohne Weg haben kein Paket, `boundingBox` wartete dort vergeblich
    await expect
      .poll(
        () =>
          packet.evaluateAll(
            (all, x) => all.some((el) => el.getBoundingClientRect().x !== x),
            from,
          ),
        { timeout: 15_000 },
      )
      .toBe(true);
    await expect(
      names.getByRole("button", { name: /aktueller Schritt$/ }).first(),
    ).toBeVisible();
    await laufeBisEnde(page);
  });

  test("[R-15, R-18] Haus öffnen per Klick, Aktion mit Kulisse abspielen (#472, #476)", async ({
    page,
  }) => {
    // Wie bei [R-9]: der ganze Ablauf ohne Grafikkarte
    test.slow();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("#/presets");
    await page.getByRole("button", { name: /^Klinikum St. Anna/ }).click();
    await page.getByRole("button", { name: "3D-Ansicht" }).click();
    const names = page.getByRole("group", { name: "Elemente der 3D-Ansicht" });
    const pc = names.getByRole("button", { name: /^PC: / });
    await öffneHaus(page);
    await pc.first().press("Enter");
    await page
      .getByRole("complementary", { name: "Aktionen" })
      .getByRole("button", { name: "E-Rezept ausstellen", exact: true })
      .click();
    await laufeBisEnde(page);
    expect(errors).toEqual([]);
  });

  test("[R-10] Haus B im MVZ ziehen, drehen und zurücknehmen", async ({
    page,
  }) => {
    await page.goto("#/presets");
    await page.getByRole("button", { name: /^MVZ Stadtmitte/ }).click();
    await page.getByRole("button", { name: /^Begleitkarte ·/ }).click();
    await page.getByRole("button", { name: "Begleitkarte schließen" }).click();
    await page
      .getByTestId("rf__wrapper")
      .getByRole("button", { name: "3D-Ansicht" })
      .click();
    const house = page.getByRole("button", { name: "Gebäude: Haus B" });
    await house.click();
    const spot = async () => {
      const box = await house.boundingBox();
      if (!box) throw new Error("Haus B ist nicht zu sehen");
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    // Die Kamera fliegt zum gewählten Haus, erst danach stimmt die Stelle
    let last = await spot();
    await expect
      .poll(async () => {
        const now = await spot();
        const still = now.x === last.x && now.y === last.y;
        last = now;
        return still;
      })
      .toBe(true);
    const from = last;
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 80, from.y + 40, { steps: 5 });
    await page.mouse.up();
    await expect
      .poll(async () => (await spot()).x - from.x)
      .toBeGreaterThan(30);

    const turn = page.getByRole("slider", { name: /Drehen/ });
    await turn.press("ArrowRight");
    await expect(turn).not.toHaveValue("0");
    // Der Fokus liegt noch auf dem Regler (U-3)
    await page.keyboard.press("Control+z");
    await expect(turn).toHaveValue("0");
    await page.getByRole("button", { name: "Einen Schritt zurück" }).click();
    await expect
      .poll(async () => Math.abs((await spot()).x - from.x))
      .toBeLessThan(2);
  });

  test("[R-19, S-2] spielt das Szenario „Notaufnahme“ bis zur ersten Aktion (#477, #478)", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("#/presets");
    await page.getByRole("button", { name: /^Klinikum St. Anna/ }).click();
    await page.getByRole("button", { name: "3D-Ansicht" }).click();
    await page.getByRole("button", { name: "Szenario", exact: true }).click();
    const card = page.getByRole("region", { name: "Szenario" });
    await card.getByRole("button", { name: "Abspielen" }).click();
    await expect(card).toContainText("Kapitel 1 von 8");
    await card.getByRole("button", { name: "Nächstes" }).click();
    const player = page.getByRole("group", { name: /^Simulation/ });
    await expect(player).toContainText("Notfalldaten lesen", {
      timeout: 15_000,
    });
    await card.getByRole("button", { name: "Beenden" }).click();
    await expect(player).toBeHidden();
    expect(errors).toEqual([]);
  });
});
