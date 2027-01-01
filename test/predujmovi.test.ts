import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { gotoviPlan, ucitajPlan } from "../src/kontniPlan.ts";
import type { Knjige } from "../src/knjige.ts";
import { pregledajPrijavu } from "../src/pdv.ts";
import { izdajRacun, izracunajIzlazni, izracunajRacun, type NoviIzlazni, type Postavke, proknjiziUplatu, type StavkaIzlaznog } from "../src/racuni.ts";
import { izvediRadnju } from "../src/server/alati.ts";
import { radnje } from "../src/server/radnje.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";

const POSTAVKE: Postavke = {
  naziv: "Primjer d.o.o.", oib: "12345678903", adresa: "Ulica 1", postanskiBroj: "10000", mjesto: "Zagreb", iban: "HR1210010051863000160", uSustavuPdv: true, poNaplati: false, prostor: "1", uredaj: "1", rokPlacanja: 15,
  konta: { kupci: "1201", dobavljaci: "2200", prihod: "7510", banka: "1000", pdv: { 25: "2401", 13: "2402", 5: "2403" }, pretporez: { 25: "1401", 13: "1402", 5: "1403" }, pdvObracun: "2410" },
};
const GODINA = { od: "2026-01-01", do: "2026-12-31" };
const st = (x: Partial<StavkaIzlaznog> = {}): StavkaIzlaznog => ({ naziv: "Usluga", jm: "kom", kolicina: 1000, cijena: 1_000_000, pdv: "25", ...x });

let mapa: string, ured: SqliteUred, k: Knjige, osoba: string, agent: string, tvrtkaId: string, kupac: string;
beforeEach(async () => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  [osoba, agent, tvrtkaId] = [await ured.dodajKorisnika("Ana", "osoba"), await ured.dodajKorisnika("Claude", "agent"), await ured.dodajTvrtku({ naziv: "Primjer d.o.o." })];
  await ured.dajPristup(osoba, tvrtkaId);
  await ured.dajPristup(agent, tvrtkaId, "predlaze");
  k = await ured.knjige(osoba, tvrtkaId);
  await ucitajPlan(k, gotoviPlan("poduzetnici"), false);
  await k.spremiPostavke(POSTAVKE);
  kupac = await k.dodajPartnera({ naziv: "Kupac", oib: "12345678903" });
});
afterEach(async () => {
  expect(await k.provjeri()).toEqual([]);
  await ured.zatvori();
  rmSync(mapa, { recursive: true });
});

const izdaj = (x: Partial<NoviIzlazni> = {}) => izdajRacun(k, osoba, { partnerId: kupac, datum: "2026-03-01", dospijece: "2026-03-16", stavke: [st()], ...x });
const predujam = (iznos: number, x: Partial<NoviIzlazni> = {}) => izdaj({ predujam: true, stavke: [st({ naziv: "Predujam za usluge", cijena: iznos * 100 })], ...x });
const plati = (veza: string, iznos: number, datum: string) => proknjiziUplatu(k, osoba, { partnerId: kupac, datum, isprava: "Izvod", stavke: [{ konto: "1201", veza, iznos }] });
const saldo = async () => Object.fromEntries((await k.brutoBilanca(GODINA)).filter((r) => r.saldo).map((r) => [r.konto, r.saldo]));
const krsi = (p: Promise<unknown>, tekst: string) => expect(p).rejects.toThrow(tekst);
const pdv = async (razdoblje: string) => (await pregledajPrijavu(k, razdoblje, "2026-12-31")).obrazac.neto;
const zovi = async (ime: string, u: object = {}, tko = osoba): Promise<any> => izvediRadnju(ured, (await ured.korisnici()).find((x) => x.id === tko)!, radnje.find((r) => r.ime === ime)!, { tvrtkaId, ...u });

test("predujam: PDV je sadržan u primljenom iznosu, a isporuka ga stornira i zaračuna se cijela", async () => {
  const a = await predujam(50_001, { datumIsporuke: "2026-02-27", dospijece: "2026-05-01" });
  expect(await k.racun(a.id)).toMatchObject({ predujam: true, osnovica: 40_001, pdv: 10_000, iznos: 50_001, dospijece: "2026-03-01", datumPdv: "2026-02-27", sadrzaj: { predujam: true, stavke: [{ kolicina: 1000, cijena: 4_000_100 }] } });
  expect(await saldo()).toEqual({ 1201: 50_001, 2230: -40_001, 2401: -10_000 });
  await plati("1-1-1/2026", 50_001, "2026-03-02");
  expect(await k.otvoreniPredujmovi()).toEqual([{ id: a.id, oznaka: "1-1-1", datum: "2026-03-01", partnerId: kupac, partner: "Kupac", opis: "Predujam za usluge", preostalo: 50_001 }]);

  const f = await izdaj({ datum: "2026-04-10", dospijece: "2026-04-25", stavke: [st({ kolicina: 10_000 })], predujmovi: [{ racunId: a.id }] });
  expect(f).toMatchObject({ oznaka: "3-1-1", prije: [expect.any(String)] });
  expect(await k.racun(f.prije[0]!)).toMatchObject({ oznaka: "2-1-1", ispravlja: a.id, predujam: true, osnovica: -40_001, pdv: -10_000, iznos: -50_001, datumPdv: "2026-04-10", sadrzaj: { ispravljaOznaku: "1-1-1" } });
  expect(await k.racun(f.id)).toMatchObject({ iznos: 125_000, otvoreno: 74_999 });
});

test("konačni račun: za platiti ostaje razlika, a knjige se zatvaraju", async () => {
  const a = await predujam(5_000), b = await predujam(20_000);
  await plati("1-1-1/2026", 5_000, "2026-03-02");
  await plati("2-1-1/2026", 20_000, "2026-03-02");
  const f = await izdaj({ datum: "2026-04-10", dospijece: "2026-04-25", predujmovi: [{ racunId: a.id }, { racunId: b.id, iznos: 6_500 }] });
  expect(await k.racun(f.id)).toMatchObject({
    oznaka: "5-1-1", iznos: 12_500, pdv: 2_500, otvoreno: 1_000, sadrzaj: { predujmovi: [{ id: a.id, oznaka: "1-1-1", iznos: 5_000, storno: "3-1-1" }, { id: b.id, oznaka: "2-1-1", iznos: 6_500, storno: "4-1-1" }] },
  });
  expect(await k.otvoreneStavke("2026-12-31")).toMatchObject([{ veza: "5-1-1/2026", saldo: 1_000, dospijece: "2026-04-25" }]);
  expect(await k.otvoreniPredujmovi()).toMatchObject([{ id: b.id, preostalo: 13_500 }]);
  await plati("5-1-1/2026", 1_000, "2026-04-20");
  expect(await saldo()).toEqual({ 1000: 26_000, 2230: -10_800, 2401: -2_700 - 2_500, 7510: -10_000 });
  expect([await pdv("2026-03"), await pdv("2026-04")]).toEqual([5_000, 2_500 - 2_300]);
});

test("predujam u dijelovima: PDV se na kraju poništi do zadnjeg centa", async () => {
  const a = await predujam(10_001, { stavke: [st({ pdv: "13", cijena: 1_000_100 })] });
  for (const iznos of [3_333, 3_333, undefined]) await izdaj({ datum: "2026-04-01", dospijece: "2026-04-01", predujmovi: [{ racunId: a.id, iznos }] });
  const r = (await k.racun(a.id))!;
  expect([r.ispravci.map((i) => i.iznos), await k.otvoreniPredujmovi()]).toEqual([[-3_333, -3_333, -3_335], []]);
  expect(await saldo()).not.toHaveProperty("2402");
  expect(await saldo()).not.toHaveProperty("2230");
  await krsi(izdaj({ datum: "2026-04-01", dospijece: "2026-04-01", predujmovi: [{ racunId: a.id }] }), "preostalo je 0,00");
});

test("po naplati: PDV se plaća kad je novac stigao, a isporuka ga ne udvostruči", async () => {
  await k.spremiPostavke({ ...POSTAVKE, poNaplati: true });
  const a = await predujam(5_000);
  await plati("1-1-1/2026", 5_000, "2026-03-20");
  await izdaj({ datum: "2026-04-10", dospijece: "2026-04-25", predujmovi: [{ racunId: a.id }] });
  await plati("3-1-1/2026", 7_500, "2026-05-10");
  expect([await pdv("2026-03"), await pdv("2026-04"), await pdv("2026-05"), await pdv("2026-06")]).toEqual([1_000, 0, 1_500, 0]);
});

test("što se s predujmom ne može", async () => {
  const a = await predujam(5_000), drugi = await k.dodajPartnera({ naziv: "Drugi", straniPorezniBroj: "DE123456789" }), obican = await izdaj();
  await krsi(predujam(5_000, { stavke: [st(), st()] }), "ima jednu stavku");
  await krsi(predujam(5_000, { partnerId: drugi, stavke: [st({ pdv: "eu-dobra" })] }), "ne izdaje se račun za predujam");
  await krsi(izdaj({ predujmovi: [{ racunId: a.id, iznos: 5_001 }] }), "preostalo je 50,00");
  await krsi(izdaj({ predujmovi: [{ racunId: a.id }, { racunId: a.id }] }), "naveden je dvaput");
  await krsi(izdaj({ stavke: [st({ cijena: 10_000 })], predujmovi: [{ racunId: a.id, iznos: 5_000 }] }), "ne smiju biti veći od računa");
  await krsi(izdaj({ partnerId: drugi, predujmovi: [{ racunId: a.id }] }), "ne postoji kod tog kupca");
  await krsi(izdaj({ predujmovi: [{ racunId: obican.id }] }), "ne postoji kod tog kupca");
  await krsi(izdaj({ ispravlja: a.id, stavke: [st({ kolicina: -100 })] }), "Ispravlja se račun za predujam");
  await krsi(predujam(-1_000, { ispravlja: obican.id }), "nije račun za predujam");
  await izdaj({ predujam: true, ispravlja: a.id, stavke: [st({ kolicina: -1000, cijena: 500_000 })] });
  expect(await k.otvoreniPredujmovi()).toEqual([]);
  expect(await saldo()).toEqual({ 1201: 12_500, 2401: -2_500, 7510: -10_000 });
});

test("porez na potrošnju i povratna naknada nisu ni osnovica PDV-a ni prihod", async () => {
  const pice = st({ naziv: "Pivo", kolicina: 6000, cijena: 20_000, pnp: true, povratnih: 2 }), pristojbe = { porezNaPotrosnju: 300, povratnaNaknada: 10 };
  expect(izracunajIzlazni([pice, st()], pristojbe)).toMatchObject({ osnovica: 11_200, pdv: 2_800, pnp: { postotak: 300, osnovica: 1_200, iznos: 36 }, povratnaNaknada: 120, iznos: 14_156 });
  expect(izracunajIzlazni([pice])).not.toHaveProperty("pnp");
  await krsi(izdaj({ stavke: [pice] }), "upišite stopu poreza na potrošnju");
  await k.spremiPostavke({ ...POSTAVKE, porezNaPotrosnju: 300 });
  await krsi(izdaj({ stavke: [pice] }), "upišite iznos povratne naknade");
  await k.spremiPostavke({ ...POSTAVKE, ...pristojbe });
  const { id } = await izdaj({ stavke: [pice] });
  expect(await k.racun(id)).toMatchObject({ iznos: 1_656, sadrzaj: { pnp: { iznos: 36 }, povratnaNaknada: 120 } });
  expect(await saldo()).toEqual({ 1201: 1_656, 2401: -300, 2460: -36, 2474: -120, 7510: -1_200 });
  expect(await pdv("2026-03")).toBe(300);
  await k.spremiPostavke({ ...POSTAVKE, porezNaPotrosnju: 200, povratnaNaknada: 15 });
  await izdaj({ stavke: [{ ...pice, kolicina: -6000 }], ispravlja: id });
  expect(await saldo()).toEqual({});
  await k.spremiArtikl({ naziv: "Pivo", jm: "kom", cijena: 20_000, pdv: "25", aktivan: true, zaliha: false, pnp: true, povratnih: 1 });
  expect(await k.artikli()).toMatchObject([{ pnp: true, povratnih: 1 }]);
});

test("agent: neiskorišteni predujam se spominje, a isti se predujam smije zatvoriti s više računa", async () => {
  const a = await predujam(20_000), stavke = [{ naziv: "Savjet", jm: "sat", kolicina: 1, cijena: 80, pdv: "25" }], racun = { partner: kupac, datum: "2026-04-01", dospijece: "2026-04-15", stavke };
  expect((await zovi("predujmovi_popis", {}, agent))).toMatchObject([{ id: a.id, preostalo: 20_000 }]);
  const { paketId } = await zovi("paket_otvori", { naziv: "Travanj" }, agent);
  const p = await zovi("paket_dodaj", { paketId, izlazniRacuni: [racun] }, agent);
  expect(p.pregled).toMatchObject({ greske: [], upozorenja: [{ poruka: expect.stringContaining("platio predujam 1-1-1, preostalo 200,00") }] });
  await zovi("paket_ukloni", { paketId, sve: true }, agent);
  const predujmovi = [{ racunId: a.id }];
  const q = await zovi("paket_dodaj", { paketId, izlazniRacuni: [{ ...racun, predujmovi }, { ...racun, predujmovi: [{ racunId: a.id, iznos: 50.5 }] }, { ...racun, predujam: true, stavke: [{ ...stavke[0], naziv: "Predujam", cijena: 125 }] }] }, agent);
  expect(q).toMatchObject({ iznos: 32_500, pregled: { greske: [], upozorenja: [] } });
  await zovi("paket_predaj", { paketId }, agent);
  await zovi("paket_odobri", { paketId });
  const racuni = await k.racuni("izlazni", { od: "2026-04-01", do: "2026-04-30" });
  expect(racuni.map((r) => [r.oznaka, r.iznos, r.otvoreno]).sort()).toEqual([["2-1-1", -10_000, 0], ["3-1-1", 10_000, 0], ["4-1-1", -5_050, 0], ["5-1-1", 10_000, 4_950], ["6-1-1", 12_500, 12_500]]);
  expect(await k.otvoreniPredujmovi()).toMatchObject([{ id: a.id, preostalo: 4_950 }, { oznaka: "6-1-1" }]);
});

test("izračun predujma vrijedi i dok se račun tek piše", () => {
  expect(izracunajRacun({ predujam: true, stavke: [st()] })).toMatchObject({ osnovica: 8_000, pdv: 2_000, iznos: 10_000 });
  expect(izracunajRacun({ predujam: true, stavke: [st({ pdv: "izvan" })] })).toMatchObject({ osnovica: 10_000, pdv: 0, iznos: 10_000 });
});
