import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { dopisi, procitajDatum, uPrikaz, uredi, type VrstaDatuma } from "../web/src/datumi.ts";
import { datum, kada } from "../web/src/oblik.ts";

const tipkaj = (t: string, vrsta: VrstaDatuma = "date") => [...t].reduce((a, z) => dopisi(a + z, a, true, vrsta), "");

test("datum se uvijek piše kao dd.mm.gggg", () => {
  expect([datum("2026-01-05"), kada("2026-01-05T08:03:00"), uPrikaz("2026-01", "month"), uPrikaz("2026-01-05T08:30", "datetime-local"), uPrikaz("", "date")]).toEqual(["05.01.2026", "05.01.2026 08:03", "01.2026", "05.01.2026 08:30", ""]);
});

test("točke se dodaju same, a jednoznamenkasti dan dobije nulu", () => {
  expect(["05012026", "5.1.2026", "5/1/2026", "05.01.2026", "5. 1. 2026."].map((t) => tipkaj(t))).toEqual(Array(5).fill("05.01.2026"));
  expect([tipkaj("012026", "month"), tipkaj("050120260830", "datetime-local"), tipkaj("5.1.2026 8:30", "datetime-local")]).toEqual(["01.2026", "05.01.2026 08:30", "05.01.2026 08:30"]);
  expect([uredi("2026-01-05", "date"), tipkaj("05"), tipkaj("abc")]).toEqual(["05.01.2026", "05.", ""]);
});

test("brisanje i ispravljanje u sredini ne mijenja ostatak", () => {
  expect([dopisi("05", "05.", true, "date"), dopisi("15.01.2026", "5.01.2026", false, "date"), dopisi("05.1", "05", true, "date")]).toEqual(["05", "15.01.2026", "05.1"]);
});

test("čita samo cijele i postojeće datume", () => {
  expect(["05.01.2026", "5.1.2026", "29.02.2028"].map((t) => procitajDatum(t, "date"))).toEqual(["2026-01-05", "2026-01-05", "2028-02-29"]);
  expect(["", "05.01.", "05.01.202", "31.02.2026", "29.02.2027", "05.13.2026", "05.01.0026"].map((t) => procitajDatum(t, "date"))).toEqual(Array(7).fill(null));
  expect([procitajDatum("01.2026", "month"), procitajDatum("13.2026", "month"), procitajDatum("05.01.2026 08:30", "datetime-local"), procitajDatum("05.01.2026 24:00", "datetime-local"), procitajDatum("05.01.2026", "datetime-local")]).toEqual(["2026-01", null, "2026-01-05T08:30", null, null]);
});

test("nijedan ekran ne ispisuje datum po jeziku preglednika", () => {
  const krivi = readdirSync("web/src").filter((f) => /\.tsx?$/.test(f)).filter((f) => { const k = readFileSync(`web/src/${f}`, "utf8"); return /dateStyle|<input[^>]*type="(date|month|datetime-local)"/.test(k); });
  expect(krivi).toEqual([]);
});
