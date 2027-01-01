import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { expect, test } from "vitest";
import { type GodisnjiDohodak, type Inozemno, izracunajDohodak, PRAZAN_DOHODAK, type Primitak, PROPISI_DOHOTKA, provjeriDohodak, type UnosDohotka, type Uzdrzavani } from "../src/dohodak.ts";
import { DRZAVE, oznakaDrzave } from "../src/drzave.ts";
import { obrazacInoDoh } from "../src/obrasci/inoDoh.ts";
import { obrazacZppDoh } from "../src/obrasci/zppDoh.ts";
import { napuniPojedinca } from "../src/proba.ts";
import { rokoviPravila } from "../src/rokovi.ts";
import { alatiZa } from "../src/server/alati.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import { type StopeOpcine, stopeOpcine } from "../src/stopeDohotka.ts";

const eur = (n: number) => Math.round(n * 100);
const opcina = (niza = 2000, visa = 3000): StopeOpcine => ({ sifra: "00000", naziv: "Primjer", racun: "", niza, visa });
const p = (vrsta: Primitak["vrsta"], primitak: number, doprinosi = 0, porez = 0, ino?: Partial<Inozemno>): Primitak =>
  ({ vrsta, isplatitelj: "Isplatitelj", primitak: eur(primitak), doprinosi: eur(doprinosi), porez: eur(porez), ...(ino && { ino: { drzava: "SI", valuta: "EUR", tecaj: 1_000_000, porezVani: 0, potvrda: "ima", metoda: "U", ...ino } }) });
const u = (primici: Primitak[], x: Partial<UnosDohotka> = {}): UnosDohotka => ({ ...PRAZAN_DOHODAK, primici, ...x });
const dijete = (x: Partial<Uzdrzavani> = {}): Uzdrzavani => ({ tko: "dijete", ime: "Dijete", odMjeseca: 1, doMjeseca: 12, udio: 100, invalidnost: "ne", ...x });
const umanjenje = (g: GodisnjiDohodak) => Object.fromEntries(g.umanjenja.map((y) => [y.vrsta, y.iznos]));

test.each([
  ["mirovina iz SAD-a", p("mirovina", 100_000, 0, 0, { drzava: "US", porezVani: eur(20_000) }), 2832, 15_406.08, 7_703.04, 7_703.04],
  ["plaća iz Slovenije", p("placa", 80_000, 0, 0, { drzava: "SI", porezVani: eur(9_742.08) }), 2832, 9_742.08, 9_742.08, 9_742.08],
  ["plaća iz Mađarske", p("placa", 90_000, 0, 0, { drzava: "HU", porezVani: eur(20_000) }), 2832, 12_574.08, 12_574.08, 12_574.08],
  ["plaća iz Finske", p("placa", 130_000, 0, 0, { drzava: "FI", porezVani: eur(30_000) }), 2400, 20_256, 20_256, 20_256],
  ["plaća iz Nizozemske", p("placa", 80_000, 0, 0, { drzava: "NL", porezVani: eur(9_000) }), 2400, 8_256, 8_256, 8_256],
])("službeni primjer: %s", (_, primitak, niza, obracunato, godisnji, uracunato) => {
  const g = izracunajDohodak(u([primitak]), 2026, opcina(niza), undefined, { odbitak: eur(3_800), granica: eur(210_000), mirovina: { umanjenje: 5000, samoNiza: false } });
  expect(g).toMatchObject({ osnovica: primitak.primitak - eur(45_600), obracunatiPorez: eur(obracunato), godisnjiPorez: eur(godisnji), uracunato: eur(uracunato), razlikaPoreza: 0 });
});

test("plaća i honorar: povrat zbog djece koja nisu bila na poreznoj kartici", () => {
  const g = izracunajDohodak(u([p("placa", 30_000, 6_000, 3_360), p("autor", 2_000, 140, 252)], { uzdrzavani: [dijete(), dijete({ odMjeseca: 7 })], datumRodenja: "1980-05-05" }), 2026, opcina());
  expect(g).toMatchObject({ dohodakPlace: eur(24_000), drugiDohodak: eur(1_260), ukupniDohodak: eur(25_260), odbitakOsnovni: eur(7_200), odbitakUzdrzavani: eur(12 * 300 + 6 * 420), osnovica: eur(11_940), godisnjiPorez: eur(2_388), predujmovi: eur(3_612), razlikaPoreza: eur(-1_224), upozorenja: [] });
  expect(g.prijave).toEqual([{ obrazac: "ZPP-DOH", rok: "2027-03-01", razlozi: ["uzdrzavani"] }]);
});

test("viša stopa ide samo na dio osnovice iznad 60.000 eura", () => {
  const g = izracunajDohodak(u([p("placa", 80_000)]), 2026, opcina(2300, 3300));
  expect(g).toMatchObject({ osnovicaNize: eur(60_000), osnovicaVise: eur(12_800), obracunatiPorez: eur(13_800 + 4_224) });
  expect(izracunajDohodak(u([p("placa", 5_000, 0, 100)]), 2026, opcina())).toMatchObject({ osnovica: 0, godisnjiPorez: 0, razlikaPoreza: eur(-100) });
});

test("odbitak: podijeljeno dijete, invalidnost i deseto dijete", () => {
  const za = (x: Partial<UnosDohotka>) => izracunajDohodak(u([], x), 2026, opcina());
  expect(za({ uzdrzavani: [dijete({ udio: 50 }), dijete({ tko: "clan", invalidnost: "potpuna" })] }).odbitakUzdrzavani).toBe(eur(12 * (150 + 300 + 600)));
  expect(za({ uzdrzavani: Array.from({ length: 11 }, () => dijete()) }).odbitakUzdrzavani).toBe(eur(12 * 6 * (50 + 70 + 100 + 140 + 190 + 250 + 320 + 400 + 490 + 600 + 720)));
  expect(za({ invalidnost: "djelomicna", invalidnostOd: 4 }).odbitakInvalidnost).toBe(eur(9 * 180));
});

test("mladi: umanjenje samo na plaću i samo po nižoj stopi", () => {
  const za = (datumRodenja: string, x: Partial<UnosDohotka> = {}) => izracunajDohodak(u([p("placa", 90_000), p("honorar", 10_000)], { datumRodenja, ...x }), 2026, opcina());
  expect(umanjenje(za("2001-12-31"))).toEqual({ mladi: eur(10_800) });
  expect(umanjenje(za("2000-01-01"))).toEqual({ mladi: eur(5_400) });
  expect(umanjenje(za("1996-01-01"))).toEqual({ mladi: eur(5_400) });
  expect(umanjenje(za("1995-12-31"))).toEqual({});
  expect(umanjenje(za("2000-01-01", { podrucje: true }))).toEqual({ mladi: eur(5_400), podrucje: eur((21_840 * 0.9 - 5_400) / 2) });
  expect(umanjenje(za("2000-01-01", { podrucje: true, povratnik: { drzava: "DE", od: "2020-01-01", do: "2024-01-01" } }))).toEqual({ povratnik: eur(21_840 * 0.9) });
  expect(umanjenje(za("1980-01-01", { hrvi: 40 }))).toEqual({ hrvi: eur(21_840 * 0.9 * 0.4) });
});

test("mirovina: do 2026. pola poreza, a od 2027. bez poreza po nižoj stopi", () => {
  const za = (g: number) => izracunajDohodak(u([p("mirovina", 77_200)]), g, opcina());
  expect(za(2026)).toMatchObject({ obracunatiPorez: eur(15_000), godisnjiPorez: eur(7_500) });
  expect(za(2027)).toMatchObject({ obracunatiPorez: eur(15_000), godisnjiPorez: eur(3_000) });
});

test("inozemni porez uračunava se po državi, uz potvrdu i najviše do hrvatskog", () => {
  const primici = [p("placa", 20_000), p("placa", 10_000, 0, 0, { drzava: "SI", porezVani: eur(3_000) }), p("honorar", 11_000, 0, 0, { drzava: "US", valuta: "USD", tecaj: 1_100_000, porezVani: eur(550) }), p("placa", 5_000, 0, 0, { drzava: "AT", porezVani: eur(900), potvrda: "nema" }), p("placa", 40_000, 0, 0, { drzava: "DE", metoda: "I", porezVani: eur(9_000) })];
  const g = izracunajDohodak(u(primici), 2026, opcina());
  expect(g).toMatchObject({ ukupniDohodak: eur(45_000), izuzetiDohodak: eur(40_000), godisnjiPorez: eur(7_560), uracunato: eur(2_180), razlikaPoreza: eur(5_380) });
  expect(g.inozemni.map((x) => [x.drzava, x.najviseUracunato, x.uracunato, x.bezPotvrde])).toEqual([["SI", eur(1_680), eur(1_680), 0], ["US", eur(1_680), eur(500), 0], ["AT", eur(840), 0, eur(900)]]);
  expect(g.prijave.map((x) => [x.obrazac, x.rok])).toEqual([["INO-DOH", "2027-02-01"], ["ZPP-DOH", "2027-03-01"]]);
  expect(g.upozorenja.join(" ")).toMatch(/Austrija: dio poreza nema potvrdu.*Izuzeti dohodak/s);
});

test("dva primitka iz iste države dijele jedno ograničenje, a izuzeta mirovina ne ide na INO-DOH", () => {
  const g = izracunajDohodak(u([p("placa", 10_000, 0, 0, { porezVani: 100_01 }), p("nadzor", 10_000, 0, 0, { porezVani: 200_00 })]), 2026, opcina());
  expect(g.inozemni).toHaveLength(1);
  expect(g.primici.map((x) => x.uracunato)).toEqual([100_01, 200_00]);
  expect(izracunajDohodak(u([p("mirovina", 10_000, 0, 0, { drzava: "DE", metoda: "I" })]), 2026, opcina()).prijave).toEqual([]);
  expect(izracunajDohodak(u([p("placa", 10_000, 0, 0, { drzava: "DE" })]), 2026, opcina()).upozorenja.join(" ")).toContain("metoda je drukčija");
});

test("darovanja se priznaju do 2 % primitaka", () => {
  expect(izracunajDohodak(u([p("placa", 50_000, 10_000)], { darovano: eur(1_500), zdravstveno: eur(300) }), 2026, opcina())).toMatchObject({ darovano: eur(1_000), odbitak: eur(8_500), osnovica: eur(31_500) });
});

test("bez općine računa se s uobičajenim stopama, uz upozorenje", () => {
  const g = izracunajDohodak(u([p("placa", 10_000)]), 2026, null, "2026-06-01");
  expect(g).toMatchObject({ nizaStopa: 2000, opcina: null });
  expect(g.upozorenja).toHaveLength(3);
});

test("stope općina iz tablica Porezne uprave", () => {
  expect(stopeOpcine("01333", 2026)).toEqual({ sifra: "01333", naziv: "Zagreb", racun: "HR1110010051713312009", niza: 2300, visa: 3300 });
  expect([2025, 2026, 2027].map((g) => stopeOpcine("03735", g)?.niza)).toEqual([2200, 2000, 2000]);
  expect([stopeOpcine("99999", 2026), stopeOpcine("01333", 2024)]).toEqual([null, null]);
  expect(Object.keys(PROPISI_DOHOTKA).every((g) => stopeOpcine("01333", Number(g)))).toBe(true);
});

test("neispravan unos se odbija", () => {
  const ne = (x: UnosDohotka, poruka: string, g = 2026) => expect(() => provjeriDohodak(x, g)).toThrow(poruka);
  ne(u([]), "Aldo nema propise", 2020);
  ne(u([p("placa", 1, 2)]), "doprinosi su veći");
  ne(u([p("placa", 1, 0, 0, { drzava: "XX" })]), "nije na popisu");
  ne(u([p("placa", 1, 0, 0, { tecaj: 2_000_000 })]), "Tečaj nije ispravan");
  ne(u([], { uzdrzavani: [dijete({ odMjeseca: 5, doMjeseca: 3 })] }), "Zadnji mjesec");
  ne(u([], { uzdrzavani: [dijete({ oib: "11111111119" }), dijete({ oib: "11111111119" })] }), "dvaput");
});

test("oznake država", () => {
  expect(["US", "SI", "BG", "HU"].map(oznakaDrzave)).toEqual(["99840", "99705", "99100", "99348"]);
  const brojevi = Object.values(DRZAVE).map((d) => d.broj);
  expect(new Set(brojevi).size).toBe(brojevi.length);
});

test("obrasci nose upisane primitke, a Claude bez pristupa osobnim podacima ne vidi imena članova", async () => {
  const mapa = mkdtempSync(join(tmpdir(), "aldo-")), ured = new SqliteUred(mapa);
  try {
    const [ana, claude, klijent] = [await ured.dodajKorisnika("Ana", "osoba"), await ured.dodajKorisnika("Claude", "agent"), await ured.dodajTvrtku({ naziv: "Žana Čačić", vrsta: "pojedinac" })];
    await ured.dajPristup(ana, klijent);
    await ured.dajPristup(claude, klijent, "predlaze");
    const k = await ured.knjige(ana, klijent);
    expect(await k.godisnjiDohodak(2026)).toBeNull();
    await napuniPojedinca(k, ana, "Žana Čačić", "2026-12-22");
    const unos = (await k.godisnjiDohodak(2026))!, osoba = (await k.osobniPodaci())!, g = izracunajDohodak(unos, 2026, stopeOpcine(osoba.opcina, 2026), "2026-12-22");
    const tekst = async (b: Uint8Array) => {
      const d = await getDocument({ data: new Uint8Array(b), verbosity: 0 }).promise, t: string[] = [];
      for (let i = 1; i <= d.numPages; i++) t.push((await (await d.getPage(i)).getTextContent()).items.map((x) => ("str" in x ? x.str : "")).join(""));
      await d.loadingTask.destroy();
      return t.join("").replace(/\s+/g, "");
    };
    const ino = await tekst(await obrazacInoDoh(unos, g, osoba)), zpp = await tekst(await obrazacZppDoh(unos, g, osoba));
    for (const x of ["INO-DOH", osoba.oib, "99705", "6.500,00", "811,20"]) expect(ino).toContain(x);
    for (const x of ["ZPP-DOH", osoba.oib, unos.uzdrzavani[0]!.ime.replace(/\s/g, "")]) expect(zpp).toContain(x);

    const procitaj = async (osobni: boolean) => JSON.stringify(await alatiZa(ured, { id: claude, ime: "Claude", vrsta: "agent", administrator: false, osobni } as any).pozovi("dohodak_godina", { tvrtkaId: klijent, godina: 2026 }));
    expect(await procitaj(false)).not.toContain(unos.uzdrzavani[0]!.ime);
    expect(await procitaj(false)).toContain('"porezVani":811.2');
    expect(await procitaj(true)).toContain(unos.uzdrzavani[0]!.ime);
  } finally { await ured.zatvori(); rmSync(mapa, { recursive: true }); }
});

test("rokovi vode na godišnji porez", () => {
  const r = rokoviPravila({ vrsta: "pojedinac", uSustavuPdv: false, nedostupni: [], kalendar: { oblik: "dobit", dodatne: ["inozemni", "olaksice"] } }, "2027-01-01", "2027-12-31");
  expect(r.filter((x) => x.put?.startsWith("godisnji-porez")).map((x) => `${x.datum} ${x.vrsta}`)).toEqual(expect.arrayContaining(["2027-02-01 ino-doh", "2027-03-01 zpp-doh", "2027-11-30 potvrda-poreza"]));
});
