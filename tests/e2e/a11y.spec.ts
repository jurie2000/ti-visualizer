import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

test.describe("a11y", { tag: "@a11y" }, () => {
  for (const theme of ["light", "dark"] as const) {
    test.describe(`Farbschema ${theme}`, () => {
      test.use({ colorScheme: theme });

      // Die App startet in Hell, Dunkel wählt man über den Umschalter
      const start = async (page: Page) => {
        await page.goto("./");
        if (theme === "dark")
          await page.getByRole("button", { name: "Dunkel" }).click();
      };

      test("Startansicht ohne Axe-Verstöße", async ({ page }) => {
        await start(page);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        const result = await new AxeBuilder({ page }).withTags(tags).analyze();
        expect(result.violations).toEqual([]);
      });

      test("Preset-Bibliothek ohne Axe-Verstöße", async ({ page }) => {
        await page.goto("./#/presets");
        if (theme === "dark")
          await page.getByRole("button", { name: "Dunkel" }).click();
        await expect(
          page.getByRole("heading", { name: "Preset-Bibliothek" }),
        ).toBeVisible();
        const result = await new AxeBuilder({ page }).withTags(tags).analyze();
        expect(result.violations).toEqual([]);
      });

      test("Canvas mit Preset ohne Axe-Verstöße", async ({ page }) => {
        await start(page);
        await page.getByRole("button", { name: /^Arztpraxis Dr/ }).click();
        await expect(page.getByRole("group").first()).toBeVisible();
        const result = await new AxeBuilder({ page }).withTags(tags).analyze();
        expect(result.violations).toEqual([]);
      });

      test("[M-18] Sicherheitsprüfung mit aufgeklapptem Befund ohne Axe-Verstöße, der Plan bleibt bedienbar (#563)", async ({
        page,
      }) => {
        await start(page);
        await page.goto("./#/presets");
        await page.getByRole("button", { name: /^Klinikum/ }).click();
        await page
          .getByRole("button", { name: /^Sicherheitsprüfung:/ })
          .click();
        const panel = page.getByRole("complementary", { name: "Detailpanel" });
        await panel
          .getByRole("list", { name: "Befunde", exact: true })
          .getByRole("button")
          .first()
          .click();
        const marked = page.locator(".react-flow__node.is-marked");
        await expect(marked.first()).toBeVisible();
        await panel.getByRole("button", { name: "Im Plan zeigen" }).click();
        await expect(marked.first()).toBeInViewport();
        const result = await new AxeBuilder({ page })
          .include(".tiv-detail")
          .withTags(tags)
          .analyze();
        expect(result.violations).toEqual([]);
        await page.getByRole("button", { name: "Übersicht" }).click();
        await expect(panel.getByText("Sicherheit prüfen")).toBeVisible();
      });

      test("[A-3] „Anschlüsse wählen“ ohne Axe-Verstöße (#562)", async ({
        page,
      }) => {
        await start(page);
        await page.goto("./#/presets");
        await page.getByRole("button", { name: /^Klinikum/ }).click();
        await page.locator('[data-id="rad_sw"]').focus();
        await page.keyboard.press("v");
        await page.locator('[data-id="lab_sw"]').focus();
        await page.keyboard.press("v");
        const dialog = page.getByRole("dialog", { name: "Anschlüsse wählen" });
        await expect(dialog).toBeVisible();
        const result = await new AxeBuilder({ page })
          .include(".tiv-pick")
          .withTags(tags)
          .analyze();
        expect(result.violations).toEqual([]);
        // Belegte Buchsen überspringt die Tastatur
        await dialog
          .getByRole("radio", { name: /^Port 7/ })
          .first()
          .focus();
        await page.keyboard.press("ArrowRight");
        await expect(
          dialog.getByRole("radio", { name: /^Port 4/ }).first(),
        ).toBeChecked();
        await page.keyboard.press("Enter");
        await expect(dialog).toBeHidden();
      });

      test("Legende ohne Axe-Verstöße", async ({ page }) => {
        await start(page);
        await page.getByRole("button", { name: "Hilfe" }).click();
        await page.getByRole("button", { name: "Legende" }).click();
        await expect(page.getByRole("dialog")).toBeVisible();
        const result = await new AxeBuilder({ page }).withTags(tags).analyze();
        expect(result.violations).toEqual([]);
      });

      test("Impressum-Dialog ohne Axe-Verstöße", async ({ page }) => {
        await start(page);
        await page.getByRole("button", { name: "Hilfe" }).click();
        await page.getByRole("button", { name: "Impressum" }).click();
        await expect(page.getByRole("dialog")).toBeVisible();
        const result = await new AxeBuilder({ page }).withTags(tags).analyze();
        expect(result.violations).toEqual([]);
      });

      test("Tastaturkürzel-Dialog ohne Axe-Verstöße", async ({ page }) => {
        await start(page);
        await page.getByRole("button", { name: "Hilfe" }).click();
        await page.getByRole("button", { name: "Tastaturkürzel" }).click();
        await expect(page.getByRole("dialog")).toBeVisible();
        const result = await new AxeBuilder({ page }).withTags(tags).analyze();
        expect(result.violations).toEqual([]);
      });
    });
  }
});
