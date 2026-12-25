import { expect, it } from "vitest";
import { shorten } from "./picture";

it("[R-13] kürzt lange Namen wie auf dem Bildschirm (#463)", () => {
  const measure = (text: string) => text.length;
  expect(shorten("Switch", 6, measure)).toBe("Switch");
  expect(shorten("Internet (Transportnetz)", 10, measure)).toBe("Internet…");
});
