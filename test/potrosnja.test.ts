import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { XMLParser } from "fast-xml-parser";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { afterEach, beforeEach, expect, test } from "vitest";
import { validateXML } from "xmllint-wasm";
import { gotoviPlan, ucitajPlan } from "../src/kontniPlan.ts";
import type { Knjige } from "../src/knjige.ts";
import { obrazacPotrosnja } from "../src/obrasci/potrosnja.ts";
import { mjesecPotrosnje, potrosnjaXml, pregledajPotrosnju } from "../src/potrosnja.ts";
import { izdajRacun, type NoviIzlazni, type Postavke, type StavkaIzlaznog } from "../src/racuni.ts";
import { izvediRadnju } from "../src/server/alati.ts";
import { radnje } from "../src/server/radnje.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";

const POSTAVKE: Postavke = {
  naziv: "Kavana <Primjer> d.o.o.", oib: "12345678903", adresa: "Ulica 1", postanskiBroj: "53270", mjesto: "Senj", iban: "HR1210010051863000160", uSustavuPdv: true, poNaplati: false, prostor: "1", uredaj: "1", rokPlacanja: 15,
  porezNaPotrosnju: 300, opcina: "03875", ispostava: "3405",
  konta: { kupci: "1201", dobavljaci: "2200", prihod: "7510", banka: "1000", pdv: { 25: "2401", 13: "2402", 5: "2403" }, pretporez: { 25: "1401", 13: "1402", 5: "1403" } },
};
const IZDANJE = { id: "2a0e165c-8194-4fab-befa-50e6ac7c9729", vrijeme: "2026-04-05T09:30:00", autor: "Ana Horvat" }, DANAS = "2026-12-31";
const pice = (kolicina: number, cijena: number): StavkaIzlaznog => ({ naziv: "Pivo", jm: "kom", kolicina: kolicina * 1000, cijena: cijena * 100, pdv: "25", pnp: true });
const hrana: StavkaIzlaznog = { naziv: "Sendvič", jm: "kom", kolicina: 1000, cijena: 50_000, pdv: "13" };

let mapa: string, ured: SqliteUred, k: Knjige, osoba: string, tvrtkaId: string, kupac: string;
beforeEach(async () => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  [osoba, tvrtkaId] = [await ured.dodajKorisnika("Ana Horvat", "osoba"), await ured.dodajTvrtku({ naziv: "Kavana" })];
  await ured.dajPristup(osoba, tvrtkaId);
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

const izdaj = (datum: string, x: Partial<NoviIzlazni> = {}) => izdajRacun(k, osoba, { partnerId: kupac, datum, dospijece: datum, stavke: [pice(1, 117), hrana], ...x });
const pregled = (mjesec: string, danas = DANAS) => pregledajPotrosnju(k, mjesec, danas);
const zovi = async (ime: string, u: object): Promise<any> => izvediRadnju(ured, (await ured.korisnici()).find((x) => x.id === osoba)!, radnje.find((r) => r.ime === ime)!, { tvrtkaId, ...u });
async function greske(xml: string): Promise<string[]> {
  const put = join(import.meta.dirname, "sheme", "pp-mi-po"), sheme = readdirSync(put).map((fileName) => ({ fileName, contents: readFileSync(join(put, fileName), "utf8") }));
  const glavna = (s: { fileName: string }) => /^Obrazac[A-Z]+-v/.test(s.fileName);
  return (await validateXML({ xml: { fileName: "obrazac.xml", contents: xml }, schema: sheme.filter(glavna), preload: sheme.filter((s) => !glavna(s)) })).errors.map((e) => e.message);
}

test("rokovi: obrazac do 20., uplata do kraja idućeg mjeseca", () => {
  expect(mjesecPotrosnje("2026-12")).toEqual({ oznaka: "2026-12", od: "2026-12-01", do: "2026-12-31", rok: "2027-01-20", rokUplate: "2027-01-31" });
  expect(mjesecPotrosnje("2027-01")).toMatchObject({ rok: "2027-02-20", rokUplate: "2027-02-28" });
  expect(() => mjesecPotrosnje("2026-13")).toThrow("Mjesec pišite");
});

test("u obrazac ulazi samo piće, po datumu isporuke, a porez se računa na zbroj", async () => {
  await izdaj("2026-03-10");
  await izdaj("2026-03-20");
  await izdaj("2026-04-01", { datumIsporuke: "2026-03-31" });
  await izdaj("2026-04-02", { stavke: [hrana] });
  const d = await pregled("2026-03");
  expect(d).toMatchObject({ redci: [{ opcina: "03875", naziv: "Senj", objekata: 1, osnovica: 351, postotak: 300, porez: 11 }], osnovica: 351, porez: 11, naplaceno: 12, upozorenja: [] });
  expect(d.racuni.map((r) => r.oznaka)).toEqual(["1-1-1", "2-1-1", "3-1-1"]);
  expect(await pregled("2026-04")).toMatchObject({ redci: [{ objekata: 1, osnovica: 0, porez: 0 }], racuni: [] });
  expect((await pregled("2026-04", "2026-04-15")).upozorenja).toEqual(["Mjesec još traje, pa se iznosi mogu promijeniti."]);
});

test("druga stopa, drugi objekt i druga općina: račun pamti kakvi su bili", async () => {
  const { id } = await izdaj("2026-03-10", { stavke: [pice(10, 200)] });
  await k.spremiPostavke({ ...POSTAVKE, prostor: "2" });
  await izdaj("2026-03-11", { stavke: [pice(1, 1000)] });
  await k.spremiPostavke({ ...POSTAVKE, prostor: "3", opcina: "01333", porezNaPotrosnju: 200 });
  await izdaj("2026-03-12", { stavke: [pice(1, 5000)] });
  await izdaj("2026-03-13", { ispravlja: id, stavke: [pice(-5, 200)] });
  expect(await pregled("2026-03")).toMatchObject({
    redci: [{ opcina: "03875", objekata: 3, osnovica: 2_000, postotak: 300, porez: 60 }, { opcina: "01333", naziv: "Zagreb", objekata: 1, osnovica: 5_000, postotak: 200, porez: 100 }], objekata: 4, osnovica: 7_000, porez: 160,
  });
});

test("XML prolazi službenu shemu, a obrazac nosi iste iznose", async () => {
  await izdaj("2026-03-10", { stavke: [pice(100, 1000)] });
  const d = await pregled("2026-03"), xml = potrosnjaXml(d, POSTAVKE, IZDANJE);
  expect(await greske(xml)).toEqual([]);
  expect((await greske(xml.replace("<SifraOpcineGrada>03875", "<SifraOpcineGrada>3875"))).length).toBeGreaterThan(0);
  const o = new XMLParser({ parseTagValue: false }).parse(xml).ObrazacPPMIPO;
  expect(o.Zaglavlje).toMatchObject({ Razdoblje: { DatumOd: "2026-03-01", DatumDo: "2026-03-31" }, Ispostava: "3405" });
  expect(o.Tijelo).toEqual({
    Obracuni: { Obracun: { RedniBroj: "1", SifraOpcineGrada: "03875", NazivOpcineGrada: "SENJ", BrojObjekata: "1", Osnovica: "1000.00", Stopa: "3.00", Porez: "30.00" } },
    ObracuniUkupno: { UkBrojObjekata: "1", UkOsnovica: "1000.00", UkPorez: "30.00" },
  });
  const pdf = await getDocument({ data: new Uint8Array(await obrazacPotrosnja(d, POSTAVKE, false)), verbosity: 0 }).promise, tekst = (await (await pdf.getPage(1)).getTextContent()).items.map((x) => ("str" in x ? x.str : "")).join("").replace(/\s+/g, "");
  expect([pdf.numPages, tekst.includes("Kavana<Primjer>d.o.o.")]).toEqual([1, true]);
  expect(tekst).toMatch(/ZAMJESEC03GODINE2026\..*03875Senj11\.000,003%30,00.*UKUPNO:11\.000,0030,00/);
  await pdf.loadingTask.destroy();
  expect(await greske(potrosnjaXml(await pregled("2026-05"), POSTAVKE, IZDANJE))).toEqual([]);
});

test("što nedostaje ili ne može u obrazac piše jasno", async () => {
  const { opcina: _, ...bezOpcine } = POSTAVKE;
  await k.spremiPostavke(bezOpcine);
  const { id } = await izdaj("2026-03-10", { stavke: [pice(1, 1000)] });
  const d = await pregled("2026-03");
  expect(d.upozorenja).toEqual([expect.stringContaining("odaberite općinu ili grad")]);
  expect(() => potrosnjaXml(d, bezOpcine, IZDANJE)).toThrow("odaberite općinu ili grad");
  await k.spremiPostavke(POSTAVKE);
  expect(await pregled("2026-03")).toMatchObject({ redci: [{ opcina: "03875" }], upozorenja: [] });
  expect(() => potrosnjaXml(d, { ...POSTAVKE, ispostava: undefined }, IZDANJE)).toThrow("šifru ispostave");
  await izdaj("2026-04-10", { ispravlja: id, stavke: [pice(-1, 1000)] });
  const minus = await pregled("2026-04");
  expect(minus.upozorenja).toEqual([expect.stringContaining("ne prima minus")]);
  expect(() => potrosnjaXml(minus, POSTAVKE, IZDANJE)).toThrow("ne prima minus");
});

test("porez knjižen temeljnicom se javlja, a uplata ne", async () => {
  const knjizi = (datum: string, a: string, b: string, iznos: number) => k.proknjizi({ datum, opis: "Utržak", isprava: "1", stavke: [{ konto: a, duguje: iznos }, { konto: b, potrazuje: iznos }], predlozioId: osoba, odobrioId: osoba });
  await izdaj("2026-03-10");
  await knjizi("2026-03-31", "1000", "2460", 1_500);
  await knjizi("2026-04-20", "2460", "1000", 1_500);
  expect((await pregled("2026-03")).upozorenja).toEqual(["Na kontu 2460 temeljnicama je knjiženo još 15,00 poreza. Toga nema na računima, pa ni u obrascu."]);
  expect((await pregled("2026-04")).upozorenja).toEqual([]);
});

test("agent čita iste podatke, a datoteka za mjesec koji traje se ne radi", async () => {
  await izdaj("2026-03-10", { stavke: [pice(100, 1000)] });
  expect(await k.stanje()).toMatchObject({ potrosnja: true });
  const g = await zovi("potrosnja_godina", { godina: 2026 });
  expect(g).toMatchObject({ obveznik: true });
  expect(g.mjeseci[2]).toMatchObject({ oznaka: "2026-03", rok: "2026-04-20", osnovica: 100_000, porez: 3_000, traje: false });
  expect((await zovi("potrosnja_datoteka", { mjesec: "2026-03" })).naziv).toBe("PP-MI-PO-2026-03.xml");
  await expect(zovi("potrosnja_datoteka", { mjesec: "2099-01" })).rejects.toThrow("Mjesec još traje");
  expect(radnje.filter((r) => r.alat && r.ime.startsWith("potrosnja")).map((r) => r.ime)).toEqual(["potrosnja_godina", "potrosnja_mjesec"]);
});
