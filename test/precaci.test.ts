import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { SLOVA } from "../web/src/slova.ts";

test("svaki ekran ima jedno slovo, bez hrvatskih znakova", () => {
  expect(new Set(Object.values(SLOVA)).size).toBe(Object.keys(SLOVA).length);
  expect(Object.keys(SLOVA).every((s) => /^[a-z]$/.test(s))).toBe(true);
});

test("izgled se za miš oslanja na data-mis, a ne na ono što računalo javlja", () => {
  const stil = readFileSync("web/src/stil.css", "utf8");
  expect(stil).not.toMatch(/@media[^{]*hover\s*:/);
  expect(stil).toContain("[data-mis]");
});
