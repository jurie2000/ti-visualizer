import { expect, test, type Page } from "@playwright/test";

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

  test("[R-7, R-8] Name wählt ein Gerät und öffnet Details und Menü", async ({
    page,
  }) => {
    await page.goto("#/presets");
    await page.getByRole("button", { name: /^Klinikum St. Anna/ }).click();
    await page.getByRole("button", { name: "3D-Ansicht" }).click();
    const names = page.getByRole("group", { name: "Elemente der 3D-Ansicht" });
    const device = names.getByRole("button", { name: /^PC: / }).first();
    await device.press("Shift+F10");
    await page.getByRole("menuitem", { name: "Ausfall simulieren" }).click();
    await expect(
      names.getByRole("button", { name: /^PC: .*, gestört$/ }),
    ).toBeVisible();
    await device.press("Enter");
    await expect(device).toHaveAttribute("aria-pressed", "true");
    await expect(
      page.getByRole("button", { name: "Wieder in Betrieb nehmen" }),
    ).toBeVisible();
  });

  test("[R-9] Simulation läuft in 3D bis zum Ende", async ({ page }) => {
    await page.goto("#/presets");
    await page.getByRole("button", { name: /^Klinikum St. Anna/ }).click();
    await page.getByRole("button", { name: "3D-Ansicht" }).click();
    const names = page.getByRole("group", { name: "Elemente der 3D-Ansicht" });
    const pc = names.getByRole("button", { name: /^PC: / }).first();
    await pc.focus();
    await pc.press("Shift+F10");
    await page.getByRole("menuitem", { name: /^E-Rezept ausstellen/ }).click();
    const packet = page.locator(".tiv-space__packet");
    await expect(packet).toBeVisible();
    const from = await packet.boundingBox();
    await expect
      .poll(async () => (await packet.boundingBox())?.x)
      .not.toBe(from?.x);
    await expect(
      names.getByRole("button", { name: /aktueller Schritt$/ }).first(),
    ).toBeVisible();
    await laufeBisEnde(page);
  });
});
