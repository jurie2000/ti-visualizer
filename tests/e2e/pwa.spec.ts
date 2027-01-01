import { expect, test as base, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join } from "node:path";

const BASE = process.env["BASE_PATH"] ?? "/ti-visualizer/";
const TYPES: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".webmanifest": "application/manifest+json",
};

/** Der Preview-Server lässt sich nicht abschalten und kennt keine zweite Version. */
const test = base.extend<{
  site: { url: string; version: number; stop: () => void };
}>({
  // eslint-disable-next-line no-empty-pattern -- Playwright verlangt das Muster
  site: async ({}, provide) => {
    const server = createServer((req, res) => {
      const path = (req.url ?? "").slice(BASE.length) || "index.html";
      readFile(join("dist", path)).then(
        (file) => {
          res.setHeader("Content-Type", TYPES[extname(path)] ?? "image/png");
          res.end(
            path === "sw.js"
              ? `${String(file)}\n//${String(site.version)}`
              : file,
          );
        },
        () => {
          res.writeHead(404).end();
        },
      );
    });
    await new Promise<void>((done) => {
      server.listen(0, done);
    });
    const { port } = server.address() as AddressInfo;
    const site = {
      url: `http://localhost:${String(port)}${BASE}`,
      version: 1,
      stop: () => {
        server.closeAllConnections();
        server.close();
      },
    };
    await provide(site);
    site.stop();
  },
});
test.use({ serviceWorkers: "allow" });

const install = async (page: Page, url: string) => {
  // Eigener Port, der Merker aus der Konfiguration gilt hier nicht (M-24)
  await page.addInitScript(() => {
    localStorage.setItem("tiv.intro", "1");
  });
  await page.goto(url);
  await expect(page.getByText(/^Offline bereit/)).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => null));
};
const praxis = async (page: Page) => {
  await page.getByRole("button", { name: /^Arztpraxis Dr/ }).click();
  await expect(page.locator('.react-flow__node[data-id="pc1"]')).toBeVisible();
};

test("startet nach dem ersten Laden ohne Internet, auch in 3D (#529)", async ({
  page,
  site,
}) => {
  await install(page, site.url);
  site.stop();
  await page.reload();
  await praxis(page);
  await page.getByRole("button", { name: "Erweitert" }).click();
  await page.getByRole("button", { name: "3D-Ansicht" }).click();
  await expect(page.getByRole("img", { name: /^3D-Ansicht/ })).toBeVisible();
});

test("lädt eine neue Version erst nach Zustimmung, der Aufbau bleibt (#529)", async ({
  page,
  site,
}) => {
  await install(page, site.url);
  await page.reload();
  await praxis(page);
  await page.locator('.react-flow__node[data-id="kk1"]').click();
  await page.keyboard.press("Delete");
  const nodes = page.locator(".react-flow__node");
  await expect(page.locator('[data-id="kk1"]')).toHaveCount(0);
  const count = await nodes.count();

  site.version = 2;
  await page.evaluate(async () => {
    await (await navigator.serviceWorker.ready).update();
  });
  await expect(page.getByText("Neue Version verfügbar.")).toBeVisible();
  await expect(nodes).toHaveCount(count);

  // Eine Warnung vor ungespeicherter Arbeit hielte das Neuladen an
  const dialogs: string[] = [];
  page.on("dialog", (d) => {
    dialogs.push(d.type());
    void d.accept();
  });
  const loaded = page.waitForEvent("load");
  await page.getByRole("button", { name: "Neu laden" }).click();
  await loaded;
  await expect(nodes).toHaveCount(count);
  await expect(page.locator('[data-id="pc1"]')).toBeVisible();
  await expect(page.getByRole("dialog")).toBeHidden();
  expect(dialogs).toEqual([]);
});

for (const other of [false, true])
  test(`[H-6] ein nicht lesbarer Link holt die neue Version von selbst${other ? ", auch neben einem offenen Tab" : ""} (#592)`, async ({
    page,
    context,
    site,
  }) => {
    const link = `${site.url}#/ansehen/9.neu`;
    await install(page, site.url);
    if (other) await (await context.newPage()).goto(link);
    const scan = await context.newPage();
    if (!other) await page.close();
    site.version = 2;
    let loads = 0;
    scan.on("load", () => loads++);
    await scan.goto(link);
    await expect.poll(() => loads).toBeGreaterThan(1);
    await expect(scan.getByRole("alert")).toBeVisible();
    const waiting = await scan.evaluate(async () => {
      const r = await navigator.serviceWorker.getRegistration();
      return !!r?.waiting;
    });
    expect(waiting).toBe(false);
  });
