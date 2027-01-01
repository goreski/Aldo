import { readFileSync } from "node:fs";
import { expect, test, vi } from "vitest";
import { nadjiMjesta, nadjiUlice, razdvoji } from "../src/server/adrese/index.ts";
import { jeOpcina } from "../src/stopeDohotka.ts";

const redci = readFileSync(new URL("../src/server/adrese/rpj.txt", import.meta.url), "utf8").trimEnd().split("\n").slice(1).map((r) => r.split("\t"));

test("popis ima cijelu Hrvatsku, a šifre općina iste su kao na obrascima", () => {
  const naselja = redci.filter((r) => r[0]);
  expect(naselja.length).toBeGreaterThan(6500);
  expect(redci.length - naselja.length).toBeGreaterThan(50_000);
  expect(naselja.filter((n) => n.length !== 4 || !/^\d{5}$/.test(n[1]!) || !jeOpcina(n[3]!))).toEqual([]);
  expect(new Set(naselja.map((n) => n[3])).size).toBe(556);
  expect(redci.filter((r) => !r[0] && (!r[1] || (r[2] !== undefined && !/^\d{5}$/.test(r[2]))))).toEqual([]);
});

test("ulica se nalazi po dijelu naziva bez kvačica, a kućni broj ostaje", async () => {
  expect((await nadjiUlice("ilica 5"))[0]).toEqual({ ulica: "Ilica", kucniBroj: "5", mjesto: "Zagreb", postanskiBroj: "10000", opcina: "01333", nazivOpcine: "Zagreb" });
  expect(await nadjiUlice("vukovarska", "Osijek")).toEqual([expect.objectContaining({ ulica: "Vukovarska cesta", postanskiBroj: "31000" })]);
  expect((await nadjiUlice("korzo 1a, rijeka"))[0]).toMatchObject({ ulica: "Korzo", kucniBroj: "1a", mjesto: "Rijeka" });
  expect((await nadjiUlice("korzo", "51000"))[0]).toMatchObject({ mjesto: "Rijeka" });
  expect((await nadjiUlice("ulica 30"))[0]!.ulica).toMatch(/^Ulica 30\. svibnja/);
  expect(await nadjiUlice("ilica", "Nepostojeće")).toEqual([]);
});

test("dvojezična ulica nalazi se po oba naziva, a upisuje se hrvatski", async () => {
  for (const t of ["via degli argonauti", "argonautska"]) expect((await nadjiUlice(t, "Pula"))[0]).toMatchObject({ ulica: "Argonautska ulica" });
});

test("mjesto se nalazi po nazivu i po poštanskom broju, veće prvo", async () => {
  expect((await nadjiMjesta("zagreb"))[0]).toMatchObject({ mjesto: "Zagreb", postanskiBroj: "10000" });
  expect((await nadjiMjesta("21000"))[0]).toMatchObject({ mjesto: "Split" });
  expect((await nadjiMjesta("sv nedelja"))[0]).toMatchObject({ mjesto: "Sveta Nedelja", postanskiBroj: "10431" });
  expect((await nadjiMjesta("otok")).slice(0, 2).map((m) => m.opcina)).toEqual(["05355", "03140"]);
  expect((await nadjiUlice("riva"))[0]).toMatchObject({ ulica: "Riva", mjesto: "Rijeka" });
});

test("kućni broj odvaja se od ulice", () => {
  expect([razdvoji("Ilica 5a"), razdvoji("Ulica 30. svibnja 1990."), razdvoji("Obala 12/3"), razdvoji("Ilica")]).toEqual([
    { ulica: "Ilica", kucniBroj: "5a" }, { ulica: "Ulica 30. svibnja 1990." }, { ulica: "Obala", kucniBroj: "12/3" }, { ulica: "Ilica" }]);
});

test("traženje adrese ne izlazi na internet", async () => {
  const mreza = vi.spyOn(globalThis, "fetch");
  await nadjiUlice("Ilica 5"); await nadjiMjesta("Split");
  expect(mreza).not.toHaveBeenCalled();
  mreza.mockRestore();
});
