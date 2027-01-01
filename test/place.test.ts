import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { joppdTekst, oznakaIzvjesca, sastaviJoppd } from "../src/joppd.ts";
import type { Knjige, Pravilo } from "../src/knjige.ts";
import { blagdani, izracunajObracun, izracunajPlacu, osobniOdbitak, type PodaciRadnika, type PostavkePlaca, proknjiziPlacu, radniDani, uobicajeno, umanjenjeOsnovice, zbrojevi } from "../src/place.ts";
import type { Postavke } from "../src/racuni.ts";
import { dostupniPrijedlozi } from "../src/moduli.ts";
import { alatiZa } from "../src/server/alati.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";

let mapa: string, ured: SqliteUred, k: Knjige, osoba: string, agent: string, tvrtka: string, n = 0;
const KONTA = ["1000", "2300", "2310", "2320", "2330", "2340", "2350", "2360", "4200", "4210", "4220"];
const PLACE: PostavkePlaca = {
  konta: { bruto: "4200", zdravstvenoTrosak: "4210", neoporezivoTrosak: "4220", neto: "2300", mio1: "2310", mio2: "2320", porez: "2330", zdravstveno: "2340", neoporezivo: "2350", obustave: "2360" },
  podnositelj: { oznaka: 1, mjesto: "Zagreb", ulica: "Šumska ulica", kucniBroj: "12a", email: "place@example.com" },
};
beforeEach(async () => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  [osoba, agent, tvrtka] = [await ured.dodajKorisnika("Ana", "osoba"), await ured.dodajKorisnika("Claude", "agent"), await ured.dodajTvrtku({ naziv: "Primjer d.o.o." })];
  await ured.dajPristup(osoba, tvrtka);
  await ured.dajPristup(agent, tvrtka, "predlaze");
  k = await ured.knjige(osoba, tvrtka);
  await k.dodajKonta(KONTA.map((broj) => ({ broj, naziv: `Konto ${broj}` })));
  await k.spremiPostavkePlaca(PLACE);
});
afterEach(async () => {
  expect(await k.provjeri()).toEqual([]);
  await ured.zatvori();
  rmSync(mapa, { recursive: true });
});

const krsi = (p: Promise<unknown>, code: Pravilo, tekst = "") => expect(p).rejects.toMatchObject({ code, message: expect.stringContaining(tekst) });
const r = (x: Partial<PodaciRadnika> = {}): PodaciRadnika => ({
  sifra: String(++n), ime: "Žana", prezime: "Čačić", oib: "12345678903", opcina: "01333", opcinaRada: "01333", iban: "HR1210010051863000160", zaposlenOd: "2020-01-01", tjedniSati: 40, bruto: 200_000,
  nizaStopa: 2000, visaStopa: 3000, drugiStup: true, porezna: true, djece: 0, uzdrzavanih: 0, invalidnost: "ne", polaPoreza: false, neoporezivo: [], obustave: [], ...x,
});
const placa = (bruto: number, x: Partial<PodaciRadnika> = {}, mjesec = "2026-03") => izracunajPlacu({ radnikId: "", bruto, sati: 176, neodradeni: 0, neoporezivo: [], obustave: [] }, r(x), mjesec);
const dodaj = async (x: Partial<PodaciRadnika> = {}) => (await k.spremiRadnike([r(x)], osoba, osoba))[0]!;
const nacrt = async (mjesec: string, datumIsplate: string) => k.spremiPlacu({ mjesec, datumIsplate, radnici: (await k.radnici()).flatMap((x) => uobicajeno(x, mjesec) ?? []) }, osoba);
const knjizi = async (id: string) => {
  const p = (await k.place()).find((x) => x.id === id)!;
  await proknjiziPlacu(k, osoba, id, zbrojevi(await izracunajObracun(k, { mjesec: p.mjesec, datumIsplate: p.datumIsplate, radnici: p.ulaz })));
};
const zadnja = async () => (await k.temeljnice({ od: "2020-01-01", do: "2030-12-31" }, { preskoci: 0, koliko: 1 })).temeljnice[0]!;

test("doprinosi, porez i neto isti su kao u primjerima Porezne uprave", () => {
  const p = (x: ReturnType<typeof placa>) => [x.umanjenje, x.mio1, x.mio2, x.odbitak, x.porez, x.neto];
  expect(p(placa(50_000))).toEqual([30_000, 3_000, 2_500, 44_500, 0, 44_500]);
  expect(p(placa(25_000))).toEqual([25_000, 0, 1_250, 23_750, 0, 23_750]);
  expect(p(placa(110_000)).slice(0, 3)).toEqual([10_000, 15_000, 5_500]);
  expect(p(placa(110_000, { drugiStup: false })).slice(0, 3)).toEqual([10_000, 20_000, 0]);
  expect([69_999, 70_000, 70_001, 129_999, 130_000].map((b) => umanjenjeOsnovice(b))).toEqual([30_000, 30_000, 30_000, 1, 0]);
  expect([umanjenjeOsnovice(50_000, 30_000), umanjenjeOsnovice(30_000, 50_000)]).toEqual([15_625, 9_375]);
});

test("porez po razredima, odbitak, pola poreza i oslobođenje od zdravstvenog", () => {
  expect(placa(200_000)).toMatchObject({ umanjenje: 0, mio1: 30_000, mio2: 10_000, dohodak: 160_000, odbitak: 60_000, osnovicaPoreza: 100_000, porez: 20_000, neto: 140_000, zdravstveno: 33_000, trosak: 233_000, zaIsplatu: 140_000 });
  expect(placa(1_000_000, { nizaStopa: 2300, visaStopa: 3300 })).toMatchObject({ osnovicaPoreza: 740_000, porez: 194_200 });
  expect(placa(200_000, { polaPoreza: true }).porez).toBe(10_000);
  expect(placa(200_000, { porezna: false })).toMatchObject({ odbitak: 0, porez: 32_000 });
  expect(placa(200_000, { bezZdravstvenogDo: "2026-03-31" })).toMatchObject({ zdravstveno: 0, bezZdravstvenog: true });
  expect(placa(200_000, { bezZdravstvenogDo: "2026-03-30" }).zdravstveno).toBe(33_000);
  expect(placa(1_300_000)).toMatchObject({ osnovicaMirovinskog: 1_195_800, mio1: 179_370, mio2: 59_790, zdravstveno: 214_500 });
  expect(placa(1_300_000, {}, "2027-01").osnovicaMirovinskog).toBe(1_299_600);
  expect(osobniOdbitak(r({ djece: 3, uzdrzavanih: 1, invalidnost: "djelomicna" }))).toBe(60_000 + 30_000 + 42_000 + 60_000 + 30_000 + 18_000);
  expect(placa(100_000).upozorenja[0]).toContain("minimalne");
  expect(() => placa(200_000, {}, "2025-12")).toThrow("nema propise");
});

test("radni dani, blagdani i plaća za dio mjeseca", async () => {
  expect(["2026-04-05", "2026-04-06", "2026-06-04", "2027-03-28", "2027-03-29", "2027-05-27"].filter((d) => !blagdani(Number(d.slice(0, 4))).has(d))).toEqual([]);
  expect(radniDani("2026-12-01", "2026-12-31")).toEqual({ dana: 23, blagdana: 1 });
  await dodaj({ zaposlenOd: "2026-12-14", tjedniSati: 20 });
  expect(uobicajeno((await k.radnici())[0]!, "2026-12")).toMatchObject({ bruto: 121_739, sati: 56, neodradeni: 4 });
  expect(uobicajeno((await k.radnici())[0]!, "2026-11")).toBeNull();
});

test("obračun se knjiži jednom, a nakon storna može ponovno", async () => {
  await dodaj({ neoporezivo: [{ sifra: "19", iznos: 5_000 }], obustave: [{ opis: "Kredit", iznos: 20_000 }] });
  const id = await nacrt("2026-03", "2026-04-10");
  await krsi(proknjiziPlacu(k, osoba, id, { trosak: 1, zaIsplatu: 1 }), "KN009");
  await knjizi(id);
  const t = await zadnja();
  expect(t).toMatchObject({ datum: "2026-03-31", isprava: "Plaća 2026-03" });
  expect(Object.fromEntries(t.stavke.map((s) => [s.konto, s.duguje - s.potrazuje]))).toEqual({ "4200": 200_000, "4210": 33_000, "4220": 5_000, "2300": -120_000, "2360": -20_000, "2310": -30_000, "2320": -10_000, "2330": -20_000, "2340": -33_000, "2350": -5_000 });
  await krsi(nacrt("2026-03", "2026-04-10"), "KN008", "već je proknjižena");
  await krsi(k.obrisiPlacu(id), "KN003");
  const radnik = (await k.radnici())[0]!;
  await k.spremiRadnike([{ ...radnik, bruto: 300_000 }], osoba, osoba);
  expect((await k.place())[0]!.redovi![0]).toMatchObject({ bruto: 200_000, radnik: { bruto: 200_000 } });
  await krsi(k.obrisiRadnika(radnik.id), "KN003", "u obračunu");
  await k.storniraj({ temeljnicaId: t.id, datum: "2026-04-01", razlog: "Pogreška", odobrioId: osoba });
  await knjizi(await nacrt("2026-03", "2026-04-10"));
  expect((await k.place()).map((p) => [p.storniran, zbrojevi(p.redovi!).bruto])).toEqual([[false, 300_000], [true, 200_000]]);
});

test("neoporezivo ima godišnju granicu, a obračun prima samo potvrđene i zaposlene", async () => {
  const id = await dodaj({ neoporezivo: [{ sifra: "22", iznos: 40_000 }] });
  await knjizi(await nacrt("2026-03", "2026-04-10"));
  const n = (mjesec: string, datumIsplate: string) => ({ mjesec, datumIsplate, radnici: [{ radnikId: id, bruto: 200_000, sati: 176, neodradeni: 0, neoporezivo: [{ sifra: "22", iznos: 40_000 }], obustave: [] }] });
  await krsi(izracunajObracun(k, n("2026-04", "2026-05-10")), "KN004", "800,00");
  expect(await izracunajObracun(k, n("2026-12", "2027-01-10"))).toHaveLength(1);
  const sati = (y: object) => izracunajObracun(k, { ...n("2026-04", "2026-05-10"), radnici: [{ ...n("", "").radnici[0]!, neoporezivo: [], ...y }] });
  await krsi(sati({ neodradeni: 170, prekovremeni: 10 }), "KN004", "ulaze u plaćene");
  await krsi(sati({ neodradeni: 8, bolovanje: 16 }), "KN004", "ulazi u neodrađene");
  expect(await sati({ sati: 186, neodradeni: 16, bolovanje: 16, prekovremeni: 10 })).toHaveLength(1);
  const drugi = (await k.spremiRadnike([r({ zaposlenOd: "2026-05-01" })], agent))[0]!, x = { ...n("2026-04", "2026-05-10") };
  const s = (radnikId: string) => ({ ...x, radnici: [{ ...x.radnici[0]!, radnikId, neoporezivo: [] }] });
  await krsi(izracunajObracun(k, s(drugi)), "KN004", "nije potvrđen");
  await krsi(k.potvrdiRadnike([drugi], agent), "KN002");
  await k.potvrdiRadnike([drugi], osoba);
  await krsi(izracunajObracun(k, s(drugi)), "KN004", "nije zaposlen");
  await krsi(izracunajObracun(k, { ...x, radnici: [{ ...x.radnici[0]!, neoporezivo: [], obustave: [{ opis: "a", iznos: 999_999 }] }] }), "KN004", "veće od neto");
});

test("JOPPD: redci, zbrojevi i položaj polja prema službenoj specifikaciji", async () => {
  await dodaj({ zaposlenOd: "2026-03-16", bruto: 110_000, neoporezivo: [{ sifra: "19", iznos: 5_000 }] });
  await dodaj({ oib: "98765432106", ime: "Ivo", prezime: "Ivić", iban: undefined, tjedniSati: 20, bruto: 60_000, bezZdravstvenogDo: "2027-01-01" });
  await krsi(Promise.resolve().then(async () => sastaviJoppd(await k.place(), [], [], "2026-04-10", 1)), "KN004");
  await knjizi(await nacrt("2026-03", "2026-04-10"));
  expect([oznakaIzvjesca("2026-04-10"), oznakaIzvjesca("2028-12-31"), oznakaIzvjesca("2026-01-01")]).toEqual(["26100", "28366", "26001"]);
  const j = sastaviJoppd(await k.place(), [], [], "2026-04-10", 1);
  expect(j.redovi.map((x) => [x.stjecatelj, x.primitak, x.mjesecOsiguranja, x.radnoVrijeme, x.od, x.do, x.sifraNeoporezivog, x.nacinIsplate])).toEqual([
    ["0001", "0001", 1, 1, "2026-03-16", "2026-03-31", "0", 1], ["0000", "0000", 0, 0, "2026-04-01", "2026-04-30", "19", 1], ["0010", "0001", 3, 2, "2026-03-01", "2026-03-31", "0", 4]]);
  const t = joppdTekst(j, { naziv: "Šivaonica d.o.o.", oib: "12345678903" } as Postavke, PLACE, { id: "0f8fad5b-d9cb-469f-a165-70867728950e", vrijeme: "2026-04-10T08:00:00", autor: "Ana" });
  const s = t.split("\r\n"), polje = (i: number, od: number, d: number) => s[i]!.slice(od - 1, d);
  expect(s.pop()).toBe("");
  expect(s.map((x) => [x.length, x.at(-1)])).toEqual([[1200, "0"], [1200, "1"], [1200, "2"], [1200, "2"], [1200, "2"], [1200, "9"]]);
  expect([polje(0, 80, 87), polje(0, 88, 123), polje(0, 124, 141)]).toEqual(["TXThr-HR", "0f8fad5b-d9cb-469f-a165-70867728950e", "ObrazacJOPPD-v1-11"]);
  expect([polje(1, 1, 17), polje(1, 18, 117).trim(), polje(1, 268, 280), polje(1, 531, 558)]).toEqual(["2026-04-102610001", "Šivaonica d.o.o.", "1234567890301", "1234567890300000020000000003"]);
  const c = (i: number, od: number) => Number(polje(i, od, od + 14));
  expect([559, 574, 664, 754, 829, 1009].map((x) => c(1, x))).toEqual([j.ukupno.porez, j.ukupno.porez, j.ukupno.mio1, j.ukupno.mio2, j.ukupno.zdravstveno, 5_000]);
  expect([589, 679, 739, 769, 814, 844, 979, 994, 1024, 1144, 1166].map((x) => c(1, x)).every((x) => x === 0)).toBe(true);
  expect(polje(1, 1181, 1199).trim()).toBe("");
  const a = j.redovi[0]!;
  expect([polje(2, 1, 31), polje(2, 32, 131).trim(), polje(2, 132, 143), polje(2, 147, 166), polje(2, 486, 488)]).toEqual(["0000000001013330133312345678903", "Žana Čačić", "000100010111", "2026-03-162026-03-31", "000"]);
  expect([167, 182, 197, 212, 227, 317, 332, 347, 362, 377, 392, 407, 422, 440, 456, 471].map((x) => c(2, x))).toEqual([a.bruto, a.bruto, a.mio1, a.mio2, a.zdravstveno, a.umanjenje, 0, a.mio1 + a.mio2, a.dohodak, a.odbitak, a.osnovicaPoreza, a.porez, 0, 0, a.isplaceno, a.bruto]);
  expect([polje(3, 132, 143), polje(3, 437, 439), c(3, 440), polje(3, 455, 455), c(3, 456), c(3, 471)]).toEqual(["000000000000", "019", 5_000, "1", 5_000, 0]);
});

test("agent predlaže radnike i plaću, a osobne podatke ne može pročitati", async () => {
  const izvor = alatiZa(ured, (await ured.korisnici()).find((x) => x.id === agent)!), zovi = (ime: string, u: object) => izvor.pozovi(ime, { tvrtkaId: tvrtka, ...u }) as Promise<any>;
  const { neoporezivo: _, obustave: __, ...podaci } = r({ sifra: "R1", bruto: 2000, nizaStopa: 20, visaStopa: 30, invalidnost: "djelomicna", djece: 1 });
  await zovi("radnici_predlozi", { radnici: [podaci] });
  await krsi(zovi("placa_predlozi", { mjesec: "2026-03", datumIsplate: "2026-04-10", izmjene: [{ sifra: "R1" }] }).catch((e) => { throw e.cause; }), "KN007", "nije potvrđen");
  await k.potvrdiRadnike([(await k.radnici())[0]!.id], osoba);
  await k.dodajOdsutnosti([{ radnikId: (await k.radnici())[0]!.id, vrsta: "bolovanje", od: "2026-03-02", do: "2026-03-06" }], osoba, osoba);
  const p = await zovi("placa_predlozi", { mjesec: "2026-03", datumIsplate: "2026-04-10", izmjene: [{ sifra: "R1", bruto: 2100.5, obustave: [{ opis: "Kredit Žana", iznos: 100 }] }] });
  expect(p.ukupno).toMatchObject({ bruto: 2100.5, ukupnoObustave: 100 });
  expect(await k.prijedloziModula()).toMatchObject([{ ekran: "place", dio: p.id, oznaka: "2026-03", koliko: 1 }]);
  expect(dostupniPrijedlozi(await k.prijedloziModula(), ["place"])).toEqual([]);
  await zovi("osobe_predlozi", { osobe: [{ sifra: "V1", ime: "Žana", prezime: "Čačić", oib: "12345678903", email: "zana@example.com", telefon: "091", iban: "HR1210010051863000160", opcina: "01333", uloge: ["uprava"] }] });
  const osobe = await zovi("osobe_popis", {});
  expect(osobe).toMatchObject([{ sifra: "R1", zaposlen: true }, { sifra: "V1", zaposlen: false, potvrden: false, uloge: ["uprava"] }]);
  const sve = JSON.stringify([p, osobe, await zovi("radnici_popis", {}), await zovi("place_popis", {}), await zovi("placa_pregledaj", { placaId: p.id })]);
  expect(p.redovi[0]).toMatchObject({ osnovna: 2000, neodradeni: 40 });
  expect((await k.place())[0]!.ulaz[0]).toMatchObject({ osnovna: 200_000, bolovanje: 40 });
  expect(sve).toContain("R1");
  for (const x of ["Žana", "Čačić", "12345678903", "HR1210", "djelomicna", "djece", "01333", "bolovanje", "zana@"]) expect(sve).not.toContain(x);
  expect(JSON.stringify(await ured.trag({ tvrtke: null, koliko: 50 }))).not.toMatch(/Čačić|12345678903|HR1210/);
  const moj = await nacrt("2026-03", "2026-04-10");
  expect(moj).toBe(p.id);
  expect(await k.prijedloziModula()).toMatchObject([{ ekran: "osobe", dio: null, koliko: 1 }]);
  await expect(zovi("placa_predlozi", { mjesec: "2026-03", datumIsplate: "2026-04-10" })).rejects.toThrow("uređuje osoba");
  expect((await izvor.popis()).map((x) => x.name).filter((x) => /proknjizi|potvrdi/.test(x))).toEqual([]);
  await expect(zovi("joppd_pregledaj", { datum: "2026-04-10" })).rejects.toThrow("osobnim podacima nije vam uključen");
});
