import { existsSync } from "node:fs";
import { expect, test } from "vitest";
import { SVI_MODULI } from "../src/moduli.ts";
import { izracunaj, uCente } from "../web/src/kalkulator.ts";
import { poglavljeEkrana } from "../web/src/upute.ts";

test("kalkulator čita iznose kako se pišu u Hrvatskoj i poštuje redoslijed računanja", () => {
  for (const [izraz, v] of [["(1.200 + 35,50) * 3", 3706.5], ["1.234.567,89", 1234567.89], ["12.5", 12.5], ["2 + 3 × 4", 14], ["100 + 25 %", 125], ["100 − 10%", 90], ["200 * 25 %", 50], ["50 : 25 %", 200], ["-5 + 2", -3], ["2 * -3", -6], ["10 / 4", 2.5], ["1.000 €", 1000]] as const) expect(izracunaj(izraz), izraz).toBeCloseTo(v, 9);
  for (const krivo of ["", "1 +", "(1 + 2", "1 2,3,4", "1/0", "abc", "1.23.4", "2)", "alert(1)"]) expect(izracunaj(krivo), krivo).toBeNull();
});

test("zaokruživanje na cente ide od nule", () => {
  expect([1.005, -1.005, 2.675, 0.1 + 0.2, 1234567.885].map(uCente)).toEqual([101, -101, 268, 30, 123456789]);
});

test("svaki modul i ekran otvara postojeće poglavlje uputa", () => {
  const poglavlja = [...SVI_MODULI.map((m) => poglavljeEkrana("x", [m])), ...["dokumenti", "provjera", "povijest", "razgovor", "korisnici", "povezivanje", "klijenti"].map((e) => poglavljeEkrana(e, []))];
  expect(poglavlja.filter((p) => !p || !existsSync(`web/upute/${p}.md`))).toEqual([]);
  expect(poglavljeEkrana("o-aplikaciji", [])).toBeUndefined();
});
