import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { validateXML } from "xmllint-wasm";
import { type Joppd, joppdTekst, joppdXml } from "../src/joppd.ts";
import type { Knjige } from "../src/knjige.ts";
import { joppdPrimitaka, primiciGodine, type Primitak } from "../src/primici.ts";
import { rokovi } from "../src/rokovi.ts";
import { alatiZa } from "../src/server/alati.ts";
import { radnjePlatformi } from "../src/server/radnjePlatformi.ts";
import { hnb } from "../src/server/tecajevi/hnb.ts";
import { mreza } from "../src/server/tecajevi/izvor.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import { izracunajGodinu, type OsobniPodaci, provjeriUlaganje, type Ulaganje } from "../src/ulaganja.ts";
import { imovina } from "../src/uvoz/platforme/kraken.ts";
import { procitajIzvodPlatforme, uskladiSaKnjigama } from "../src/uvoz/platforme/index.ts";
import { broj, trenutak } from "../src/uvoz/platforme/platforma.ts";

const citaj = (t: string, naziv = "izvod.csv") => procitajIzvodPlatforme(naziv, Buffer.from(t));
const osoba: OsobniPodaci = { ime: "Žana", prezime: "Čačić", oib: "12345678903", opcina: "01333", ulica: "Ulica", kucniBroj: "1", mjesto: "Zagreb", email: "z@example.com" };

const T212 = `Action,Time (UTC),ISIN,Ticker,Name,No. of shares,Price / share,Currency (Price / share),Exchange rate,Total,Currency (Total),Withholding tax,Currency (Withholding tax),ID,Currency conversion fee,Currency (Currency conversion fee)
Deposit,2025-01-01 10:00:00,,,,,,,,1000.00,EUR,,,D1,,
Market buy,2025-01-02 14:30:00.123,US0000000010,ACMQ,"Acme, Inc.",2.5000000000,100.00,USD,1.10,227.61,EUR,,,EOF1,0.34,EUR
Limit sell,2025-12-31 23:30:00,US0000000010,ACMQ,"Acme, Inc.",1.0000000000,120.00,USD,1.20,99.85,EUR,,,EOF2,0.15,EUR
Dividend (Dividend),2025-06-01 08:00:00,US0000000010,ACMQ,"Acme, Inc.",2.5000000000,0.85,USD,Not available,1.70,EUR,0.375,USD,,,
Interest on cash,2025-06-02 02:00:00,,,,,,,,0.42,EUR,,,I1,,
Stock split close,2025-07-01 08:00:00,US0000000010,ACMQ,"Acme, Inc.",2.5000000000,0,USD,,0.00,EUR,,,S1,,
Stock split open,2025-07-01 08:00:00,US0000000010,ACMQ,"Acme, Inc.",10.0000000000,0,USD,,0.00,EUR,,,S2,,
Spin off,2025-08-01 08:00:00,US0000000028,SPUN,Spun Inc.,1,0,USD,,0.00,EUR,,,X1,,
Nešto novo,2025-08-02 08:00:00,,,,,,,,5.00,EUR,,,X2,,
`;
test("Trading 212: iznos s računa, porez zadržan vani i dan po hrvatskom vremenu", async () => {
  const p = await citaj(T212);
  expect(p.platforma).toBe("trading212");
  expect(p.poslovi).toMatchObject([
    { datum: "2025-01-02", vrsta: "kupnja", oznaka: "US0000000010", simbol: "ACMQ", naziv: "Acme, Inc.", komada: 2.5e8, valuta: "EUR", iznos: 22_727, trosak: 34, referenca: "t212:EOF1" },
    { datum: "2026-01-01", vrsta: "prodaja", komada: 1e8, iznos: 10_000, trosak: 15 }, { vrsta: "podjela", komada: 7.5e8, iznos: 0, provjeri: "podjela" }]);
  expect(p.primici).toMatchObject([{ datum: "2025-06-01", vrsta: "dividenda", drzava: "US", primljeno: 170, porezVan: 30 }, { vrsta: "kamata", primljeno: 42, porezVan: 0 }]);
  expect(p.rucno.map((r) => [r.redak, r.razlog])).toEqual([[9, "dogadaj"], [10, "nepoznato"]]);
  expect(p.bezUcinka).toBe(1);
});

test("Trade Republic: naknada i porez su zasebno, kamata na obveznicu je izuzeta", async () => {
  const h = "datetime,date,account_type,category,type,asset_class,name,symbol,shares,price,amount,fee,tax,currency,original_amount,original_currency,fx_rate,description,transaction_id,counterparty_name,counterparty_iban,payment_reference,mcc_code";
  const r = (d: string, vrsta: string, klasa: string, naziv: string, simbol: string, komada: string, iznos: string, fee: string, tax: string, id: string) => `"${d}","${d.slice(0, 10)}","DEFAULT","X","${vrsta}","${klasa}","${naziv}","${simbol}","${komada}","","${iznos}","${fee}","${tax}","EUR","","","","","${id}","","","",""`;
  const p = await citaj([h, r("2025-03-01T10:00:00.000Z", "BUY", "FUND", "Fond", "IE0000000017", "2", "-200.00", "-1.00", "", "a"), r("2025-04-01T10:00:00.000Z", "SELL", "FUND", "Fond", "IE0000000017", "-1", "120.00", "-1.00", "", "b"),
    r("2025-05-01T10:00:00.000Z", "DIVIDEND", "STOCK", "Acme", "US0000000010", "2", "10.00", "", "-1.50", "c"), r("2025-05-02T10:00:00.000Z", "INTEREST_PAYMENT", "", "", "", "", "3.21", "", "", "d"), r("2025-05-03T10:00:00.000Z", "INTEREST_PAYMENT", "BOND", "Obveznica", "XS0000000018", "", "5.00", "", "", "e"),
    r("2025-05-04T10:00:00.000Z", "BUY", "CRYPTO", "Bitcoin", "XF000BTC0017", "0.001", "-50.00", "-1.00", "", "f"), r("2025-05-05T10:00:00.000Z", "CARD_TRANSACTION", "", "", "", "", "-9.00", "", "", "g"), r("2025-05-06T10:00:00.000Z", "INTEREST_PAYMENT", "", "", "", "", "-0.10", "", "", "h")].join("\n"));
  expect(p.poslovi).toMatchObject([{ vrsta: "kupnja", komada: 2e8, iznos: 20_000, trosak: 100 }, { vrsta: "prodaja", komada: 1e8, iznos: 12_000, trosak: 100 }, { vrsta: "kupnja", oznaka: "BTC", kripto: true, komada: 100_000 }]);
  expect(p.primici).toMatchObject([{ vrsta: "dividenda", drzava: "US", primljeno: 850, porezVan: 150 }, { vrsta: "kamata", drzava: "DE", primljeno: 321, porezVan: 0 }, { vrsta: "kamata", izuzeto: true }]);
  expect([p.rucno.map((x) => x.razlog), p.bezUcinka]).toEqual([["ispravak"], 1]);
});

const REVOLUT = `Date,Ticker,Type,Quantity,Price per share,Total Amount,Currency,FX Rate
2025-01-05T15:00:00.000001Z,,CASH TOP-UP,,,"USD 2,000.00",USD,1.03
2025-01-06T15:00:00.000001Z,ACMQ,BUY - MARKET,10,USD 110.00,"USD 1,100.00",USD,1.04
2025-01-06T15:00:00.000001Z,ACMQ,BUY - MARKET,10,USD 110.00,"USD 1,100.00",USD,1.04
2025-03-14T06:00:00.000001Z,ACMQ,DIVIDEND,,,USD 1.70,USD,1.09
`;
test("Revolut: porez na dividendu nije poznat, a dva jednaka retka ostaju dva posla", async () => {
  const p = await citaj(REVOLUT);
  expect(p.poslovi).toMatchObject([{ iznos: 110_000, valuta: "USD", komada: 10e8 }, { iznos: 110_000 }]);
  expect(new Set(p.poslovi.map((x) => x.referenca)).size).toBe(2);
  expect(p.primici).toMatchObject([{ primljeno: 170, porezVan: null }]);
  expect((await citaj(REVOLUT)).poslovi).toEqual(p.poslovi);
});

const KRAKEN = `"txid","refid","time","type","subtype","aclass","subclass","asset","wallet","amount","fee","balance"
"","R0","2025-01-01 09:00:00","deposit","","currency","fiat","ZEUR","spot / main","1000.0000","0.0000",""
"L0","R0","2025-01-01 10:00:00","deposit","","currency","fiat","ZEUR","spot / main","1000.0000","0.0000","1000.0000"
"L1","T1","2025-01-02 10:00:00","trade","tradespot","currency","fiat","ZEUR","spot / main","-500.0000","1.3000","498.7000"
"L2","T1","2025-01-02 10:00:00","trade","tradespot","currency","crypto","XXBT","spot / main","0.0100000000","0.0000000000","0.0100000000"
"L3","T2","2025-02-02 10:00:00","trade","tradespot","currency","crypto","XXBT","spot / main","-0.0050000000","0.0000000000","0.0050000000"
"L4","T2","2025-02-02 10:00:00","trade","tradespot","currency","crypto","XETH","spot / main","0.1010000000","0.0010000000","0.1000000000"
"L5","T3","2025-06-02 10:00:00","trade","tradespot","currency","crypto","ETH.F","spot / main","-0.1000000000","0.0000000000","0.0000000000"
"L6","T3","2025-06-02 10:00:00","trade","tradespot","currency","fiat","ZEUR","spot / main","300.0000","1.0000","797.7000"
"L7","E1","2025-06-03 10:00:00","earn","reward","currency","crypto","DOT28.S","earn / bonded","0.5000000000","0.0000000000","0.5000000000"
"L8","E2","2025-06-03 10:00:00","earn","allocation","currency","crypto","DOT","spot / main","-1.0000000000","0.0000000000","0.5000000000"
"L9","M1","2025-06-04 10:00:00","margin trade","","currency","fiat","ZEUR","spot / main","-3.0000","0.1000","0"
"LA","D1","2025-06-05 10:00:00","deposit","","currency","crypto","SOL","spot / main","2.0000000000","0.0000000000","2"
`;
test("Kraken: par redaka je posao, a zamjena kriptoimovine prenosi nabavnu cijenu i dan", async () => {
  expect(["XXBT", "XBT.M", "ZEUR", "EUR.HOLD", "XTZ", "XETH", "USDT", "ZETA"].map(imovina)).toEqual(["BTC", "BTC", "EUR", "EUR", "XTZ", "ETH", "USDT", "ZETA"]);
  const p = await citaj(KRAKEN);
  expect(p.poslovi).toMatchObject([{ vrsta: "dobiveno", oznaka: "DOT", komada: 5e7 }, { vrsta: "kupnja", oznaka: "BTC", komada: 1e6, iznos: 50_000, trosak: 130 }, { vrsta: "zamjena", oznaka: "BTC", komada: 500_000, uOznaka: "ETH", uKomada: 1e7 }, { vrsta: "prodaja", oznaka: "ETH", komada: 1e7, iznos: 30_000, trosak: 100 }]);
  expect(p.rucno.map((r) => r.razlog)).toEqual(["poluga", "prijenos"]);
  const sva = p.poslovi.map((u, i): Ulaganje => ({ ...u, tecaj: 1_000_000, id: String(i), predlozio: "Ana", potvrdeno: true })), g = izracunajGodinu(sva, 2025);
  expect(g.prodaje).toMatchObject([{ oznaka: "ETH", stecenoDana: "2025-01-02", nabavna: 25_065, prihod: 29_900, dobitak: 4_835 }]);
  expect(g.polozaji).toMatchObject([{ oznaka: "BTC", komada: 500_000, nabavna: 25_065, kripto: true }, { oznaka: "DOT", nabavna: 0 }]);
  expect(g.upozorenja).toEqual([]);
});

test("primjer Porezne uprave: 10 BTC za 6.000, zamijenjeno pa prodano za 35.400, dobitak je 29.400", () => {
  const u = (datum: string, x: Partial<Ulaganje>): Ulaganje => ({ id: datum, datum, vrsta: "kupnja", oznaka: "BTC", kripto: true, komada: 10e8, valuta: "EUR", iznos: 0, trosak: 0, tecaj: 1_000_000, predlozio: "Ana", potvrdeno: true, ...x });
  const sva = [u("2024-03-01", { iznos: 600_000 }), u("2024-06-01", { vrsta: "zamjena", uOznaka: "ETH", uKomada: 118e8 }), u("2024-09-01", { vrsta: "prodaja", oznaka: "ETH", komada: 118e8, iznos: 3_540_000 })];
  expect(izracunajGodinu(sva, 2024)).toMatchObject({ dobici: 2_940_000, porez: 352_800 });
  expect(izracunajGodinu([sva[0]!, u("2024-06-01", { vrsta: "zamjena", komada: 11e8, uOznaka: "ETH", uKomada: 1e8 })], 2024).upozorenja).toMatchObject([expect.stringContaining("zamijenjeno je više")]);
  expect(() => provjeriUlaganje(u("2024-06-01", { vrsta: "zamjena" }), "2025-01-01")).toThrow("što je dobiveno");
});

test("spajanje dionica smanjuje broj, a nabavna cijena ostaje", () => {
  const u = (datum: string, x: Partial<Ulaganje>): Ulaganje => ({ id: datum, datum, vrsta: "kupnja", oznaka: "A", komada: 10e8, valuta: "EUR", iznos: 0, trosak: 0, tecaj: 1_000_000, predlozio: "Ana", potvrdeno: true, ...x });
  expect(izracunajGodinu([u("2025-01-01", { iznos: 10_000 }), u("2025-02-01", { vrsta: "podjela", komada: -9e8 })], 2025).polozaji).toMatchObject([{ komada: 1e8, nabavna: 10_000 }]);
  expect(izracunajGodinu([u("2025-01-01", {}), u("2025-02-01", { vrsta: "podjela", komada: -10e8 })], 2025).upozorenja).toHaveLength(1);
});

test("nepoznat izvod kaže što je podržano, a brojevi i vrijeme čitaju se bez gubitka", async () => {
  await expect(citaj("a,b\n1,2")).rejects.toThrow("Trading 212, Trade Republic, Revolut, Kraken");
  expect(["1,234.565", "-0.005", "1e-7", "", "x", ".5"].map((t) => broj(t, 2))).toEqual([123_457, -1, 0, null, null, 50]);
  expect(broj("0.0000000100", 8)).toBe(1);
  expect(["2025-07-01 22:30:00", "2025-07-01", "krivo"].map((t) => trenutak(t)?.datum)).toEqual(["2025-07-02", "2025-07-01", undefined]);
});

test("ista dionica s platforme bez ISIN-a vodi se zajedno, a isti posao ne upisuje se dvaput", async () => {
  const prvi = (await citaj(T212)).poslovi.map((u, i): Ulaganje => ({ ...u, tecaj: 1_000_000, id: String(i), predlozio: "Ana", potvrdeno: true }));
  const drugi = uskladiSaKnjigama(await citaj(REVOLUT), prvi, []);
  expect(drugi.poslovi.map((u) => [u.oznaka, u.stanje])).toEqual([["US0000000010", "novo"], ["US0000000010", "novo"]]);
  expect(uskladiSaKnjigama(await citaj(T212), prvi, []).poslovi.every((u) => u.stanje === "upisano")).toBe(true);
  expect(uskladiSaKnjigama(await citaj(T212), [{ ...prvi[0]!, referenca: undefined }], []).poslovi[0]!.stanje).toBe("mozda");
});

const primitak = (datum: string, x: Partial<Primitak> = {}): Primitak => ({ id: datum + Math.random(), datum, vrsta: "dividenda", valuta: "EUR", primljeno: 10_000, porezVan: 0, tecaj: 1_000_000, predlozio: "Ana", potvrdeno: true, prijavljeno: null, ...x });
test("bez poreza vani ide JOPPD u 30 dana, a s njim INO-DOH uz uračunavanje najviše do 12 %", () => {
  const g = primiciGodine([primitak("2026-03-05"), primitak("2026-03-05", { vrsta: "kamata", primljeno: 1_000 }), primitak("2026-04-01", { drzava: "US", valuta: "USD", primljeno: 8_500, porezVan: 1_500, tecaj: 1_250_000 }), primitak("2026-05-01", { drzava: "FR", primljeno: 9_500, porezVan: 500 }), primitak("2026-06-01", { drzava: "HR" }), primitak("2026-07-01", { izuzeto: true, vrsta: "kamata" })], 2026);
  expect(g.dani).toEqual([{ dan: "2026-03-05", bruto: 11_000, porez: 1_320, rok: "2026-04-04", prijavljeno: null }]);
  expect(g.inoDoh).toMatchObject({ bruto: 18_000, porezVan: 1_700, priznato: 1_460, razlika: 700, rokIzjave: "2026-04-09", rok: "2027-01-31" });
  expect(g).toMatchObject({ porez: 2_020, upozorenja: [] });
  expect(primiciGodine([primitak("2026-03-05", { porezVan: null }), primitak("2026-03-06", { potvrdeno: false })], 2026).upozorenja).toHaveLength(2);
});

const greske = async (j: Joppd) => {
  const put = join(import.meta.dirname, "sheme/joppd"), sheme = readdirSync(put).map((fileName) => ({ fileName, contents: readFileSync(join(put, fileName), "utf8") })), glavna = (s: { fileName: string }) => /^Obrazac[A-Z]+-v/.test(s.fileName);
  const p = { naziv: "Žana Čačić", oib: osoba.oib, oznaka: 4, mjesto: "Zagreb", ulica: "Ulica", kucniBroj: "1", email: osoba.email }, izdanje = { id: "0f8fad5b-d9cb-469f-a165-70867728950e", vrijeme: "2026-03-10T08:00:00", autor: "Žana Čačić" };
  const xml = joppdXml(j, p, izdanje);
  return { xml, greske: (await validateXML({ xml: { fileName: "obrazac.xml", contents: xml }, schema: sheme.filter(glavna), preload: sheme.filter((s) => !glavna(s)) })).errors.map((e) => e.message), tekst: () => joppdTekst(j, p, { podnositelj: p }, izdanje) };
};
test("JOPPD vrste 8 prolazi službenu shemu, a porez na kamate ide u V.6", async () => {
  const j = joppdPrimitaka([primitak("2026-03-05"), primitak("2026-03-05", { primljeno: 5_000 }), primitak("2026-03-05", { vrsta: "kamata", primljeno: 1_000 })], "2026-03-05", osoba, "2026-03-10");
  expect(j).toMatchObject({ vrsta: 8, oznaka: "26064", osoba: 1, ukupno: { porez: 1_920 }, redovi: [{ stjecatelj: "1003", primitak: "1001", bruto: 15_000, porez: 1_800, isplaceno: 13_200 }, { stjecatelj: "1103", primitak: "1004", porez: 120 }] });
  const x = await greske(j);
  expect(x.greske).toEqual([]);
  expect(x.xml).toMatch(/<P2>18\.00<\/P2>.*<P6>1\.20<\/P6>/s);
  expect(x.tekst).toThrow("porez na kamate");
  expect(() => joppdPrimitaka([primitak("2026-03-05", { porezVan: null })], "2026-03-05", osoba, "2026-03-10")).toThrow("ne zna se");
});

test("HNB: tečaj u eurima od 2023., prije toga preko kune, a dan bez liste uzima raniji", async () => {
  const lista: Record<string, object[]> = {
    "tecajn-eur/v3?valuta=USD&datum-primjene=2026-03-05": [{ datum_primjene: "2026-03-05", valuta: "USD", srednji_tecaj: "1,085000" }], "tecajn-eur/v3?valuta=USD&datum-primjene=2026-03-06": [],
    "tecajn/v2?valuta=USD&datum-primjene=2022-12-30": [{ datum_primjene: "2022-12-30", valuta: "USD", jedinica: 1, srednji_tecaj: "7,086106" }], "tecajn/v2?valuta=EUR&datum-primjene=2022-12-30": [{ datum_primjene: "2022-12-30", valuta: "EUR", jedinica: 1, srednji_tecaj: "7,535000" }],
  };
  vi.spyOn(mreza, "dohvati").mockImplementation(async (url) => new Response(JSON.stringify(lista[url.replace("https://api.hnb.hr/", "")] ?? [])));
  expect(await hnb.dohvati("USD", "2026-03-05")).toBe(1_085_000);
  expect(await hnb.dohvati("USD", "2026-03-06")).toBe(1_085_000);
  expect(await hnb.dohvati("USD", "2022-12-30")).toBe(1_063_348);
  expect(await hnb.dohvati("ABC", "2026-03-05")).toBeNull();
  vi.restoreAllMocks();
});

let mapa: string, ured: SqliteUred, k: Knjige, ana: string, agent: string, klijent: string;
beforeEach(async () => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  [ana, agent, klijent] = [await ured.dodajKorisnika("Ana", "osoba"), await ured.dodajKorisnika("Claude", "agent"), await ured.dodajTvrtku({ naziv: "Žana Čačić", vrsta: "pojedinac" })];
  await ured.dajPristup(ana, klijent);
  await ured.dajPristup(agent, klijent, "predlaze");
  k = await ured.knjige(ana, klijent);
});
afterEach(async () => { vi.restoreAllMocks(); await ured.zatvori(); rmSync(mapa, { recursive: true }); });
const zovi = async (ime: string, x: object) => { const r = radnjePlatformi.find((y) => y.ime === ime)!; return (await r.izvedi({ ured, korisnik: { id: ana, vrsta: "osoba" } as any, knjige: k, nedostupni: [] }, r.ulaz.parse({ tvrtkaId: klijent, ...x }))) as any; };

test("uvoz bez mreže traži tečaj od osobe, a drugi put ne upisuje ništa", async () => {
  vi.spyOn(mreza, "dohvati").mockRejectedValue(new Error("nema mreže"));
  const datoteka = { naziv: "revolut.csv", sadrzaj: Buffer.from(REVOLUT).toString("base64") }, p = await zovi("platforma_pregledaj", { datoteka });
  expect(p.bezTecaja).toEqual([{ valuta: "USD", datum: "2025-01-06" }, { valuta: "USD", datum: "2025-03-14" }]);
  await expect(zovi("platforma_uvezi", { datoteka })).rejects.toThrow("Upišite tečaj za USD");
  expect(await k.ulaganja()).toEqual([]);
  const tecajevi = p.bezTecaja.map((t: object) => ({ ...t, tecaj: 1_100_000 }));
  expect(await zovi("platforma_uvezi", { datoteka, tecajevi, bez: [p.poslovi[1].referenca] })).toEqual({ poslova: 1, primitaka: 1 });
  expect(await k.ulaganja()).toMatchObject([{ oznaka: "ACMQ", tecaj: 1_100_000, potvrdeno: true }]);
  expect(await zovi("platforma_uvezi", { datoteka, tecajevi })).toEqual({ poslova: 1, primitaka: 0 });
  expect(await zovi("platforma_uvezi", { datoteka })).toEqual({ poslova: 0, primitaka: 0 });
});

test("agent predlaže primitke, osoba potvrđuje, a predan se više ne mijenja", async () => {
  const a = alatiZa(ured, { id: agent, ime: "Claude", vrsta: "agent", administrator: false } as any), alat = async (ime: string, x: object) => (await a.pozovi(ime, { tvrtkaId: klijent, ...x })) as any;
  const { primici } = await alat("primici_predlozi", { primici: [{ datum: "2025-03-05", vrsta: "dividenda", oznaka: "us0000000010", drzava: "US", valuta: "EUR", primljeno: 10.5, porezVan: 0, tecaj: 1, referenca: "X-1" }] });
  expect(await alat("primici_godina", { godina: 2025 })).toMatchObject({ porez: 0, primici: [{ primljeno: 10.5, potvrdeno: false }] });
  expect(await k.prijedloziModula()).toMatchObject([{ ekran: "dividende", koliko: 1 }]);
  await expect(k.potvrdiPrimitkeKapitala(primici, agent)).rejects.toMatchObject({ code: "KN002" });
  await k.potvrdiPrimitkeKapitala(primici, ana);
  expect(await alat("primici_godina", { godina: 2025 })).toMatchObject({ porez: 1.26, dani: [{ dan: "2025-03-05", bruto: 10.5, rok: "2025-04-04" }] });
  const o = { vrsta: "pojedinac" as const, nedostupni: [], kalendar: { oblik: "dobit" as const, dodatne: [] } };
  expect(await rokovi(k, o, "2025-04-01", "2025-04-30")).toMatchObject([{ kljuc: "joppd-primici:2025-03-05", datum: "2025-04-04", put: "dividende/joppd:2025-03-05" }]);
  await k.oznaciPrijavljeno(primici, "2025-03-20");
  expect((await rokovi(k, o, "2025-04-01", "2025-04-30"))[0]).toMatchObject({ zakljucen: true });
  await expect(k.obrisiPrimitakKapitala(primici[0])).rejects.toMatchObject({ code: "KN003" });
  await k.oznaciPrijavljeno(primici, null);
  const [p] = await k.primiciKapitala(), { id, predlozio: _, potvrdeno: __, prijavljeno: ___, ...ostalo } = p!;
  await k.spremiPrimitkeKapitala([{ ...ostalo, id, porezVan: 150 }], ana, ana);
  expect((await rokovi(k, o, "2025-01-01", "2026-02-28")).map((r) => [r.kljuc, r.datum]).filter(([x]) => x!.startsWith("ino"))).toEqual([["ino-izjava:2025", "2025-03-13"], ["ino-doh:2025", "2026-02-02"]]);
  await k.obrisiPrimitakKapitala(id);
  expect(await k.primiciKapitala()).toEqual([]);
});
