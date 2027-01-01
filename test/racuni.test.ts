import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { Knjige, Pravilo } from "../src/knjige.ts";
import { napuniProbu } from "../src/proba.ts";
import { izdajRacun, izracunajIzlazni, izracunajUlazni, napomenePdv, type NoviIzlazni, type NoviUlazni, type Postavke, proknjiziUplatu, type StavkaIzlaznog, zaprimiRacun } from "../src/racuni.ts";
import { alatiZa, izvediRadnju } from "../src/server/alati.ts";
import { radnje } from "../src/server/radnje.ts";
import { ispraviIznose, ispraviTemeljnicu, proknjiziRucno, razlikeOtvorenih, zaprekaIznosa } from "../src/saldakonti.ts";
import { racuniBezRobe, stanjeZaliha } from "../src/roba.ts";
import { otvoriBazu } from "../src/sqlite/baza.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import { naPostgresu } from "./postgres.ts";

const st = (x: Partial<StavkaIzlaznog> = {}): StavkaIzlaznog => ({ naziv: "Usluga", jm: "kom", kolicina: 1000, cijena: 1_000_000, pdv: "25", ...x });
const POSTAVKE: Postavke = {
  naziv: "Primjer d.o.o.", oib: "12345678903", adresa: "Ulica 1", postanskiBroj: "10000", mjesto: "Zagreb", iban: "HR1210010051863000160",
  uSustavuPdv: true, poNaplati: false, prostor: "1", uredaj: "1", rokPlacanja: 15,
  konta: { kupci: "1201", dobavljaci: "2200", prihod: "7510", banka: "1000", pdv: { 25: "2401", 13: "2402", 5: "2403" }, pretporez: { 25: "1401", 13: "1402", 5: "1403" }, pdvPrijenos: "2405", pretporezPrijenos: "1405" },
};
const GODINA = { od: "2026-01-01", do: "2026-12-31" };

let mapa: string, ured: SqliteUred, k: Knjige, osoba: string, agent: string, tvrtka: string, kupac: string, dobavljac: string;
beforeEach(async () => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  [osoba, agent, tvrtka] = [await ured.dodajKorisnika("Ana", "osoba"), await ured.dodajKorisnika("Claude", "agent"), await ured.dodajTvrtku({ naziv: "Primjer d.o.o." })];
  await ured.dajPristup(osoba, tvrtka);
  await ured.dajPristup(agent, tvrtka, "predlaze");
  k = await ured.knjige(osoba, tvrtka);
  await k.dodajKonta(["1000", "1201", "1401", "1402", "1403", "1405", "2200", "2401", "2402", "2403", "2405", "4100", "7510"].map((broj) => ({ broj, naziv: `Konto ${broj}` })));
  await k.spremiPostavke(POSTAVKE);
  kupac = await k.dodajPartnera({ naziv: "Kupac", oib: "12345678903" });
  dobavljac = await k.dodajPartnera({ naziv: "Dobavljač" });
});
afterEach(async () => {
  expect(await k.provjeri()).toEqual([]);
  await ured.zatvori();
  rmSync(mapa, { recursive: true });
});

const izdaj = (x: Partial<NoviIzlazni> = {}) => izdajRacun(k, osoba, { partnerId: kupac, datum: "2026-03-01", dospijece: "2026-03-16", stavke: [st()], ...x });
const zaprimi = (x: Partial<NoviUlazni> = {}) => zaprimiRacun(k, osoba, {
  partnerId: dobavljac, oznaka: "55", datum: "2026-03-02", datumKnjizenja: "2026-03-05", dospijece: "2026-03-20",
  stavke: [{ opis: "Internet", konto: "4100", osnovica: 10000, pdv: "25", pdvIznos: 2500, odbitakPosto: 100 }], ...x,
});
const krsi = (p: Promise<unknown>, code: Pravilo, tekst = "") => expect(p).rejects.toMatchObject({ code, message: expect.stringContaining(tekst) });
const saldo = async () => Object.fromEntries((await k.brutoBilanca(GODINA)).map((r) => [r.konto, r.saldo]));

test("iznosi: količina, cijena na četiri decimale, popust i PDV na zbroj iste stope", () => {
  expect(izracunajIzlazni([st({ kolicina: 1500, cijena: 125_000 })])).toMatchObject({ stavke: [1875], pdv: 469, iznos: 2344 });
  expect(izracunajIzlazni([st({ popust: 1000 }), st({ pdv: "5" })])).toMatchObject({ osnovica: 19000, pdv: 2750, iznos: 21750 });
  expect(izracunajIzlazni([1, 2, 3].map(() => st({ cijena: 1000 })))).toMatchObject({ osnovica: 30, pdv: 8 });
  expect(izracunajIzlazni([st({ kolicina: -1000 })]).iznos).toBe(-12500);
  expect(izracunajUlazni([{ opis: "", konto: "4100", osnovica: 10000, pdv: "eu-usluge", pdvIznos: 0, odbitakPosto: 100 }])).toMatchObject({ pdv: 0, iznos: 10000, porezi: [{ pdv: 2500, odbitak: 2500 }] });
  expect(napomenePdv([st(), st({ pdv: "izvoz" }), st({ pdv: "izvoz" })], true)).toHaveLength(2);
});

test("izdani račun dobiva broj, knjiži se i više se ne mijenja", async () => {
  expect(await izdaj()).toMatchObject({ oznaka: "1-1-1" });
  await krsi(izdaj({ datum: "2026-02-28" }), "KN006");
  const { id, oznaka } = await izdaj({ stavke: [st({ pdv: "13" })] });
  expect(oznaka).toBe("2-1-1");
  expect(await saldo()).toEqual({ 1201: 23800, 2401: -2500, 2402: -1300, 7510: -20000 });
  expect(await k.racun(id)).toMatchObject({ iznos: 11300, otvoreno: 11300, operater: "Ana", sadrzaj: { partner: { naziv: "Kupac" }, izdavatelj: { oib: POSTAVKE.oib } } });
  expect((await izdaj({ datum: "2027-01-02", dospijece: "2027-01-10" })).oznaka).toBe("1-1-1");
  const { temeljnicaId } = (await k.racun(id))!;
  await krsi(k.storniraj({ temeljnicaId, datum: "2026-03-05", razlog: "Greška", odobrioId: osoba }), "KN005");
});

test("prelazak iz drugog programa nastavlja broj računa", async () => {
  await k.spremiPostavke({ ...POSTAVKE, prviBroj: { godina: 2026, broj: 58 } });
  expect((await izdaj()).oznaka).toBe("58-1-1");
  expect((await izdaj()).oznaka).toBe("59-1-1");
});

test("ispravak smanjuje otvoreni iznos, ali ne ispod nule", async () => {
  const { id } = await izdaj();
  await krsi(izdaj({ stavke: [st({ kolicina: -1000 })] }), "KN004");
  await krsi(izdaj({ stavke: [st({ kolicina: -2000 })], ispravlja: id }), "KN005");
  await izdaj({ stavke: [st({ kolicina: -400 })], ispravlja: id });
  expect(await k.racun(id)).toMatchObject({ otvoreno: 7500, ispravci: [{ oznaka: "2-1-1", iznos: -5000 }] });
  await krsi(izdaj({ stavke: [st({ kolicina: -700 })], ispravlja: id }), "KN005");
});

test("PDV status određuje što smije na račun", async () => {
  await krsi(izdaj({ stavke: [st({ pdv: "izvan" })] }), "KN004");
  await krsi(izdaj({ stavke: [st({ pdv: "oslobodeno" })] }), "KN004");
  await krsi(izdaj({ stavke: [st({ pdv: "eu-usluge" })] }), "KN004");
  await k.spremiPostavke({ ...POSTAVKE, uSustavuPdv: false });
  await krsi(izdaj(), "KN004");
  await krsi(zaprimi(), "KN004");
  await izdaj({ stavke: [st({ pdv: "izvan" })] });
  await zaprimi({ stavke: [{ opis: "Internet", konto: "4100", osnovica: 10000, pdv: "25", pdvIznos: 2500, odbitakPosto: 0 }] });
  expect(await saldo()).toEqual({ 1201: 10000, 2200: -12500, 4100: 12500, 7510: -10000 });
});

test("ulazni račun: djelomičan odbitak, prijenos porezne obveze i dvostruki upis", async () => {
  await zaprimi({ stavke: [{ opis: "Auto", konto: "4100", osnovica: 10000, pdv: "25", pdvIznos: 2500, odbitakPosto: 50 }] });
  await krsi(zaprimi(), "KN008");
  await krsi(zaprimi({ oznaka: "56", stavke: [{ opis: "Krivo", konto: "4100", osnovica: 10000, pdv: "13", pdvIznos: 2500, odbitakPosto: 100 }] }), "KN004");
  await zaprimi({ oznaka: "57", stavke: [{ opis: "Oglasi", konto: "4100", osnovica: 4000, pdv: "eu-usluge", pdvIznos: 0, odbitakPosto: 100 }] });
  expect(await saldo()).toEqual({ 1401: 1250, 1405: 1000, 2200: -16500, 2405: -1000, 4100: 15250 });
  const [r] = await k.racuni("ulazni", GODINA), { temeljnicaId } = (await k.racun(r!.id))!;
  await k.storniraj({ temeljnicaId, datum: "2026-03-06", razlog: "Krivo", odobrioId: osoba });
  await zaprimi({ oznaka: r!.oznaka });
});

test("uplata zatvara račune i ne prelazi otvoreni iznos", async () => {
  await izdaj();
  await zaprimi();
  const uplata = (iznos: number, partnerId = kupac, konto = "1201", veza = "1-1-1/2026") => proknjiziUplatu(k, osoba, { partnerId, datum: "2026-03-10", isprava: "Izvod 5", stavke: [{ konto, veza, iznos }] });
  await krsi(uplata(12501), "KN004");
  await krsi(uplata(-100), "KN004");
  await uplata(12000);
  expect(await k.otvoreneStavke("2026-12-31")).toMatchObject([{ saldo: 500, dospijece: "2026-03-16" }, { saldo: -12500 }]);
  await uplata(500);
  await uplata(-12500, dobavljac, "2200", "55/2026");
  expect(await k.otvoreneStavke("2026-12-31")).toEqual([]);
  expect((await k.karticaPartnera(GODINA, kupac)).redovi.map((r) => r.saldo)).toEqual([12500, 500, 0]);
});

test("agent priprema račune u eurima, a izdaje ih tek odobrenje osobe", async () => {
  const korisnik = (id: string, vrsta: "osoba" | "agent") => ({ id, ime: "", vrsta, administrator: false }) as any;
  const alati = alatiZa(ured, korisnik(agent, "agent")), zovi = (ime: string, u: object): Promise<any> => alati.pozovi(ime, { tvrtkaId: tvrtka, ...u });
  const { paketId } = await zovi("paket_otvori", { naziv: "Ožujak" });
  const ulazni = { partner: "T1", oznaka: "77", datum: "2026-03-02", datumKnjizenja: "2026-03-02", dospijece: "2026-03-20", stavke: [{ opis: "Telefon", konto: "4100", osnovica: 100.5, pdv: "25", pdvIznos: 25.13, odbitakPosto: 100 }] };
  const izlazni = { partner: "12345678903", datum: "2026-03-01", dospijece: "2026-03-16", stavke: [{ naziv: "Savjet", jm: "sat", kolicina: 1.5, cijena: 40.25, pdv: "25" }] };
  const p = await zovi("paket_dodaj", { paketId, partneri: [{ oznaka: "T1", naziv: "Telekom" }], ulazniRacuni: [ulazni, ulazni, { ...ulazni, oznaka: "78", stavke: [{ ...ulazni.stavke[0], konto: "4999" }] }], izlazniRacuni: [izlazni] });
  expect(p.pregled).toMatchObject({ racuna: 4, greske: [{ rb: 3, poruka: expect.stringContaining("već je upisan") }, { rb: 4, poruka: expect.stringContaining("4999") }] });
  await zovi("paket_ukloni", { paketId, rb: [3, 4] });
  await zovi("paket_predaj", { paketId });
  expect(await k.racuni("izlazni", GODINA)).toEqual([]);
  await expect(zovi("racun_izdaj", {})).rejects.toThrow("paket_dodaj");
  await izvediRadnju(ured, korisnik(osoba, "osoba"), radnje.find((r) => r.ime === "paket_odobri")!, { tvrtkaId: tvrtka, paketId });
  expect(await zovi("racuni_popis", { ...GODINA, smjer: "izlazni" })).toMatchObject([{ oznaka: "1-1-1", osnovica: 60.38, iznos: 75.48, otvoreno: 75.48 }]);
  const [u] = await zovi("racuni_popis", { ...GODINA, smjer: "ulazni" });
  expect(await zovi("racun_pregledaj", { racunId: u.id })).toMatchObject({ partner: "Telekom", iznos: 125.63, sadrzaj: { stavke: [{ osnovica: 100.5, odbitakPosto: 100 }] } });
  expect((await k.temeljnice(GODINA, { preskoci: 0, koliko: 1 })).temeljnice[0]).toMatchObject({ predlozio: "Claude", odobrio: "Ana" });
});

test("podaci za probu daju ispravne knjige s otvorenim računima", async () => {
  const t = await ured.dodajTvrtku({ naziv: "Proba" });
  await ured.dajPristup(osoba, t);
  const p = await ured.knjige(osoba, t);
  await napuniProbu(p, osoba, "Proba", "2026-12-22");
  expect(await p.provjeri()).toEqual([]);
  expect((await p.otvoreneStavke("2026-12-22")).map((o) => o.veza).sort()).toEqual(["11-1-1/2026", "12-1-1/2026", "13-1-1/2026", "14-1-1/2026", "TI-77/2026"]);
  expect((await stanjeZaliha(p, "2026-12-22")).upozorenja).toEqual([]);
  expect((await racuniBezRobe(p)).map((r) => r.oznaka)).toEqual(["14-1-1"]);
});

test("ručna temeljnica s partnerom ulazi u otvorene stavke i zatvara račun", async () => {
  const rucno = (stavke: Parameters<typeof proknjiziRucno>[1]["stavke"], isprava = "P-1") => proknjiziRucno(k, { datum: "2026-04-01", opis: "Ručno", isprava, predlozioId: osoba, odobrioId: osoba, stavke });
  const otvoreno = async () => (await k.otvoreneStavke("2026-12-31")).map((o) => [o.konto, o.partner, o.veza, o.dospijece, o.saldo]);
  const { oznaka } = await izdaj(), veza = (await k.otvoreneStavke("2026-12-31"))[0]!.veza;
  expect(oznaka).toBe("1-1-1");
  await rucno([{ konto: "2200", potrazuje: 20_000, partnerId: dobavljac, veza: "D-5", datumRacuna: "2026-03-20", dospijece: "2026-04-20" }, { konto: "1201", potrazuje: 12_500, partnerId: kupac, veza }, { konto: "4100", duguje: 32_500 }]);
  expect(await otvoreno()).toEqual([["2200", "Dobavljač", "D-5", "2026-04-20", -20_000]]);
  expect((await k.karticaPartnera(GODINA, kupac)).redovi.at(-1)).toMatchObject({ saldo: 0, veza });
  await rucno([{ konto: "1201", potrazuje: 500, partnerId: kupac }, { konto: "4100", duguje: 500, partnerId: kupac }], "P-2");
  expect(await otvoreno()).toContainEqual(["1201", "Kupac", "Bez računa, P-2", null, -500]);
  const t = (await k.temeljnice(GODINA, { preskoci: 0, koliko: 1 })).temeljnice[0]!;
  expect(t.stavke).toEqual([{ konto: "1201", duguje: 0, potrazuje: 500, razlog: null, partnerId: kupac, partner: "Kupac", veza: "Bez računa, P-2" }, { konto: "4100", duguje: 500, potrazuje: 0, razlog: null, partnerId: kupac, partner: "Kupac" }]);
  await expect(rucno([{ konto: "1201", duguje: 1, veza: "X" }, { konto: "1000", potrazuje: 1 }])).rejects.toThrow("nedostaje partner");
  await expect(rucno([{ konto: "1201", duguje: 1, partnerId: osoba }, { konto: "1000", potrazuje: 1 }])).rejects.toThrow("Partner ne postoji");
  expect(await razlikeOtvorenih(k, "2026-12-31")).toEqual([]);
});

test("knjiženje bez partnera javlja se kao razlika dok se ne prenese ili stornira", async () => {
  const rucno = (stavke: Parameters<typeof proknjiziRucno>[1]["stavke"], datum = "2026-04-01") => proknjiziRucno(k, { datum, opis: "Ručno", isprava: "R", predlozioId: osoba, odobrioId: osoba, stavke });
  const razlike = async (dan = "2026-12-31") => (await razlikeOtvorenih(k, dan)).map((r) => [r.konto, r.saldo, r.otvoreno, r.koliko]);
  await izdaj();
  await k.dodajKonta([{ broj: "1210", naziv: "Kupci u inozemstvu" }, { broj: "1290", naziv: "Ispravak vrijednosti" }]);
  const prvo = await rucno([{ konto: "1201", duguje: 700 }, { konto: "1000", potrazuje: 700 }]);
  await rucno([{ konto: "2200", potrazuje: 300 }, { konto: "1000", duguje: 300 }], "2026-05-01");
  await rucno([{ konto: "1290", potrazuje: 90 }, { konto: "4100", duguje: 90 }]);
  expect(await razlike()).toEqual([["1201", 13_200, 12_500, 1], ["2200", -300, 0, 1]]);
  expect(await razlike("2026-04-30")).toEqual([["1201", 13_200, 12_500, 1]]);
  await rucno([{ konto: "1201", duguje: 700, partnerId: kupac, veza: "Staro 1" }, { konto: "1201", potrazuje: 700 }]);
  expect(await razlike()).toEqual([["2200", -300, 0, 1]]);
  expect((await k.otvoreneStavke("2026-12-31")).map((o) => o.saldo)).toEqual([12_500, 700]);
  const drugo = (await razlikeOtvorenih(k, "2026-12-31"))[0]!.stavke[0]!;
  await k.storniraj({ temeljnicaId: drugo.temeljnicaId, datum: "2026-06-01", razlog: "Bez partnera", odobrioId: osoba });
  expect(await razlike()).toEqual([]);
  expect(await razlike("2026-05-15")).toEqual([["2200", -300, 0, 1]]);
  await rucno([{ konto: "1210", duguje: 100, partnerId: kupac, veza: null }, { konto: "1210", duguje: 50, partnerId: kupac, veza: "I-1" }, { konto: "1000", potrazuje: 150 }]);
  expect(await razlike()).toEqual([["1210", 150, 50, 1]]);
  expect(prvo.broj).toBeGreaterThan(0);
  const alat = async (ime: string, ulaz: object) => alatiZa(ured, { id: agent, ime: "Claude", vrsta: "agent" } as never).pozovi(ime, { tvrtkaId: tvrtka, ...ulaz });
  const odgovor = JSON.stringify(await alat("otvorene_razlike", { naDan: "2026-12-31" }));
  expect(odgovor).toMatch(/koliko[^0-9]+1\b/);
  expect(JSON.stringify(await alat("temeljnice_popis", GODINA))).toMatch(/brojTemeljnica[^0-9]+7\b/);
});

test("ispravak ručne temeljnice knjiži ispravnu i stornira pogrešnu, ili ne radi ništa", async () => {
  await k.dodajKonta([{ broj: "1290", naziv: "Ispravak vrijednosti" }]);
  const { id: dokumentId } = await k.dodajDokument("I-1.txt", new TextEncoder().encode("I-1"), osoba);
  const n = { datum: "2026-04-01", opis: "Ručno", isprava: "I-1", predlozioId: osoba, odobrioId: osoba };
  const stara = await proknjiziRucno(k, { ...n, dokumentId, stavke: [{ konto: "1201", duguje: 700, partnerId: kupac, veza: "Staro 1", datumRacuna: "2026-03-01", dospijece: "2026-03-31" }, { konto: "1000", potrazuje: 700 }] });
  expect(await k.temeljnica(stara.id)).toMatchObject({ nastala: null, stavke: [{ datumRacuna: "2026-03-01", dospijece: "2026-03-31" }, {}] });
  const stavke = [{ konto: "1201", duguje: 900, partnerId: kupac, veza: "Staro 1", datumRacuna: "2026-03-01", dospijece: "2026-03-31" }, { konto: "1000", potrazuje: 900 }];
  const koliko = async () => (await k.temeljnice(GODINA, { preskoci: 0, koliko: 50 })).brojTemeljnica, prije = await koliko();
  await krsi(ispraviTemeljnicu(k, stara.id, "Krivo", { ...n, stavke: [stavke[0]!, { konto: "1000", potrazuje: 800 }] }), "KN004");
  await krsi(ispraviTemeljnicu(k, stara.id, "Krivo", { ...n, stavke: [stavke[0]!, { konto: "9999", potrazuje: 900 }] }), "KN007");
  expect([await koliko(), (await k.temeljnica(stara.id))!.storniranaS]).toEqual([prije, null]);

  const nova = await ispraviTemeljnicu(k, stara.id, "Krivi iznos", { ...n, datum: "2026-04-02", stavke });
  expect(await k.temeljnica(nova.id)).toMatchObject({ datum: "2026-04-02", dokumentId, storno: false, storniranaS: null });
  const storno = (await k.temeljnice(GODINA, { preskoci: 0, koliko: 50 })).temeljnice.find((t) => t.storno)!;
  expect(storno).toMatchObject({ datum: "2026-04-01", opis: `Storno ${stara.broj}/2026: Krivi iznos, ispravna je ${nova.broj}/2026` });
  expect((await k.otvoreneStavke("2026-12-31")).filter((o) => o.veza === "Staro 1")).toMatchObject([{ saldo: 900, dospijece: "2026-03-31" }]);
  await krsi(ispraviTemeljnicu(k, stara.id, "x", { ...n, stavke }), "KN005", "već stornirana");
  await krsi(ispraviTemeljnicu(k, storno.id, "x", { ...n, stavke }), "KN005", "Storno");

  await k.zakljuci("2026-05-31", osoba);
  await krsi(ispraviTemeljnicu(k, nova.id, "x", { ...n, stavke }), "KN001");
  await ispraviTemeljnicu(k, nova.id, "Ipak krivo", { ...n, datum: "2026-06-10", stavke });
  expect((await k.temeljnice({ od: "2026-06-01", do: "2026-06-30" }, { preskoci: 0, koliko: 9 })).temeljnice.map((t) => t.datum)).toEqual(["2026-06-10", "2026-06-10"]);
});

test("samo iznosi ispravljaju se u tekućoj godini, ako ništa drugo nije promijenjeno", async () => {
  const n = { datum: "2026-04-01", opis: "Ručno", isprava: "I-1", predlozioId: osoba, odobrioId: osoba }, veza = "Bez računa, I-1";
  const t = await proknjiziRucno(k, { ...n, stavke: [{ konto: "1201", duguje: 700, partnerId: kupac }, { konto: "1000", potrazuje: 700 }] });
  const s = (c: number, x: object = {}) => ({ ...n, stavke: [{ konto: "1201", duguje: c, partnerId: kupac, veza, ...x }, { konto: "1000", potrazuje: c }] });
  await krsi(ispraviIznose(k, t.id, "x", s(900), "2027-01-02"), "KN005", "tekućoj godini");
  await krsi(ispraviIznose(k, t.id, "x", { ...s(900), opis: "Drugo" }, "2026-12-01"), "KN004", "više od iznosa");
  await krsi(ispraviIznose(k, t.id, "x", { ...s(900), datumDokumenta: "2026-01-02" }, "2026-12-01"), "KN004", "više od iznosa");
  await krsi(ispraviIznose(k, t.id, "x", s(900, { partnerId: dobavljac }), "2026-12-01"), "KN004", "više od iznosa");
  await krsi(ispraviIznose(k, t.id, "x", { ...s(900), stavke: s(900).stavke.slice(0, 1) }, "2026-12-01"), "KN004", "više od iznosa");
  expect(await ispraviIznose(k, t.id, "Krivi iznos", s(900), "2026-12-01")).toEqual(t);
  expect((await k.otvoreneStavke("2026-12-31")).filter((o) => o.veza === veza)).toMatchObject([{ saldo: 900 }]);
  await k.zakljuci("2026-05-31", osoba);
  await krsi(ispraviIznose(k, t.id, "x", s(950), "2026-12-01"), "KN005", "zaključeno");
});

test("iznosi iz zaključene prijave PDV-a ispravljaju se stornom", async () => {
  const knjizi = async (datum: string, konto: string) => (await k.temeljnica((await proknjiziRucno(k, { datum, opis: "Uvoz", isprava: "U-1", predlozioId: osoba, odobrioId: osoba, stavke: [{ konto, duguje: 700 }, { konto: "1000", potrazuje: 700 }] })).id))!;
  await izdaj();
  const [porez, trosak, kasnije] = [await knjizi("2026-03-10", "1401"), await knjizi("2026-03-10", "4100"), await knjizi("2026-04-10", "1401")], zapreka = (t: typeof porez) => zaprekaIznosa(k, t, "2026-12-01");
  expect(await zapreka(porez)).toBeNull();
  await k.zakljuciPdvPrijavu({ oznaka: "2026-03", od: "2026-03-01", do: "2026-03-31", verzija: 1, odobrioId: osoba, datumKnjizenja: "2026-03-31", opis: "PDV", stavke: [], podaci: {} } as never);
  expect([await zapreka(porez), await zapreka(trosak), await zapreka(kasnije)]).toEqual(["Iznosi su već u zaključenoj prijavi PDV-a za 2026-03", null, null]);
  await k.spremiPreneseno("Stari", [{ vrsta: "pdv", godina: 2026, podaci: { od: "2026-04-01", do: "2026-04-30", redci: [], prije: 0 } }]);
  expect(await zapreka(kasnije)).toContain("2026-04");
});

test("plaćanje računa po naplati ne mijenja se nakon zaključene prijave", async () => {
  await k.spremiPostavke({ ...POSTAVKE, poNaplati: true });
  const { id } = await izdaj(), { veza } = (await k.racun(id))!;
  const uplata = await proknjiziRucno(k, { datum: "2026-03-10", opis: "Uplata", isprava: "U", predlozioId: osoba, odobrioId: osoba, stavke: [{ konto: "1000", duguje: 700 }, { konto: "1201", potrazuje: 700, partnerId: kupac, veza }] });
  await k.zakljuciPdvPrijavu({ oznaka: "2026-04", od: "2026-04-01", do: "2026-04-30", verzija: 1, odobrioId: osoba, datumKnjizenja: "2026-04-30", opis: "PDV", stavke: [], podaci: {} } as never);
  expect(await zaprekaIznosa(k, (await k.temeljnica(uplata.id))!, "2026-12-01")).toContain("2026-04");
});

test("temeljnica računa ispravlja se na računu", async () => {
  await izdaj();
  const t = (await k.temeljnice(GODINA, { preskoci: 0, koliko: 9 })).temeljnice[0]!;
  expect(t.nastala).toEqual({ ekran: "izlazni", id: (await k.racuni("izlazni", GODINA))[0]!.id });
  await krsi(ispraviTemeljnicu(k, t.id, "x", { datum: t.datum, opis: "x", isprava: "x", predlozioId: osoba, odobrioId: osoba, stavke: [{ konto: "1201", duguje: 1 }, { konto: "1000", potrazuje: 1 }] }), "KN005", "drugom ekranu");
});

test.skipIf(naPostgresu)("računi imaju svoj datum dokumenta i kad su upisani prije nego što ga je temeljnica dobila", async () => {
  const id = (await k.racun((await zaprimi()).id))!.temeljnicaId, rucna = await k.proknjizi({ datum: "2026-03-01", opis: "Naknada", isprava: "1", predlozioId: osoba, odobrioId: osoba, stavke: [{ konto: "4100", duguje: 1 }, { konto: "1000", potrazuje: 1 }] });
  expect(await k.temeljnica(id)).toMatchObject({ datum: "2026-03-05", datumDokumenta: "2026-03-02" });
  await ured.zatvori();
  const put = join(mapa, "tvrtke", readdirSync(join(mapa, "tvrtke"))[0]!, "knjige.sqlite"), prije = otvoriBazu(put, "tvrtka");
  prije.exec("alter table temeljnica drop column datum_dokumenta");
  prije.exec(readFileSync("src/sqlite/migrations/tvrtka/033_datum_dokumenta.sql", "utf8"));
  prije.close();
  ured = new SqliteUred(mapa);
  k = await ured.knjige(osoba, tvrtka);
  expect(await k.temeljnica(id)).toMatchObject({ datum: "2026-03-05", datumDokumenta: "2026-03-02" });
  expect((await k.temeljnica(rucna.id))!.datumDokumenta).toBeNull();
  const storno = await k.storniraj({ temeljnicaId: id, datum: "2026-04-01", razlog: "Pogreška", odobrioId: osoba });
  expect((await k.temeljnica(storno.id))!.datumDokumenta).toBe("2026-03-02");
});
