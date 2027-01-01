import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { Knjige } from "../src/knjige.ts";
import { type NoviIzlazni, type Postavke, proknjiziUplatu } from "../src/racuni.ts";
import { izvediRadnju } from "../src/server/alati.ts";
import { uHrvatskoj } from "../src/server/fiskalizacija.ts";
import { redovno } from "../src/server/otprema.ts";
import { POSREDNICI } from "../src/server/posrednici/index.ts";
import { mreza, porukaIz } from "../src/server/posrednici/posrednik.ts";
import { radnje } from "../src/server/radnje.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import { procitajERacun } from "../src/uvoz/eracun.ts";

const OIB = "12345678903", KUPAC = "11111111119", TAJNA = "vrlo-tajna-lozinka";
const POSTAVKE: Postavke = {
  naziv: "Primjer d.o.o.", oib: OIB, adresa: "Ulica 1", postanskiBroj: "10000", mjesto: "Zagreb", iban: "HR1210010051863000160", uSustavuPdv: true, poNaplati: false, prostor: "1", uredaj: "1", rokPlacanja: 15,
  konta: { kupci: "1201", dobavljaci: "2200", prihod: "7510", banka: "1000", pdv: { 25: "2401", 13: "2402", 5: "2403" }, pretporez: { 25: "1401", 13: "1402", 5: "1403" }, pdvPrijenos: "2405" },
};
const danas = uHrvatskoj(new Date()).slice(0, 10), dohvati = mreza.dohvati;
let mapa: string, ured: SqliteUred, k: Knjige, osoba: string, tvrtkaId: string, kupac: string, pozivi: { url: string; tijelo: any }[], odgovori: Record<string, (t: any) => unknown>;

beforeEach(async () => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  osoba = await ured.dodajKorisnika("Ana Anić", "osoba", { korisnickoIme: "ana", lozinka: "x", administrator: true });
  await ured.izmijeniKorisnika(osoba, { ime: "Ana Anić", korisnickoIme: "ana", administrator: true, oib: OIB });
  tvrtkaId = await ured.dodajTvrtku({ naziv: "Primjer d.o.o." });
  await ured.dajPristup(osoba, tvrtkaId);
  k = await ured.knjige(osoba, tvrtkaId);
  await k.dodajKonta(["1000", "1201", "1401", "1402", "1403", "2200", "2401", "2402", "2403", "2405", "7510"].map((broj) => ({ broj, naziv: broj })));
  await k.spremiPostavke(POSTAVKE);
  kupac = await k.dodajPartnera({ naziv: "Kupac & sin d.o.o.", oib: KUPAC, adresa: "Riva 2", postanskiBroj: "21000", mjesto: "Split" });
  pozivi = [];
  odgovori = {
    queryInbox: () => [], send: () => ({ ElectronicId: 394162 }), queryOutbox: () => [], markPaid: () => ({}), reject: () => ({}),
    queryDocumentProcessStatusOutbox: () => [{ StatusId: 30, DocumentProcessStatusId: 99, OutboundFiscalizationStatus: 2 }],
  };
  mreza.dohvati = async (url, o) => {
    const tijelo = JSON.parse(o.body as string), r = odgovori[url.split("/").pop()!]!(tijelo);
    pozivi.push({ url, tijelo });
    return r instanceof Response ? r : new Response(typeof r === "string" ? r : JSON.stringify(r));
  };
});
afterEach(async () => {
  mreza.dohvati = dohvati;
  expect(await k.provjeri()).toEqual([]);
  await ured.zatvori();
  rmSync(mapa, { recursive: true });
});

const zovi = async (ime: string, u: object = {}): Promise<any> => izvediRadnju(ured, (await ured.korisnici()).find((x) => x.id === osoba)!, radnje.find((r) => r.ime === ime)!, { tvrtkaId, ...u });
const odaberi = (x = {}) => zovi("posrednik_spremi", { vrsta: "mer", okolina: "test", pristup: { korisnik: "1083", lozinka: TAJNA, program: "Aldo-001" }, ...x });
const stavka = { naziv: "Programiranje <web>", jm: "sat", kolicina: 1500, cijena: 400_000, pdv: "25" as const, kpd: "62.10.11" };
const izdaj = async (x: Partial<NoviIzlazni> = {}) => (await k.racun((await zovi("racun_izdaj", { partnerId: kupac, datum: danas, dospijece: danas, stavke: [stavka], ...x })).id))!;
const poslano = () => pozivi.filter((p) => p.url.endsWith("/send"));

test("posrednik: prijava se provjerava, a pristupni podaci se nikad ne vraćaju", async () => {
  await expect(odaberi({ pristup: { korisnik: "1" } })).rejects.toThrow("Nedostaje podatak: Lozinka za API");
  odgovori.queryInbox = () => new Response(JSON.stringify({ Username: { Value: "1083", Messages: ["Prijava nije ispravna"] } }), { status: 400 });
  await expect(odaberi()).rejects.toThrow("Posrednik nije izvršio zahtjev: 400 Prijava nije ispravna");
  expect((await zovi("posrednik_pregledaj")).odabran).toBeNull();
  odgovori.queryInbox = () => [];
  await odaberi();
  expect(pozivi.at(-1)).toMatchObject({ url: "https://demo.moj-eracun.hr/apis/v2/queryInbox", tijelo: { Username: "1083", CompanyId: OIB, SoftwareId: "Aldo-001" } });
  const vidljivo = await zovi("posrednik_pregledaj");
  expect(vidljivo.odabran).toEqual({ vrsta: "mer", okolina: "test" });
  expect(JSON.stringify(vidljivo)).not.toContain(TAJNA);
  expect(radnje.filter((r) => /^(posrednik|eracun|naplate)/.test(r.ime)).filter((r) => r.alat).map((r) => r.ime).sort()).toEqual(["eracuni_primljeni", "naplate_popis", "posrednik_pregledaj"]);
});

test("izdani račun odmah ide kupcu kao eRačun koji Aldo i sam zna pročitati", async () => {
  await odaberi();
  const r = await izdaj({ narudzba: "N-5" });
  expect(r).toMatchObject({ slanje: "poslan", eracun: { posrednik: "mer", vanjskiId: "394162", stanje: "poslan", okolina: "test" }, fiskalni: null });
  const xml = poslano()[0]!.tijelo.File;
  expect(procitajERacun(new TextEncoder().encode(xml))).toMatchObject({
    oznaka: "1-1-1", datum: danas, iznos: 7500, izdavatelj: { oib: OIB, iban: POSTAVKE.iban }, primatelj: { naziv: "Kupac & sin d.o.o.", oib: KUPAC }, porezi: [{ kategorija: "S", stopa: 25, osnovica: 6000, pdv: 1500 }], stavke: ["Programiranje <web>"],
  });
  expect(await zovi("eracun_xml", { racunId: r.id })).toEqual({ naziv: "eracun-1-1-1.xml", sadrzaj: xml });
  await zovi("eracun_posalji", { racunId: r.id });
  await redovno(ured);
  expect(poslano()).toHaveLength(1);
});

test("predujam, njegov storno i konačni račun idu kupcu svaki svojim eRačunom", async () => {
  await odaberi();
  await k.dodajKonta([{ broj: "2230", naziv: "Predujmovi kupaca" }]);
  const p = await izdaj({ predujam: true, stavke: [{ ...stavka, naziv: "Predujam", kolicina: 1000, cijena: 250_000, kpd: undefined }] });
  await proknjiziUplatu(k, osoba, { partnerId: kupac, datum: danas, isprava: "I-1", stavke: [{ konto: "1201", veza: p.veza, iznos: 2500 }] });
  const r = await izdaj({ predujmovi: [{ racunId: p.id }] }), xml = poslano().map((x) => x.tijelo.File as string);
  expect(xml.map((x) => /InvoiceTypeCode>(\d+)</.exec(x)![1])).toEqual(["386", "384", "380"]);
  expect(xml[2]).toMatch(/PrepaidAmount currencyID="EUR">25\.00<[\s\S]*PayableAmount currencyID="EUR">50\.00</);
  expect([r.sadrzaj.predujmovi![0]!.storno, r.otvoreno, (await k.racun(p.id))!.otvoreno]).toEqual(["2-1-1", 5000, 0]);
  expect((await zovi("naplate_popis", { doDatuma: danas })).map((x: any) => [x.oznaka, x.iznos])).toEqual([["1-1-1", 2500]]);
});

test("što za eRačun nedostaje javlja se prije izdavanja", async () => {
  await odaberi();
  const bez = await k.dodajPartnera({ naziv: "Bez adrese", oib: OIB });
  await expect(izdaj({ partnerId: bez, stavke: [{ ...stavka, kpd: undefined }] })).rejects.toThrow("Za eRačun nedostaje: adresa kupca, KPD za svaku stavku");
  await expect(izdaj({ datum: "2026-01-02" })).rejects.toThrow("današnji datum");
  await expect(izdaj({ stavke: [{ ...stavka, kpd: "62.10.99" }] })).rejects.toThrow("Šifra KPD 62.10.99 nije na popisu");
  expect(await k.racuni("izlazni", { od: "2026-01-01", do: "2099-12-31" })).toEqual([]);
});

test("kad veza pukne nakon slanja, kupac ne dobiva isti račun dvaput", async () => {
  await odaberi();
  odgovori.send = () => { throw new Error("ECONNRESET"); };
  const r = await izdaj();
  expect(r.eracun).toMatchObject({ stanje: "ceka", trajna: false, opis: "ECONNRESET", vanjskiId: null });
  odgovori.queryOutbox = () => [{ DocumentNr: "9-1-1", ElectronicId: 1, StatusId: 30 }, { DocumentNr: "1-1-1", ElectronicId: 77, StatusId: 30 }];
  await redovno(ured);
  expect((await k.racun(r.id))!.eracun).toMatchObject({ stanje: "poslan", vanjskiId: "77" });
  expect(poslano()).toHaveLength(0);
});

test("odbijen XML čeka osobu, a ne šalje se stalno", async () => {
  await odaberi();
  odgovori.send = () => new Response(JSON.stringify({ File: { Value: "<x/>", Messages: ["[HR-BR-37] Račun mora sadržavati oznaku operatera"] } }), { status: 400 });
  expect((await izdaj()).eracun).toMatchObject({ stanje: "ceka", trajna: true, opis: "400 [HR-BR-37] Račun mora sadržavati oznaku operatera" });
  await redovno(ured);
  expect(poslano()).toHaveLength(1);
  expect(porukaIz("<html>greška</html>")).toBe("");
});

test("stanje kod kupca: preuzet, odbijen s razlogom i neuspjela fiskalizacija", async () => {
  await odaberi();
  const stanje = async (x: object) => {
    const r = await izdaj();
    odgovori.queryDocumentProcessStatusOutbox = () => [{ StatusId: 30, DocumentProcessStatusId: 99, OutboundFiscalizationStatus: 0, ...x }];
    await zovi("eracuni_osvjezi");
    return (await k.racun(r.id))!.eracun;
  };
  expect(await stanje({ StatusId: 40 })).toMatchObject({ stanje: "preuzet" });
  expect(await stanje({ DocumentProcessStatusId: 1, RejectReason: "Kriva cijena" })).toMatchObject({ stanje: "odbijen", opis: "Kriva cijena" });
  odgovori.statusOutbox = () => [{ messages: { errorCode: "S005", errorCodeDescription: "OIB" } }];
  expect(await stanje({ OutboundFiscalizationStatus: 1 })).toMatchObject({ stanje: "neuspjelo", opis: "S005 OIB" });
  expect(await stanje({ StatusId: 70 })).toMatchObject({ stanje: "poslan", opis: expect.stringContaining("PDF") });
});

test("naplata se prijavljuje jednom, zbrojena po danu", async () => {
  await odaberi();
  const r = await izdaj(), uplata = (iznos: number) => proknjiziUplatu(k, osoba, { partnerId: kupac, datum: danas, isprava: "Izvod", stavke: [{ konto: "1201", veza: r.veza, iznos }] });
  await uplata(2000);
  await uplata(500);
  expect(await zovi("naplate_popis", { doDatuma: danas })).toEqual([{ racunId: r.id, oznaka: "1-1-1", partner: "Kupac & sin d.o.o.", datum: danas, iznos: 2500 }]);
  expect(await zovi("naplate_prijavi", { doDatuma: danas })).toEqual({ prijavljeno: 1, preskoceno: 0 });
  expect(pozivi.at(-1)!.tijelo).toMatchObject({ ElectronicId: 394162, PaymentAmount: 25, PaymentMethod: "T", PaymentDate: danas });
  await uplata(5000);
  expect(await zovi("naplate_popis", { doDatuma: danas })).toMatchObject([{ iznos: 5000 }]);
});

test("primljeni eRačuni ulaze među dokumente samo jednom, a odbijanje je konačno", async () => {
  await odaberi();
  odgovori.queryInbox = () => [{ ElectronicId: 5, DocumentNr: "77/1/1", StatusId: 30 }, { ElectronicId: 6, DocumentNr: "78", StatusId: 20 }];
  odgovori.receive = () => "<Invoice><ID>77/1/1</ID></Invoice>";
  expect(await zovi("eracuni_preuzmi")).toEqual({ novih: 1 });
  expect(await zovi("eracuni_preuzmi")).toEqual({ novih: 0 });
  const [e] = await zovi("eracuni_primljeni");
  expect(await k.dokumenti()).toMatchObject([{ id: e.dokumentId, vrsta: "eracun" }]);
  await zovi("eracun_odbij", { dokumentId: e.dokumentId, vrsta: "U", razlog: "Krivi PDV" });
  expect(pozivi.at(-1)!.tijelo).toMatchObject({ ElectronicId: 5, RejectionReasonType: "U", RejectionReasonDescription: "Krivi PDV" });
  await expect(zovi("eracun_odbij", { dokumentId: e.dokumentId, vrsta: "U", razlog: "Opet" })).rejects.toThrow("već odbijen");
});

test("svaki posrednik ima https adrese i jedinstvena polja", () => {
  for (const p of Object.values(POSREDNICI)) {
    expect(Object.values(p.adrese).every((a) => a.startsWith("https://"))).toBe(true);
    expect(new Set(p.polja.map((x) => x.ime)).size).toBe(p.polja.length);
  }
});
