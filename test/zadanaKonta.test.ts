import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { gotoviPlan, ucitajPlan } from "../src/kontniPlan.ts";
import type { Konto } from "../src/knjige.ts";
import { postavkeZaPut } from "../src/putni.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import { ZADANA_IMOVINE, ZADANA_IZLAZA, ZADANA_ISPLATA, ZADANA_PLACE, ZADANA_PUTNIH, ZADANA_ROBE, ZADANA_TVRTKE, ZADANA_ZAKLJUCKA, zadanaAmortizacija, zadanaKonta } from "../src/zadanaKonta.ts";

const plan = gotoviPlan("poduzetnici"), popisi = { ZADANA_TVRTKE, ZADANA_PLACE, ZADANA_ISPLATA, ZADANA_PUTNIH, ZADANA_ROBE, ZADANA_ZAKLJUCKA, ZADANA_IMOVINE, ZADANA_IZLAZA };
const konta = (o: Record<string, string>): Konto[] => Object.entries(o).map(([broj, naziv]) => ({ broj, naziv }));

test("u gotovom planu svaka namjena dobiva točno svoj konto", () => {
  for (const [ime, popis] of Object.entries(popisi))
    expect([ime, zadanaKonta(plan.konta, popis as typeof ZADANA_PUTNIH)]).toEqual([ime, Object.fromEntries(Object.entries(popis).map(([id, t]) => [id, t.broj]))]);
});

test("isti broj s drugim značenjem se ne nudi, nego konto s odgovarajućim nazivom", () => {
  const k = konta({ 1200: "Potraživanja od kupaca dobara", 1201: "Vrijednosno usklađenje kupaca", 1400: "Pretporez", 2200: "Primljeni predujmovi", 2205: "Dobavljači u zemlji", 9500: "Prenesena sredstva" });
  expect(zadanaKonta(k, ZADANA_TVRTKE)).toEqual({ kupci: "1200", dobavljaci: "2205", predujmovi: "2200", pretporez25: "1400", pretporez13: "1400", pretporez5: "1400" });
  expect(zadanaKonta(k, ZADANA_ZAKLJUCKA)).toEqual({});
  expect(zadanaKonta([], ZADANA_PLACE)).toEqual({});
});

test("ispravak i amortizacija prate konto imovine, a zemljište se ne amortizira", () => {
  expect(zadanaAmortizacija(plan.konta, "0310")).toEqual({ kontoIspravka: "0391", kontoAmortizacije: "4312" });
  expect(zadanaAmortizacija(plan.konta, "0320")).toEqual({ kontoIspravka: "0392", kontoAmortizacije: "4313" });
  expect(zadanaAmortizacija(plan.konta, "0124")).toEqual({ kontoIspravka: "0192", kontoAmortizacije: "4302" });
  expect([zadanaAmortizacija(plan.konta, "0200"), zadanaAmortizacija(plan.konta, "")]).toEqual([{}, {}]);
});

test("putni nalozi rade bez postavljanja, a spremljen izbor ima prednost", async () => {
  const mapa = mkdtempSync(join(tmpdir(), "aldo-")), ured = new SqliteUred(mapa);
  try {
    const osoba = await ured.dodajKorisnika("Računovođa", "osoba"), tvrtka = await ured.dodajTvrtku({ naziv: "Primjer d.o.o." });
    await ured.dajPristup(osoba, tvrtka);
    const k = await ured.knjige(osoba, tvrtka);
    expect(await postavkeZaPut(k)).toBeNull();
    await ucitajPlan(k, plan, false);
    const zadane = (await postavkeZaPut(k))!;
    expect(zadane).toMatchObject({ konta: { dnevnice: "4600", obveza: "2321", predujam: "1300" }, dnevnica: 3000, kilometar: 50 });
    await k.spremiPostavkePutnih({ ...zadane, konta: { ...zadane.konta, dnevnice: "4601" } });
    expect((await postavkeZaPut(k))!.konta.dnevnice).toBe("4601");
  } finally {
    await ured.zatvori();
    rmSync(mapa, { recursive: true });
  }
});
