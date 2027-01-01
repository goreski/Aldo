import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { isteci, kljucIsteka, stanjeArhiva } from "../src/arhiv.ts";
import { odaberiKategoriju, pomakniMjesec, pregledBudzeta, stanjeRacuna, ZADANE_KATEGORIJE } from "../src/budzet.ts";
import type { Knjige } from "../src/knjige.ts";
import { anuitet, danRate, ostatakKredita, pregledNetoImovine, provjeriImovinu } from "../src/netoImovina.ts";
import { novosti } from "../src/novosti.ts";
import { alatiZa, izvediRadnju } from "../src/server/alati.ts";
import { radnje } from "../src/server/radnje.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import type { Korisnik } from "../src/ured.ts";
import { procitajDatumBanke, procitajIznosBanke, procitajOsobniIzvod } from "../src/uvoz/osobni.ts";

const IBAN = "HR1210010051863000160", DRUGI = "HR8124020061100000007";
const csv = (t: string) => ({ naziv: "promet.csv", vrsta: "tablica" as const, sadrzaj: new TextEncoder().encode(t) });
const REVOLUT = `Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance
TOPUP,Current,2026-11-01 08:00:00,2026-11-01 08:00:01,Top-Up by *1234,100.00,0.00,EUR,COMPLETED,150.00
CARD_PAYMENT,Current,2026-11-02 12:00:00,2026-11-03 09:00:00,Konzum,-20.50,0.00,EUR,COMPLETED,129.50
CARD_PAYMENT,Current,2026-11-03 12:00:00,,Hotel,-80.00,0.00,EUR,PENDING,
ATM,Current,2026-11-04 12:00:00,2026-11-04 12:00:00,Cash withdrawal,-20.00,1.00,EUR,COMPLETED,108.50
`;

test("iznosi i datumi iz različitih banaka", () => {
  expect(["1.234,56", "1,234.56", "-20.5", "1.234", "12,3 EUR", "−7,00", "", "+5", "1'000.00", 12.34, "x", "0.105000"].map(procitajIznosBanke)).toEqual([123_456, 123_456, -2_050, 123_400, 1_230, -700, 0, 500, 100_000, 1_234, null, null]);
  expect(["2026-11-03 09:00:00", "3.11.2026.", "03/11/2026", "03. 11. 2026", "31.02.2026", "Ukupno"].map(procitajDatumBanke)).toEqual(["2026-11-03", "2026-11-03", "2026-11-03", "2026-11-03", null, null]);
});

test("Revolut: naknada se oduzima, a nedovršene transakcije preskaču", async () => {
  const [i] = await procitajOsobniIzvod(csv(REVOLUT));
  expect(i).toMatchObject({ iban: undefined, od: "2026-11-01", do: "2026-11-04", pocetno: 5_000, zavrsno: 10_850 });
  expect(i!.stavke.map((s) => [s.datum, s.iznos, s.opis])).toEqual([["2026-11-01", 10_000, "Top-Up by *1234"], ["2026-11-03", -2_050, "Konzum"], ["2026-11-04", -2_100, "Cash withdrawal"]]);
});

test("tablica domaće banke: zaglavlje, uplata i isplata, najnovije prvo", async () => {
  const [i] = await procitajOsobniIzvod(csv(`Promet po računu\nIBAN:;${IBAN}\n\nDatum izvršenja;Opis plaćanja;Primatelj / Platitelj;Isplata;Uplata;Stanje\n05.11.2026;Račun 11;HEP;40,00;;1.460,00\n01.11.2026;Plaća;Poslodavac;;1.500,00;1.500,00\nUkupno;;;40,00;1.500,00;\n`));
  expect(i).toMatchObject({ iban: IBAN, od: "2026-11-01", do: "2026-11-05", pocetno: 0, zavrsno: 146_000 });
  expect(i!.stavke.map((s) => [s.iznos, s.partner])).toEqual([[-4_000, "HEP"], [150_000, "Poslodavac"]]);
});

test("saldo koji se ne slaže ne daje stanje, a druga valuta i nepoznati stupci se odbijaju", async () => {
  const [i] = await procitajOsobniIzvod(csv("Datum;Iznos;Stanje\n01.11.2026;10,00;10,00\n02.11.2026;5,00;99,00\n"));
  expect(i).toMatchObject({ pocetno: null, zavrsno: null });
  await expect(procitajOsobniIzvod(csv("Date,Amount,Currency\n2026-11-01,5,USD\n"))).rejects.toThrow("USD");
  await expect(procitajOsobniIzvod(csv("a;b\n1;2\n"))).rejects.toThrow("nisu prepoznati stupci");
  await expect(procitajOsobniIzvod({ ...csv("x"), vrsta: "pdf" })).rejects.toThrow("camt.053");
});

test("kategorija: pravilo, raniji izbor, vlastiti račun pa poznate riječi", () => {
  const p = { kategorije: ZADANE_KATEGORIJE, pravila: [{ tekst: "Čista voda", kategorija: "zdravlje" }] };
  const k = (opis: string, iznos = -100, iban?: string) => odaberiKategoriju({ datum: "2026-01-01", iznos, opis, iban }, p, new Map([["-knjizara x", "djeca"]]), new Set([DRUGI])).kategorija;
  expect([k("CISTA VODA d.o.o."), k("Knjižara X 123"), k("Štednja", -100, DRUGI), k("LIDL ZAGREB"), k("Plaća 11/2026", 100), k("Erste Sparkasse"), k("Ina Horvat"), k("INA d.d. Zagreb")]).toEqual(["zdravlje", "djeca", "prijenos", "namirnice", "placa", null, null, "prijevoz"]);
});

test("mjesec: povrat umanjuje trošak, prijenos se ne računa, a prosjek broji samo mjesece s podacima", () => {
  const s = (datum: string, iznos: number, kategorija: string | null) => ({ datum, iznos, kategorija });
  const p = { kategorije: ZADANE_KATEGORIJE.map((k) => (k.id === "namirnice" ? { ...k, plan: 10_000 } : k)), pravila: [] };
  const r = pregledBudzeta([s("2026-09-05", -6_000, "namirnice"), s("2026-10-05", -9_000, "namirnice"), s("2026-11-01", 100_000, "placa"), s("2026-11-02", -5_000, "namirnice"), s("2026-11-03", 1_000, "namirnice"), s("2026-11-04", -50_000, "prijenos"), s("2026-11-05", -700, null), s("2026-11-06", 300, null)], p, "2026-11");
  expect(r).toMatchObject({ primljeno: 100_300, potroseno: 4_700, ustedeno: 95_600, planirano: 10_000 });
  expect(r.redovi.map((x) => [x.id, x.vrsta, x.iznos, x.plan, x.prosjek])).toEqual([["placa", "prihod", 100_000, null, 0], ["namirnice", "trosak", 4_000, 10_000, 7_500], ["prijenos", "prijenos", -50_000, null, 0], [null, "prihod", 300, null, 0], [null, "trosak", 700, null, 0]]);
  expect(r.mjeseci.map((m) => m.mjesec)).toEqual(["2026-09", "2026-10", "2026-11"]);
  expect(pomakniMjesec("2026-01", -1)).toBe("2025-12");
});

test("stanje računa polazi od zadnjeg poznatog stanja", () => {
  const i = { id: "1", racunId: "r", dokumentId: null, stavaka: 1 }, izvodi = [{ ...i, od: "2026-01-01", do: "2026-01-31", pocetno: 0, zavrsno: 1_000 }, { ...i, od: "2026-03-01", do: "2026-03-31", pocetno: null, zavrsno: null }];
  const stavke = [{ datum: "2026-01-10", iznos: 1_000 }, { datum: "2026-03-05", iznos: -300 }];
  expect([stanjeRacuna(izvodi, stavke, "2025-12-30"), stanjeRacuna(izvodi, stavke, "2026-01-15"), stanjeRacuna(izvodi, stavke, "2026-02-10"), stanjeRacuna(izvodi, stavke, "2026-04-01")]).toEqual([null, { iznos: 1_000, datum: "2026-01-10" }, { iznos: 1_000, datum: "2026-01-31" }, { iznos: 700, datum: "2026-03-05" }]);
});

test("kredit: jednake rate do nule, a upisani ostatak vrijedi od svog dana", () => {
  const k = { iznos: 10_000_000, kamata: 300, prvaRata: "2024-01-31", brojRata: 240 };
  expect(anuitet(k)).toBe(55_460);
  expect([danRate(k.prvaRata, 1), danRate(k.prvaRata, 12), danRate(k.prvaRata, -1)]).toEqual(["2024-02-29", "2025-01-31", "2023-12-31"]);
  expect([ostatakKredita(k, [], "2023-12-01"), ostatakKredita(k, [], "2024-01-01"), ostatakKredita(k, [], "2024-01-31"), ostatakKredita(k, [], "2043-12-31")]).toEqual([null, 10_000_000, 10_000_000 - 55_460 + 25_000, 0]);
  expect(ostatakKredita(k, [{ datum: "2025-05-10", iznos: 5_000_000 }], "2025-05-31")).toBe(5_000_000 - 55_460 + 12_500);
  expect(ostatakKredita({ ...k, kamata: 0, iznos: 1_000, brojRata: 3 }, [], "2024-02-29")).toBe(334);
});

test("istek u arhivu", () => {
  const z = (vrijediDo?: string, podsjetiPrije?: number) => ({ vrsta: "ugovor" as const, naziv: "x", vrijediDo, podsjetiPrije });
  expect([stanjeArhiva(z(), "2026-01-01"), stanjeArhiva(z("2026-01-31"), "2026-01-01"), stanjeArhiva(z("2026-02-01"), "2026-01-01"), stanjeArhiva(z("2026-01-01"), "2026-01-02"), stanjeArhiva(z("2026-01-01", 0), "2026-01-01")]).toEqual(["bez-roka", "uskoro", "vrijedi", "isteklo", "uskoro"]);
});

let mapa: string, ured: SqliteUred, k: Knjige, osoba: string, agent: string, tvrtkaId: string;
const tko = async (id: string): Promise<Korisnik> => (await ured.korisnici()).find((x) => x.id === id) ?? { id, ime: "Claude", vrsta: "agent" } as Korisnik;
const zovi = async (ime: string, u: object = {}): Promise<any> => izvediRadnju(ured, await tko(osoba), radnje.find((r) => r.ime === ime)!, { tvrtkaId, ...u });
const claude = async (ime: string, u: object = {}): Promise<any> => alatiZa(ured, await tko(agent)).pozovi(ime, { tvrtkaId, ...u });
const dokument = async (naziv: string, t: string) => (await k.dodajDokument(naziv, new TextEncoder().encode(t), osoba, "tablica")).id;

beforeEach(async () => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  osoba = await ured.dodajKorisnika("Ana", "osoba");
  agent = await ured.dodajKorisnika("Claude", "agent");
  tvrtkaId = await ured.dodajTvrtku({ naziv: "Ana Primjer", vrsta: "pojedinac" });
  await ured.dajPristup(osoba, tvrtkaId);
  await ured.dajPristup(agent, tvrtkaId, "predlaze");
  k = await ured.knjige(osoba, tvrtkaId);
});
afterEach(async () => {
  await ured.zatvori();
  rmSync(mapa, { recursive: true });
});

test("izvod bez IBAN-a pita za račun, a isti promet ne ulazi dvaput", async () => {
  const dokumentId = await dokument("revolut.csv", REVOLUT);
  expect(await claude("budzet_izvod_ucitaj", { dokumentId })).toMatchObject({ trebaRacun: true, dodano: 0 });
  expect(await k.racuniBudzeta()).toEqual([]);
  expect(await claude("budzet_izvod_ucitaj", { dokumentId, noviRacun: "Revolut" })).toEqual({ trebaRacun: false, dodano: 3, vecPostoji: 0, bezKategorije: 1, mjesec: "2026-11" });
  const racunId = (await k.racuniBudzeta())[0]!.id;
  expect(await claude("budzet_izvod_ucitaj", { dokumentId, racunId })).toMatchObject({ dodano: 0, vecPostoji: 3 });
  const drugi = await dokument("drugi.csv", "Date,Description,Amount\n2026-11-03,KONZUM ZAGREB,-20.50\n2026-11-03,KONZUM ZAGREB,-20.50\n2026-11-06,Kafić,-3\n");
  expect(await zovi("budzet_izvod_ucitaj", { dokumentId: drugi, racunId })).toMatchObject({ dodano: 2, vecPostoji: 1 });
  expect((await k.izvodiBudzeta()).length).toBe(2);
  expect((await k.dokumenti()).every((d) => d.stanje === "spremljen")).toBe(true);
  const p = await claude("budzet_pregled");
  expect(p).toMatchObject({ mjesec: "2026-11", potroseno: 65, racuni: [{ naziv: "Revolut", stanje: { iznos: 105.5, datum: "2026-11-06" } }] });
});

const CAMT = `<Document><BkToCstmrStmt><Stmt><ElctrncSeqNb>1</ElctrncSeqNb><FrToDt><FrDtTm>2026-11-01T00:00:00</FrDtTm><ToDtTm>2026-11-30T00:00:00</ToDtTm></FrToDt><Acct><Id><IBAN>${IBAN}</IBAN></Id><Ccy>EUR</Ccy></Acct>
  <Bal><Tp><CdOrPrtry><Cd>OPBD</Cd></CdOrPrtry></Tp><Amt Ccy="EUR">0.00</Amt><CdtDbtInd>CRDT</CdtDbtInd><Dt><Dt>2026-11-01</Dt></Dt></Bal><Bal><Tp><CdOrPrtry><Cd>CLBD</Cd></CdOrPrtry></Tp><Amt Ccy="EUR">10.00</Amt><CdtDbtInd>CRDT</CdtDbtInd><Dt><Dt>2026-11-30</Dt></Dt></Bal>
  <Ntry><Amt Ccy="EUR">10.00</Amt><CdtDbtInd>CRDT</CdtDbtInd><Sts>BOOK</Sts><BookgDt><Dt>2026-11-05</Dt></BookgDt></Ntry></Stmt></BkToCstmrStmt></Document>`;
test("obrada dokumenata: izvod pojedinca ide u kućni proračun, a kod tvrtke pita za konto", async () => {
  await claude("dokument_dodaj", { naziv: "izvod.xml", tekst: CAMT });
  expect((await claude("dokumenti_obradi")).ishod).toMatchObject([{ stanje: "spremljen", biljeska: "Izvod je u kućnom proračunu" }]);
  expect(await k.stavkeBudzeta()).toMatchObject([{ iznos: 1_000, datum: "2026-11-05" }]);
  const tvrtka = await ured.dodajTvrtku({ naziv: "Primjer d.o.o." });
  await ured.dajPristup(osoba, tvrtka);
  await ured.dajPristup(agent, tvrtka, "predlaze");
  await claude("dokument_dodaj", { tvrtkaId: tvrtka, naziv: "izvod.xml", tekst: CAMT });
  expect((await claude("dokumenti_obradi", { tvrtkaId: tvrtka })).ishod).toMatchObject([{ stanje: "pitanje" }]);
  expect(await (await ured.knjige(osoba, tvrtka)).stavkeBudzeta()).toEqual([]);
});

test("nepotpun izvod se odbija, a izbor osobe agent ne mijenja", async () => {
  const izvod = { iban: IBAN, od: "2026-11-01", do: "2026-11-30", pocetno: 10, zavrsno: 5, stavke: [{ datum: "2026-11-05", iznos: -4, opis: "Mjesečni najam" }] };
  await expect(claude("budzet_izvod_dodaj", izvod)).rejects.toThrow("Izvod nije potpun");
  await claude("budzet_izvod_dodaj", { ...izvod, zavrsno: 6 });
  await claude("budzet_izvod_dodaj", { iban: DRUGI, od: "2026-12-01", do: "2026-12-31", stavke: [{ datum: "2026-12-05", iznos: -4, opis: "Mjesečni najam" }, { datum: "2026-12-06", iznos: -9, iban: IBAN, opis: "Na drugi račun" }, { datum: "2026-12-07", iznos: -1, opis: "Bez veze" }] });
  const s = async (opis: string, datum = "") => (await k.stavkeBudzeta()).find((x) => x.opis === opis && x.datum.startsWith(datum))!;
  expect((await s("Na drugi račun")).kategorija).toBe("prijenos");
  expect(await zovi("budzet_rasporedi", { stavke: [{ id: (await s("Mjesečni najam", "2026-11")).id, kategorija: "rezije" }] })).toEqual({ rasporedeno: 1, preskoceno: 0, jos: 1 });
  expect(await s("Mjesečni najam", "2026-12")).toMatchObject({ kategorija: "rezije", izvor: "aldo" });
  expect(await claude("budzet_rasporedi", { stavke: [{ id: (await s("Mjesečni najam", "2026-11")).id, kategorija: "ostalo" }, { id: (await s("Bez veze")).id, kategorija: "ostalo" }] })).toEqual({ rasporedeno: 1, preskoceno: 1, jos: 0 });
  await expect(claude("budzet_rasporedi", { stavke: [{ id: (await s("Bez veze")).id, kategorija: "nema" }] })).rejects.toThrow("ne postoji");
  const p = await zovi("budzet_postavke");
  await zovi("budzet_postavke_spremi", { ...p, kategorije: p.kategorije.filter((x: { id: string }) => x.id !== "rezije"), pravila: [{ tekst: "bez VEZE", kategorija: "djeca" }] });
  expect([(await s("Mjesečni najam", "2026-11")).kategorija, (await s("Bez veze")).kategorija]).toEqual([null, "ostalo"]);
  await expect(zovi("budzet_postavke_spremi", { kategorije: [{ naziv: "Hrana", vrsta: "trosak" }, { naziv: "hrana", vrsta: "trosak" }] })).rejects.toThrow("isti naziv");
});

test("trošak u gotovini i brisanje izvoda s računom", async () => {
  const { id } = await zovi("budzet_stavka_dodaj", { datum: "2026-11-05", iznos: -500, opis: "Tržnica", kategorija: "namirnice" });
  await claude("budzet_izvod_dodaj", { iban: IBAN, od: "2026-11-01", do: "2026-11-30", stavke: [{ datum: "2026-11-05", iznos: -4 }] });
  const sIzvoda = (await k.stavkeBudzeta()).find((s) => s.izvodId)!;
  await expect(zovi("budzet_stavka_obrisi", { stavkaId: sIzvoda.id })).rejects.toThrow("Stavka je s izvoda");
  await zovi("budzet_izvod_obrisi", { izvodId: sIzvoda.izvodId });
  expect((await k.racuniBudzeta()).map((r) => r.naziv)).toEqual(["Gotovina"]);
  await zovi("budzet_stavka_obrisi", { stavkaId: id });
  expect([await k.racuniBudzeta(), await k.stavkeBudzeta()]).toEqual([[], []]);
});

test("arhiv: agent predlaže, osoba odobri, a istek je u kalendaru i novostima dok se ne označi", async () => {
  const dokumentId = await dokument("polica.csv", "x");
  const { izmjenaId } = await claude("izmjena_predlozi", { radnja: "arhiv_spremi", ulaz: { vrsta: "polica", naziv: "Kasko", datum: "2026-01-10", vrijediDo: "2027-01-10", iznos: 420.5, dokumenti: [dokumentId] } });
  expect(await k.arhiv()).toEqual([]);
  const p = await zovi("izmjena_pregledaj", { izmjenaId });
  expect(p.upozorenja).toEqual(["Izvornik: polica.csv"]);
  await zovi("izmjena_odobri", { izmjenaId, verzija: p.verzija, polja: {} });
  const [z] = await k.arhiv();
  expect(z).toMatchObject({ vrsta: "polica", naziv: "Kasko", iznos: 42_050, spremio: "Ana", dokumenti: [{ id: dokumentId, naziv: "polica.csv" }] });
  expect((await k.dokumenti())[0]!.stanje).toBe("spremljen");
  const kalendar = await zovi("kalendar", { od: "2027-01-01", do: "2027-01-31" }), nedostupni = (await ured.tvrtke(osoba)).find((t) => t.id === tvrtkaId)!.nedostupni;
  expect(kalendar.isteci).toEqual([{ id: z!.id, naziv: "Kasko", datum: "2027-01-10" }]);
  const vijesti = async (danas: string) => (await novosti(k, { danas, nedostupni })).filter((n) => n.vrsta === "istek");
  expect(await vijesti("2026-12-10")).toEqual([]);
  expect(await vijesti("2026-12-20")).toEqual([{ vrsta: "istek", id: z!.id, naziv: "Kasko", do: "2027-01-10", isteklo: false }]);
  expect(await vijesti("2027-01-11")).toMatchObject([{ isteklo: true }]);
  expect(await vijesti("2027-02-20")).toEqual([]);
  await zovi("rok_oznaci", { kljuc: kljucIsteka(kalendar.isteci[0]), obavljen: true });
  expect(await vijesti("2027-01-11")).toEqual([]);
  await zovi("arhiv_spremi", { id: z!.id, vrsta: "polica", naziv: "Kasko", vrijediDo: "2028-01-10", dokumenti: [] });
  expect(await vijesti("2027-12-20")).toHaveLength(1);
  expect((await k.arhiv())[0]!.dokumenti).toEqual([]);
  await expect(zovi("arhiv_spremi", { vrsta: "ugovor", naziv: "x", datum: "2026-02-01", vrijediDo: "2026-01-01" })).rejects.toThrow("Istek ne može biti prije");
  await zovi("arhiv_obrisi", { zapisId: z!.id });
  expect(isteci(await k.arhiv(), "2020-01-01", "2030-01-01")).toEqual([]);
});

test("pregled imovine zbraja račune, ulaganja, upise i kredit", async () => {
  await claude("budzet_izvod_dodaj", { iban: IBAN, od: "2026-11-01", do: "2026-11-30", pocetno: 0, zavrsno: 1000, stavke: [{ datum: "2026-11-05", iznos: 1000 }] });
  await claude("budzet_izvod_dodaj", { noviRacun: "Bez stanja", od: "2026-11-01", do: "2026-11-30", stavke: [{ datum: "2026-11-05", iznos: 7 }] });
  const u = (oznaka: string, datum: string, vrsta: "kupnja" | "prodaja", komada: number, iznos: number) => ({ datum, vrsta, oznaka, komada: komada * 1e8, valuta: "EUR", iznos: iznos * 100, trosak: 0, tecaj: 1_000_000 });
  await k.spremiUlaganja([u("AAA", "2026-01-05", "kupnja", 10, 100), u("BBB", "2026-01-05", "kupnja", 4, 80), u("AAA", "2026-11-20", "prodaja", 5, 90)], osoba, osoba);
  await k.spremiUlaganja([u("PRIJEDLOG", "2026-01-05", "kupnja", 10, 999)], osoba);
  await k.spremiImovinuOsobe({ vrsta: "ulaganje", naziv: "AAA", oznaka: "AAA", komada: 10e8, vrijednosti: [{ datum: "2026-10-01", iznos: 20_000 }] }, osoba);
  await k.spremiImovinuOsobe({ vrsta: "nekretnina", naziv: "Stan", vrijednosti: [{ datum: "2026-06-30", iznos: 10_000_000 }, { datum: "2026-12-01", iznos: 11_000_000 }] }, osoba);
  await k.spremiImovinuOsobe({ vrsta: "kredit", naziv: "Stambeni", vrijednosti: [], kredit: { iznos: 6_000_000, kamata: 0, prvaRata: "2026-07-01", brojRata: 60 } }, osoba);
  const p = await pregledNetoImovine(k, "2026-12-15", []);
  expect(p).toMatchObject({ ukupnaImovina: 100_000 + 10_000 + 8_000 + 11_000_000, ukupniDugovi: 5_400_000, bezStanja: ["Bez stanja"] });
  expect(p.netoImovina).toBe(p.ukupnaImovina - p.ukupniDugovi);
  expect(p.redovi.map((r) => [r.naziv, r.izvor])).toEqual([[expect.stringContaining("0160"), "izvod"], ["AAA", "upisano"], ["BBB", "nabavna"], ["Stan", "upisano"], ["Stambeni", "otplata"]]);
  expect(p.povijest.map((x) => x.datum)).toEqual(["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30", "2026-05-31", "2026-06-30", "2026-07-31", "2026-08-31", "2026-09-30", "2026-10-31", "2026-11-30", "2026-12-15"]);
  expect(p.povijest[5]).toMatchObject({ ukupnaImovina: 10_000_000 + 18_000, ukupniDugovi: 6_000_000 });
  expect((await pregledNetoImovine(k, "2026-12-15", ["budzet", "ulaganja"])).redovi.map((r) => r.naziv)).toEqual(["AAA", "Stan", "Stambeni"]);
  await expect(zovi("neto_imovina_spremi", { vrsta: "ulaganje", naziv: "AAA", oznaka: "AAA", komada: 1e8, vrijednosti: [{ datum: "2026-01-01", iznos: 1 }] })).rejects.toThrow("već je upisana");
  expect((await claude("neto_imovina", { naDan: "2026-12-15" })).ukupniDugovi).toBe(54_000);
});

test("kriptoimovina iz ulaganja ima svoju skupinu, i uz upisanu tržišnu vrijednost", async () => {
  await k.spremiUlaganja([{ datum: "2026-01-05", vrsta: "kupnja", oznaka: "KRIPTO", kripto: true, komada: 1e8, valuta: "EUR", iznos: 500_00, trosak: 0, tecaj: 1_000_000 }], osoba, osoba);
  const red = async () => (await pregledNetoImovine(k, "2026-12-15", ["budzet"])).redovi.find((r) => r.oznaka === "KRIPTO");
  expect(await red()).toMatchObject({ vrsta: "kripto", izvor: "nabavna", iznos: 500_00 });
  await k.spremiImovinuOsobe({ vrsta: "ulaganje", naziv: "KRIPTO", oznaka: "KRIPTO", komada: 1e8, vrijednosti: [{ datum: "2026-12-01", iznos: 700_00 }] }, osoba);
  expect(await red()).toMatchObject({ vrsta: "kripto", izvor: "upisano", iznos: 700_00 });
});

test("nepotpuna imovina se odbija", () => {
  const n = (x: object) => () => provjeriImovinu({ vrsta: "vozilo", naziv: "x", vrijednosti: [{ datum: "2026-01-01", iznos: 1 }], ...x }, "2026-06-01");
  expect(n({})).not.toThrow();
  expect(n({ vrijednosti: [] })).toThrow("Upišite vrijednost");
  expect(n({ oznaka: "A" })).toThrow("Oznaka ide samo uz ulaganje");
  expect(n({ vrijednosti: [{ datum: "2026-07-01", iznos: 1 }] })).toThrow("u budućnosti");
  expect(n({ vrijednosti: [{ datum: "2026-01-01", iznos: -1 }] })).toThrow("negativna");
});
