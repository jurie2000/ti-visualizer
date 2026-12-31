import { readdir, readFile } from "node:fs/promises";
import { catalogSchema } from "../../src/schema/catalog";

/** Aktiver Katalog aus den Dateien (loadCatalog nutzt Vite-glob, das gibt es in Node nicht). */
export async function katalog() {
  const lies = async (pfad: string): Promise<unknown> =>
    JSON.parse(await readFile(pfad, "utf8"));
  const active = (await lies("catalog/active.json")) as { version: string };
  const raw: Record<string, unknown> = { active };
  const dir = `catalog/${active.version}`;
  for (const f of await readdir(dir)) {
    const name = f
      .replace(/\.json$/, "")
      .replace(/-(\w)/g, (_, c: string) => c.toUpperCase());
    raw[name] = await lies(`${dir}/${f}`);
  }
  return catalogSchema.parse(raw);
}
