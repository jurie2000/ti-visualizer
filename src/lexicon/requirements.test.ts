import { describe, expect, it } from "vitest";
import { loadCatalog } from "../schema";
import { requirementsOf } from "./requirements";

const catalog = loadCatalog();

describe("requirementsOf (#507)", () => {
  it.each(catalog.actions.map((a) => [a.id, a] as const))(
    "%s: nennt mindestens eine Voraussetzung und nur bekannte Typen",
    (_, action) => {
      const options = requirementsOf(action).flatMap((r) => r.options);
      expect(options.length).toBeGreaterThan(0);
      const known = new Set(catalog.deviceTypes.map((d) => d.id));
      for (const type of options.flatMap((o) => o.types ?? []))
        expect(known).toContain(type);
    },
  );
});
