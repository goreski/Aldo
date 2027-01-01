import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { joppdXml, type RedJoppd } from "../src/joppd.ts";
import type { Knjige } from "../src/knjige.ts";
import { izvediRadnju } from "../src/server/izvedi.ts";
import { radnje } from "../src/server/radnje.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import { cop } from "../src/uvoz/place/cop.ts";
import { type KontaVanjske, kontoElementa, type VanjskiObracun } from "../src/vanjskePlace.ts";

const OIB = "12345678903";
const d = (naziv: string, t: string) => ({ naziv, sadrzaj: new TextEncoder().encode(t) });
const SINTETIKA = `OIB:${OIB}
Sintetika rekapitulacije plaće za 11/2026.
Naziv;Iznos
Bruto plaća;37.957,36
Doprinosi iz plaće - ukupno;7.591,47
Doprinosi na plaću - ukupno;6.528,68
Osobni odbici;24.925,19
Porez na dohodak i prirez porezu;1.391,03
Neto plaća;28.974,86
Neoporezive naknade i dodatci ukupno;1.280,00
Obustave ukupno;2.700,00
Iznos za isplatu;27.554,86
Iznos za isplatu - poslodavac;45.766,04
`;
const ANALITIKA = `BRUTO
Naziv;Ukupno;Koeficijenti;Sati;Iznos
1010 - Redovan rad;5;1,0000;648,00;35.000,00
1100 - Prekovremeni rad;1;1,5000;10,00;2.957,36
SVEUKUPNO:;;;658,00;37.957,36
NEOPOREZIVE NAKNADE
2010 - Naknada za prijevoz;5;;;1.000,00
2050 - Bolovanje na teret HZZO;1;;40,00;280,00
SVEUKUPNO:;;;;1.280,00
DOPRINOSI
3010 - Mirovinsko osiguranje;5;;;7.591,47
`;
const JOPPD = (promjena: Partial<RedJoppd> = {}, oib = OIB) => {
  const placa: RedJoppd = {
    rb: 1, opcina: "01333", opcinaRada: "01333", oib: "11111111119", imePrezime: "Izmišljena Iva", stjecatelj: "0001", primitak: "0001", nacinUmanjenja: 0, mjesecOsiguranja: 3, radnoVrijeme: 1, sati: 168, neodradeni: 0, od: "2026-11-01", do: "2026-11-30",
    bruto: 3_795_736, mio1: 569_360, mio2: 189_787, zdravstveno: 652_868, umanjenje: 0, dohodak: 3_036_589, odbitak: 0, osnovicaPoreza: 0, porez: 139_103, sifraNeoporezivog: "0", neoporezivi: 0, nacinIsplate: 1, isplaceno: 2_897_486, ...promjena,
  };
  const naknada: RedJoppd = { ...placa, rb: 2, stjecatelj: "0000", primitak: "0000", bruto: 0, mio1: 0, mio2: 0, zdravstveno: 0, dohodak: 0, porez: 0, sifraNeoporezivog: "19", neoporezivi: 128_000, isplaceno: 128_000 };
  const redovi = [placa, naknada];
  return d("joppd.xml", joppdXml({ novi: false, oznaka: "26344", datum: "2026-12-10", vrsta: 1, osoba: 1, redovi, ukupno: { porez: placa.porez, mio1: placa.mio1, mio2: placa.mio2, zdravstveno: placa.zdravstveno, neoporezivi: 128_000 } },
    { naziv: "Škola", oib, oznaka: 1, mjesto: "Zagreb", ulica: "Ulica", kucniBroj: "1", email: "a@example.com" }, { id: "11111111-1111-4111-8111-111111111111", vrijeme: "2026-12-09T10:00:00", autor: "Ana Anić" }));
};
const citaj = async (...x: ReturnType<typeof d>[]): Promise<VanjskiObracun> => (await cop.procitaj(x, { oib: OIB })).obracun;
const odbija = (tekst: string, ...x: ReturnType<typeof d>[]) => expect(citaj(...x)).rejects.toThrow(tekst);
const ZBIRNO = { bruto: 3_795_736, doprinosiIz: 759_147, doprinosiNa: 652_868, porez: 139_103, neto: 2_897_486, neoporezivo: 128_000 };

test("sintetička rekapitulacija daje sve zbrojeve i mjesec", async () => {
  expect(await citaj(d("s.csv", SINTETIKA))).toEqual({ ...ZBIRNO, obustave: 270_000, zaIsplatu: 2_755_486, elementi: null, mjesec: "2026-11", datumIsplate: null, upozorenja: [] });
  const redovi = SINTETIKA.trim().split("\n").slice(3).map((r) => r.split(";")), polozeno = redovi.map((r) => r[0]).join("\t") + "\n" + redovi.map((r) => r[1]).join("\t");
  const cp1250 = Uint8Array.from(polozeno, (z) => ({ ć: 0xe6 })[z] ?? z.charCodeAt(0));
  expect(await citaj({ naziv: "s.csv", sadrzaj: cp1250 })).toMatchObject({ ...ZBIRNO, obustave: 270_000, upozorenja: [] });
});

test("analitika razdvaja rashod po elementima, sa skupinom u naslovu ili u stupcu", async () => {
  const o = await citaj(d("s.csv", SINTETIKA), d("a.csv", ANALITIKA));
  expect(o.elementi).toEqual({
    bruto: [{ sifra: "1010", naziv: "Redovan rad", iznos: 3_500_000 }, { sifra: "1100", naziv: "Prekovremeni rad", iznos: 295_736 }],
    neoporezivo: [{ sifra: "2010", naziv: "Naknada za prijevoz", iznos: 100_000 }, { sifra: "2050", naziv: "Bolovanje na teret HZZO", iznos: 28_000 }],
  });
  const uStupcu = "Vrsta;Šifra;Naziv;Iznos;Zaposlenika\nBruto plaća;1010;Redovan rad;35.000,00;5\nBruto plaća;1100;Prekovremeni rad;2.957,36;1\nNeoporezive naknade;2010;Naknada za prijevoz;1.000,00;5\nNeoporezive naknade;2050;Bolovanje na teret HZZO;280,00;1\nPorez;4010;Porez na dohodak;1.391,03;5\n";
  expect((await citaj(d("s.csv", SINTETIKA), d("a.csv", uStupcu))).elementi).toEqual(o.elementi);
});

test("JOPPD je provjera rekapitulacije, a može i sam", async () => {
  expect(await citaj(d("s.csv", SINTETIKA), JOPPD())).toMatchObject({ ...ZBIRNO, obustave: 270_000, datumIsplate: "2026-12-10", upozorenja: [] });
  expect(await citaj(JOPPD())).toMatchObject({ ...ZBIRNO, obustave: null, zaIsplatu: 3_025_486, mjesec: "2026-11", upozorenja: [expect.stringContaining("ne vide obustave")] });
  expect((await citaj(d("s.csv", SINTETIKA), JOPPD({ zdravstveno: 652_800 }))).upozorenja).toEqual(["Rekapitulacija i JOPPD se razlikuju: doprinosi na plaću 6.528,68 i 6.528,00"]);
});

test("datoteka koja se ne slaže ili nije prepoznata ne prolazi", async () => {
  await odbija("Zbrojevi u rekapitulaciji se ne slažu", d("s.csv", SINTETIKA.replace("28.974,86", "28.974,87")));
  await odbija("Analitika se ne slaže", d("s.csv", SINTETIKA), d("a.csv", ANALITIKA.replace("35.000,00", "35.000,01")));
  await odbija("Analitika se ne slaže", d("s.csv", SINTETIKA), d("a.csv", ANALITIKA.replace(/^[A-Z ]+$/gm, "")));
  await odbija("sintetičku", d("a.csv", ANALITIKA));
  await odbija("više rekapitulacija", d("s.csv", SINTETIKA + SINTETIKA));
  await odbija("nije prepoznata", d("x.csv", "Konto;Iznos\n3111;5,00"));
  await odbija("drugu ustanovu", d("s.csv", SINTETIKA.replace(OIB, "11111111119")));
  await odbija("drugu ustanovu", JOPPD({}, "11111111119"));
  await odbija("nije obrazac JOPPD", d("x.xml", "<Document/>"));
  expect((await citaj(d("s.csv", SINTETIKA.replace("27.554,86", "27.000,00")))).upozorenja).toEqual([expect.stringContaining("27.554,86, a iznos za isplatu 27.000,00")]);
});

let mapa: string, ured: SqliteUred, k: Knjige, ana: string, skola: string;
const KONTA: KontaVanjske = { brutoTrosak: "3111", doprinosiTrosak: "3132", neoporezivoTrosak: "3121", neto: "2311", porez: "2314", doprinosiIz: "2315", doprinosiNa: "2316", neoporezivo: "2317", obustave: "2317" };
beforeEach(async () => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  [ana, skola] = [await ured.dodajKorisnika("Ana", "osoba"), await ured.dodajTvrtku({ naziv: "Škola", oib: OIB, vrsta: "proracunski" })];
  await ured.dajPristup(ana, skola);
  k = await ured.knjige(ana, skola);
  await k.dodajKonta(Object.entries({
    1291: "Potraživanja za naknade koje se refundiraju", 2311: "Obveze za plaće, neto", 2314: "Obveze za porez na dohodak iz plaća", 2315: "Obveze za doprinose iz plaća", 2316: "Obveze za doprinose na plaće", 2317: "Ostale obveze za zaposlene",
    3111: "Plaće za redovan rad", 3113: "Plaće za prekovremeni rad", 3121: "Ostali rashodi za zaposlene", 3132: "Doprinosi za obvezno zdravstveno osiguranje", 3212: "Naknade za prijevoz, za rad na terenu i odvojeni život",
  }).map(([broj, naziv]) => ({ broj, naziv })));
});
afterEach(async () => {
  expect(await k.provjeri()).toEqual([]);
  await ured.zatvori();
  rmSync(mapa, { recursive: true });
});
const zovi = async (ime: string, u: object, tvrtkaId = skola) => (await izvediRadnju(ured, { id: ana, ime: "Ana", vrsta: "osoba", administrator: false } as any, radnje.find((r) => r.ime === ime)!, { tvrtkaId, ...u })) as any;
const salji = (...x: ReturnType<typeof d>[]) => x.map((y) => ({ naziv: y.naziv, sadrzaj: Buffer.from(y.sadrzaj).toString("base64") }));
const ELEMENTI = { 1010: "3111", 1100: "3113", 2010: "3212", 2050: "1291" };
const proknjizi = (x: object = {}) => zovi("vanjska_placa_proknjizi", { izvor: "cop", datoteke: salji(d("s.csv", SINTETIKA), d("a.csv", ANALITIKA), JOPPD()), mjesec: "2026-11", vrsta: "osnovni", datum: "2026-11-30", konta: KONTA, elementi: ELEMENTI, ...x });

test("konta se predlažu iz računskog plana proračuna i po nazivu elementa", async () => {
  const { postavke, obracun } = await zovi("vanjska_placa_pregledaj", { izvor: "cop", datoteke: salji(d("s.csv", SINTETIKA), d("a.csv", ANALITIKA)) });
  expect(postavke).toEqual({ konta: { ...KONTA, obustave: "2311" }, elementi: {} });
  const konta = await k.konta(), svi = [...obracun.elementi.bruto, ...obracun.elementi.neoporezivo];
  expect(svi.map((e) => kontoElementa(e, "3111", {}, konta))).toEqual(["3111", "3113", "3212", ""]);
  expect(svi.map((e) => kontoElementa(e, "3111", { 2050: "1291" }, konta))).toEqual(["3111", "3113", "3212", "1291"]);
});

test("knjiži obračun, pamti konta i uz temeljnicu sprema samo rekapitulacije", async () => {
  const { temeljnicaId } = await proknjizi(), t = (await k.temeljnica(temeljnicaId))!;
  expect(t).toMatchObject({ datum: "2026-11-30", isprava: "COP 2026-11 osnovni", opis: "Plaća za 11/2026, osnovni obračun (COP)", nastala: { ekran: "place", id: null } });
  expect(Object.fromEntries(t.stavke.map((s) => [s.konto, s.duguje - s.potrazuje]))).toEqual({
    3111: 3_500_000, 3113: 295_736, 3132: 652_868, 3212: 100_000, 1291: 28_000, 2311: -2_627_486, 2314: -139_103, 2315: -759_147, 2316: -652_868, 2317: -398_000,
  });
  expect(t.prilozi.map((p) => p.naziv).sort()).toEqual(["a.csv", "s.csv"]);
  expect((await k.dokumenti()).map((x) => x.naziv).sort()).toEqual(["a.csv", "s.csv"]);
  expect(await k.postavkeVanjskePlace("cop")).toEqual({ konta: KONTA, elementi: ELEMENTI });
  expect(await zovi("vanjske_place_popis", {})).toMatchObject({ izvori: [{ id: "cop", naziv: "COP" }], place: [{ mjesec: "2026-11", vrsta: "osnovni", bruto: 3_795_736, zaIsplatu: 2_755_486, storniran: false }] });
});

test("isti obračun ne knjiži se dvaput, a nakon storna može ponovno", async () => {
  const { temeljnicaId } = await proknjizi();
  await expect(proknjizi()).rejects.toThrow("već proknjižen temeljnicom");
  await expect(proknjizi({ vrsta: "dodatni" })).rejects.toThrow("već proknjižen temeljnicom");
  await k.storniraj({ temeljnicaId, datum: "2026-11-30", razlog: "Krivi konto", odobrioId: ana });
  await proknjizi();
  expect((await k.vanjskePlace()).map((p) => p.storniran).sort()).toEqual([false, true]);
});

test("korektivni obračun s manjim iznosima knjiži se na suprotnu stranu", async () => {
  const minus = SINTETIKA.replace(/;(\d)/g, ";-$1").replace(/;-(24\.925,19|1\.280,00|2\.700,00)/g, ";0,00").replace("-27.554,86", "-28.974,86").replace("-45.766,04", "-44.486,04");
  const { temeljnicaId } = await proknjizi({ datoteke: salji(d("k.csv", minus)), vrsta: "korektivni", elementi: {} });
  expect((await k.temeljnica(temeljnicaId))!.stavke.find((s) => s.konto === "3111")).toMatchObject({ duguje: 0, potrazuje: 3_795_736 });
});

test("naknada HZZO-a traži svoj konto, a COP je samo za proračunske korisnike", async () => {
  await expect(proknjizi({ elementi: { 1010: "3111" } })).rejects.toThrow("Odaberite konto za 2050");
  await expect(proknjizi({ konta: { ...KONTA, neto: "9999" } })).rejects.toThrow("Konto 9999 ne postoji");
  const tvrtka = await ured.dodajTvrtku({ naziv: "Primjer d.o.o." });
  await ured.dajPristup(ana, tvrtka);
  expect(await zovi("vanjske_place_popis", {}, tvrtka)).toEqual({ izvori: [], place: [] });
  await expect(zovi("vanjska_placa_pregledaj", { izvor: "cop", datoteke: salji(d("s.csv", SINTETIKA)) }, tvrtka)).rejects.toThrow("ne koristi za ovu vrstu klijenta");
});
