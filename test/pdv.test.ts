import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { Knjige, Pravilo } from "../src/knjige.ts";
import { evidencija, type Obrazac, pregledajPrijavu, razdobljePdv, zakljuciPrijavu, zbirne } from "../src/pdv.ts";
import { izdajRacun, type NoviIzlazni, type NoviUlazni, type Postavke, proknjiziUplatu, type StavkaIzlaznog, type StavkaUlaznog, zaprimiRacun } from "../src/racuni.ts";
import { alatiZa } from "../src/server/alati.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";

const POSTAVKE: Postavke = {
  naziv: "Primjer d.o.o.", oib: "12345678903", adresa: "Ulica 1", postanskiBroj: "10000", mjesto: "Zagreb", iban: "HR1210010051863000160",
  uSustavuPdv: true, poNaplati: false, prostor: "1", uredaj: "1", rokPlacanja: 15,
  konta: {
    kupci: "1201", dobavljaci: "2200", prihod: "7510", banka: "1000", pdv: { 25: "2401", 13: "2402", 5: "2403" }, pretporez: { 25: "1401", 13: "1402", 5: "1403" },
    pdvPrijenos: "2405", pretporezPrijenos: "1405", pdvObracun: "2410",
  },
};
const DANAS = "2026-12-22", GODINA = { od: "2026-01-01", do: "2026-12-31" };
const st = (x: Partial<StavkaIzlaznog> = {}): StavkaIzlaznog => ({ naziv: "Usluga", jm: "kom", kolicina: 1000, cijena: 1_000_000, pdv: "25", ...x });
const ul = (x: Partial<StavkaUlaznog> = {}): StavkaUlaznog => ({ opis: "Trošak", konto: "4100", osnovica: 4000, pdv: "25", pdvIznos: 1000, odbitakPosto: 100, ...x });

let mapa: string, ured: SqliteUred, k: Knjige, osoba: string, agent: string, tvrtka: string, kupac: string, stranac: string, dobavljac: string, n = 0;
beforeEach(async () => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  [osoba, agent, tvrtka] = [await ured.dodajKorisnika("Ana", "osoba"), await ured.dodajKorisnika("Claude", "agent"), await ured.dodajTvrtku({ naziv: "Primjer d.o.o." })];
  await ured.dajPristup(osoba, tvrtka);
  await ured.dajPristup(agent, tvrtka, "predlaze");
  k = await ured.knjige(osoba, tvrtka);
  await k.dodajKonta(["1000", "1201", "1401", "1402", "1403", "1405", "1409", "2200", "2401", "2402", "2403", "2405", "2410", "4100", "7510"].map((broj) => ({ broj, naziv: `Konto ${broj}` })));
  await k.spremiPostavke(POSTAVKE);
  kupac = await k.dodajPartnera({ naziv: "Kupac", oib: "12345678903" });
  stranac = await k.dodajPartnera({ naziv: "Fremd GmbH", straniPorezniBroj: "DE123456789", drzava: "DE" });
  dobavljac = await k.dodajPartnera({ naziv: "Dobavljač" });
});
afterEach(async () => {
  expect(await k.provjeri()).toEqual([]);
  await ured.zatvori();
  rmSync(mapa, { recursive: true });
});

const izdaj = (x: Partial<NoviIzlazni> = {}) => izdajRacun(k, osoba, { partnerId: kupac, datum: "2026-03-05", dospijece: "2026-03-20", stavke: [st()], ...x });
const zaprimi = (x: Partial<NoviUlazni> = {}) => zaprimiRacun(k, osoba, { partnerId: dobavljac, oznaka: String(++n), datum: "2026-03-02", datumKnjizenja: "2026-03-05", dospijece: "2026-03-20", stavke: [ul()], ...x });
const krsi = (p: Promise<unknown>, code: Pravilo) => expect(p).rejects.toMatchObject({ code });
const redci = (o: Obrazac) => Object.fromEntries(o.redci.filter((r) => r.vrijednost || r.porez).map((r) => [r.redak, r.porez ? [r.vrijednost, r.porez] : r.vrijednost]));
const prijava = (r = "2026-03") => pregledajPrijavu(k, r, DANAS);
const zakljuci = async (r = "2026-03", datumKnjizenja = razdobljePdv(r).do) => {
  const p = await prijava(r);
  await zakljuciPrijavu(k, osoba, { razdoblje: r, datumKnjizenja, neto: p.obrazac.neto, verzija: (p.zakljucene[0]?.verzija ?? 0) + 1 }, DANAS);
};
const saldo = async () => Object.fromEntries((await k.brutoBilanca(GODINA)).filter((r) => r.saldo && /^(14|24)/.test(r.konto)).map((r) => [r.konto, r.saldo]));

test("razdoblje i rok, s pomakom na radni dan", () => {
  expect(razdobljePdv("2026-02")).toMatchObject({ od: "2026-02-01", do: "2026-02-28", rok: "2026-03-31" });
  expect(razdobljePdv("2026-T4")).toMatchObject({ od: "2026-10-01", do: "2026-12-31", rok: "2027-02-01" });
  expect(razdobljePdv("2026-04").rok).toBe("2026-06-01");
  expect(razdobljePdv("2024-02").rok).toBe("2024-04-02");
  expect(() => razdobljePdv("2026-13")).toThrow();
});

test("svaka vrsta PDV-a dolazi u svoj redak", async () => {
  await izdaj({ stavke: [st(), st({ pdv: "13" }), st({ pdv: "5" }), st({ pdv: "prijenos" }), st({ pdv: "oslobodeno", razlog: "čl. 39." }), st({ pdv: "nula", razlog: "čl. 38." }), st({ pdv: "izvoz" }), st({ pdv: "oslobodeno-odbitak", razlog: "čl. 46." })] });
  await izdaj({ partnerId: stranac, stavke: [st({ pdv: "eu-dobra" }), st({ pdv: "eu-usluge", cijena: 2_000_000 }), st({ pdv: "strane-usluge" })] });
  await zaprimi({ stavke: [ul(), ul({ odbitakPosto: 50 }), ul({ pdv: "13", pdvIznos: 520 }), ul({ pdv: "izvan", pdvIznos: 0 }), ul({ pdv: "prijenos", pdvIznos: 0 })] });
  await zaprimi({ partnerId: stranac, stavke: [ul({ pdv: "eu-dobra", pdvIznos: 0, stopa: 5 }), ul({ pdv: "eu-usluge", pdvIznos: 0 }), ul({ pdv: "strane-usluge", pdvIznos: 0, odbitakPosto: 0 })] });
  const p = await prijava();
  expect(redci(p.obrazac)).toEqual({
    I: 90000, "I.1": 10000, "I.3": 10000, "I.4": 20000, "I.5": 10000, "I.8": 10000, "I.9": 10000, "I.10": 10000, "I.11": 10000,
    II: [46000, 7500], "II.1": [10000, 500], "II.2": [10000, 1300], "II.3": [10000, 2500], "II.4": [4000, 1000], "II.5": [4000, 200], "II.10": [4000, 1000], "II.13": [4000, 1000],
    III: [28000, 4220], "III.2": [4000, 520], "III.3": [8000, 1500], "III.4": [4000, 1000], "III.5": [4000, 200], "III.10": [4000, 1000], "III.13": 4000,
    "VI.3": 8000, "VI.4": 30000,
  });
  expect(p.obrazac).toMatchObject({ ukupno: 136000, neto: 3280 });
  expect(p.upozorenja).toEqual([]);
  expect(zbirne(await evidencija(k, p.razdoblje))).toEqual({
    zp: [{ partner: "Fremd GmbH", porezniBroj: "DE123456789", drzava: "DE", dobra: 10000, usluge: 20000 }],
    pdvS: [{ partner: "Fremd GmbH", porezniBroj: "DE123456789", drzava: "DE", dobra: 4000, usluge: 4000 }],
  });
  await zakljuci();
  expect(await saldo()).toEqual({ 2410: -3280 });
});

test("razdoblje određuje isporuka, a ispravak ulazi kad je izdan", async () => {
  const { id } = await izdaj({ datumIsporuke: "2026-02-28" });
  await izdaj({ datum: "2026-04-02", dospijece: "2026-04-10", ispravlja: id, stavke: [st({ kolicina: -400 })] });
  await zaprimi({ datumPdv: "2026-04-01" });
  expect((await prijava("2026-02")).obrazac.neto).toBe(2500);
  expect((await prijava()).obrazac.neto).toBe(0);
  expect((await prijava("2026-04")).obrazac.neto).toBe(-2000);
  await krsi(zaprimi({ datumPdv: "2026-02-28" }), "KN004");
});

test("obračun po naplati: PDV ulazi s uplatama i na kraju je točan u cent", async () => {
  await k.spremiPostavke({ ...POSTAVKE, poNaplati: true });
  const { oznaka, id } = await izdaj({ stavke: [st({ cijena: 1_000_100 }), st({ pdv: "eu-usluge", cijena: 10_000 })], partnerId: stranac });
  const plati = (datum: string, iznos: number) => proknjiziUplatu(k, osoba, { partnerId: stranac, datum, isprava: "Izvod", stavke: [{ konto: "1201", veza: `${oznaka}/2026`, iznos }] });
  await plati("2026-03-10", 4000);
  await plati("2026-04-10", 4101);
  const neto = async (r: string) => (await prijava(r)).obrazac.neto;
  const [o, t] = [await neto("2026-03"), await neto("2026-04")];
  expect(redci((await prijava()).obrazac)).toMatchObject({ "I.4": 100, "II.3": [expect.any(Number), o] });
  expect(redci((await prijava("2026-04")).obrazac)["I.4"]).toBeUndefined();
  await plati("2026-05-10", (await k.racun(id))!.otvoreno);
  expect(o + t + (await neto("2026-05"))).toBe((await k.racun(id))!.pdv);
  expect(await neto("2026-06")).toBe(0);
  await izdaj({ partnerId: stranac, datum: "2026-07-05", dospijece: "2026-07-05", ispravlja: id, stavke: [st({ kolicina: -400 })] });
  expect(await neto("2026-07")).toBe(-1000);
  await k.proknjizi({ datum: "2026-08-05", opis: "Povrat", isprava: "Izvod", predlozioId: osoba, odobrioId: osoba, stavke: [{ konto: "1201", partnerId: stranac, veza: `${oznaka}/2026`, duguje: 5000 }, { konto: "1000", potrazuje: 5000 }] });
  expect(await neto("2026-08")).toBe(0);
});

test("račun dobavljača koji obračunava po naplati odbija se tek kad je plaćen", async () => {
  await zaprimi({ oznaka: "A", poNaplati: true });
  expect((await prijava()).obrazac.neto).toBe(0);
  await proknjiziUplatu(k, osoba, { partnerId: dobavljac, datum: "2026-04-10", isprava: "Izvod", stavke: [{ konto: "2200", veza: "A/2026", iznos: -5000 }] });
  expect(redci((await prijava("2026-04")).obrazac)).toEqual({ III: [4000, 1000], "III.3": [4000, 1000] });
  await zakljuci("2026-04");
  expect(await saldo()).toEqual({ 2410: 1000 });
});

test("zaključena prijava se ne mijenja, a ispravak knjiži samo razliku", async () => {
  await izdaj();
  await krsi(zakljuciPrijavu(k, osoba, { razdoblje: "2026-03", datumKnjizenja: "2026-03-31", neto: 1, verzija: 1 }, DANAS), "KN008");
  await zakljuci();
  await krsi(zakljuci(), "KN004");
  await krsi(zakljuci("2026-T1"), "KN008");
  await krsi(zakljuci("2026-12"), "KN004");
  await zaprimi();
  const p = await prijava();
  expect(p.promjene).toMatchObject([{ redak: "III" }, { redak: "III.3", porez: 1000, prijePorez: 0 }]);
  await zakljuci("2026-03", "2026-04-20");
  expect((await k.temeljnice({ od: "2026-04-20", do: "2026-04-20" }, { preskoci: 0, koliko: 5 })).temeljnice[0]!.stavke).toMatchObject([{ konto: "2410", duguje: 1000 }, { konto: "1401", potrazuje: 1000 }]);
  expect(await saldo()).toEqual({ 2410: -1500 });
  expect((await prijava()).zakljucene.map((z) => [z.verzija, z.neto])).toEqual([[2, 1500], [1, 2500]]);
  const { temeljnice } = await k.temeljnice({ od: "2026-03-31", do: "2026-03-31" }, { preskoci: 0, koliko: 5 });
  await krsi(k.storniraj({ temeljnicaId: temeljnice[0]!.id, datum: "2026-04-21", razlog: "Greška", odobrioId: osoba }), "KN005");
});

test("ručni podaci: agent ih priprema u eurima, a knjiženje bez računa traži objašnjenje", async () => {
  const alati = alatiZa(ured, { id: agent, ime: "Claude", vrsta: "agent", administrator: false } as any), zovi = (ime: string, u: object): Promise<any> => alati.pozovi(ime, { tvrtkaId: tvrtka, ...u });
  await k.proknjizi({ datum: "2026-03-12", opis: "Uvoz robe", isprava: "JCD 1", predlozioId: osoba, odobrioId: osoba, stavke: [{ konto: "1401", duguje: 7550 }, { konto: "1000", potrazuje: 7550 }] });
  expect((await prijava()).upozorenja).toEqual([expect.stringContaining("Konto 1401: temeljnicama je knjiženo 75,50")]);
  const stavka = { redak: "III.14", vrijednost: 302, porez: 75.5, konto: "1401", opis: "JCD 1" };
  await expect(zovi("pdv_rucno_spremi", { razdoblje: "2026-03", stavke: [{ ...stavka, konto: undefined }] })).rejects.toThrow("odaberite konto");
  await expect(zovi("pdv_rucno_spremi", { razdoblje: "2026-03", stavke: [{ ...stavka, redak: "III" }] })).rejects.toThrow("redak");
  const p = await zovi("pdv_rucno_spremi", { razdoblje: "2026-03", stavke: [stavka] });
  expect(p).toMatchObject({ obrazac: { neto: -75.5 }, upozorenja: [], rucno: { izmijenio: "Claude" } });
  await expect(zovi("pdv_zakljuci", {})).rejects.toThrow("samo osoba");
  await zakljuci();
  expect(await saldo()).toEqual({ 2410: 7550 });
  expect((await zovi("pdv_razdoblja", { godina: 2026 })).razdoblja[2]).toMatchObject({ oznaka: "2026-03", neto: -75.5, zakljuceno: { verzija: 1 } });
});

test("tvrtka izvan sustava PDV-a nema prijavu", async () => {
  await k.spremiPostavke({ ...POSTAVKE, uSustavuPdv: false });
  await krsi(prijava(), "KN004");
});
