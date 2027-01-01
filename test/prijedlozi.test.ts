import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { Knjige } from "../src/knjige.ts";
import { POLJA_PRIJEDLOGA, type PoljePrijedloga, prijedlozi } from "../src/prijedlozi.ts";
import { napuniProbu } from "../src/proba.ts";
import { alatiZa, izvediRadnju } from "../src/server/alati.ts";
import { radnje } from "../src/server/radnje.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import { nadji } from "../web/src/oblik.ts";

let mapa: string, ured: SqliteUred, k: Knjige, osoba: string, tvrtka: string;
const vrijednosti = async (p: PoljePrijedloga) => (await prijedlozi(k, p, [])).map((x) => x.vrijednost);

beforeEach(async () => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  osoba = await ured.dodajKorisnika("Ana", "osoba");
  tvrtka = await ured.dodajTvrtku({ naziv: "Primjer d.o.o." });
  await ured.dajPristup(osoba, tvrtka);
  k = await ured.knjige(osoba, tvrtka);
  await napuniProbu(k, osoba, "Primjer d.o.o.", "2026-12-20");
});
afterEach(async () => {
  await ured.zatvori();
  rmSync(mapa, { recursive: true });
});

test("svako polje čita ranije unose, bez ponavljanja i bez praznih", async () => {
  for (const p of Object.keys(POLJA_PRIJEDLOGA) as PoljePrijedloga[]) {
    const v = await vrijednosti(p);
    expect(new Set(v).size, p).toBe(v.length);
    expect(v.every((x) => typeof x === "string" && x.trim()), p).toBe(true);
  }
  const ulazni = await prijedlozi(k, "opis-ulaznog", []);
  expect(ulazni.length).toBeGreaterThan(0);
  expect(ulazni[0]!.opis).toMatch(/^\d{3,8}$/);
});

test("zadnji opis je prvi, a opisi koje je sastavio Aldo i storna se ne nude", async () => {
  const stavke = [{ konto: "1000", duguje: 100 }, { konto: "4010", potrazuje: 100 }];
  const knjizi = (opis: string, datum: string, x = {}) => k.proknjizi({ opis, datum, isprava: "1", stavke, predlozioId: osoba, odobrioId: osoba, ...x });
  await knjizi("Najam ureda", "2026-12-21");
  const { id } = await knjizi("Naknada banke", "2026-12-22");
  await knjizi("Najam ureda", "2026-12-23");
  await knjizi("Plaća za 12/2026", "2026-12-24", { vrstaIsprave: "placa" });
  await k.storniraj({ temeljnicaId: id, datum: "2026-12-24", razlog: "Krivi iznos", odobrioId: osoba });
  const v = await vrijednosti("opis-temeljnice");
  expect(v.slice(0, 2)).toEqual(["Najam ureda", "Naknada banke"]);
  expect(v.join()).not.toMatch(/Plaća|Storno|Krivi/);
});

test("imena osoba dobiva samo tko vidi Osobe, a isključeni modul ne nudi ništa", async () => {
  const [prva] = await k.osobe(), ime = `${prva!.ime} ${prva!.prezime}`, imena = async (n: Parameters<typeof prijedlozi>[2]) => (await prijedlozi(k, "osoba-naloga", n)).map((x) => x.vrijednost);
  const partner = (await k.partneri())[0]!.naziv;
  expect(await imena([])).toEqual(expect.arrayContaining([ime, partner]));
  expect(await imena(["place"])).toContain(ime);
  const bez = await imena(["place", "kadrovska"]);
  expect(bez).toContain(partner);
  expect(bez).not.toContain(ime);
  expect(await imena(["novac"])).toEqual([]);
  expect(await prijedlozi(k, "radno-mjesto", ["place", "kadrovska"])).toEqual([]);

  const r = radnje.find((x) => x.ime === "prijedlozi_polja")!, korisnik = async () => (await ured.korisnici()).find((x) => x.id === osoba)!;
  const zovi = async () => JSON.stringify(await izvediRadnju(ured, await korisnik(), r, { tvrtkaId: tvrtka, polje: "osoba-naloga" }));
  expect(await zovi()).toContain(ime);
  await ured.iskljuciModule(osoba, ["place", "kadrovska", "putni"]);
  expect(await zovi()).not.toContain(ime);
});

test("agent ne dobiva prijedloge, a drugi klijent ne vidi tuđe", async () => {
  const agent = await ured.dodajKorisnika("Claude", "agent");
  await ured.dajPristup(agent, tvrtka);
  const a = alatiZa(ured, (await ured.korisnici()).find((x) => x.id === agent)!);
  await expect(a.pozovi("prijedlozi_polja", { tvrtkaId: tvrtka, polje: "osoba-naloga" })).rejects.toThrow();
  const drugi = await ured.dodajTvrtku({ naziv: "Drugi d.o.o." });
  await ured.dajPristup(osoba, drugi);
  expect(await prijedlozi(await ured.knjige(osoba, drugi), "osoba-naloga", [])).toEqual([]);
});

test("traženje: prvo ono što tako počinje, a velika slova i kvačice nisu bitni", () => {
  const n = (t: string) => nadji(["2100 Dobavljači", "1010 Devizni račun", "4010 Usluge"], (x) => x, t);
  expect(n("10")).toEqual(["1010 Devizni račun", "2100 Dobavljači", "4010 Usluge"]);
  expect(n("DOBAVLJACI")).toEqual(["2100 Dobavljači"]);
  expect(n("")).toHaveLength(3);
});
