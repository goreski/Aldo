import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { XMLParser } from "fast-xml-parser";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { afterAll, beforeAll, expect, test } from "vitest";
import { validateXML } from "xmllint-wasm";
import { godisnjiIzvjestaji, pozicijaKonta, provjeriRaspored } from "../src/izvjestaji.ts";
import { joppdTekst, joppdXml, sastaviJoppd } from "../src/joppd.ts";
import type { Knjige, Konto } from "../src/knjige.ts";
import { obrazacGfi } from "../src/obrasci/gfi.ts";
import { ispisPdf } from "../src/obrasci/ispis.ts";
import { obrazacJoppd } from "../src/obrasci/joppd.ts";
import { obrazacPd } from "../src/obrasci/pd.ts";
import { obrazacPdv } from "../src/obrasci/pdv.ts";
import { obrazacZbirna } from "../src/obrasci/zbirna.ts";
import { izracunajPd, pdXml, PRAZAN_PD, predloziKonta, prijavaPd, provjeriPd, redomPd, type UnosPd } from "../src/pd.ts";
import { razdobljePdv, sastaviObrazac } from "../src/pdv.ts";
import { napuniProbu } from "../src/proba.ts";
import type { Postavke } from "../src/racuni.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";

let mapa: string, ured: SqliteUred, k: Knjige, osoba: string, p: Postavke;
const DANAS = "2027-01-10", IZDANJE = { id: "2A0E165C-8194-4fab-befa-50e6ac7c9729", vrijeme: "2027-01-10T09:30:00", autor: "Ana Horvat" };
beforeAll(async () => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  osoba = await ured.dodajKorisnika("Ana Horvat", "osoba");
  const t = await ured.dodajTvrtku({ naziv: "Primjer d.o.o." });
  await ured.dajPristup(osoba, t);
  k = await ured.knjige(osoba, t);
  await napuniProbu(k, osoba, "Primjer d.o.o.", "2026-12-24");
  p = (await k.postavke())!;
});
afterAll(async () => { await ured.zatvori(); rmSync(mapa, { recursive: true }); });

async function greske(xml: string, vrsta: "joppd" | "pd" | "pd-2026"): Promise<string[]> {
  const put = join(import.meta.dirname, "sheme", vrsta), sheme = readdirSync(put).map((fileName) => ({ fileName, contents: readFileSync(join(put, fileName), "utf8") }));
  const glavna = (s: { fileName: string }) => /^Obrazac[A-Z]+-v/.test(s.fileName);
  return (await validateXML({ xml: { fileName: "obrazac.xml", contents: xml }, schema: sheme.filter(glavna), preload: sheme.filter((s) => !glavna(s)) })).errors.map((e) => e.message);
}
async function procitajPdf(b: Uint8Array): Promise<{ stranica: number; tekst: string }> {
  const d = await getDocument({ data: new Uint8Array(b), verbosity: 0 }).promise, t: string[] = [];
  for (let i = 1; i <= d.numPages; i++) t.push((await (await d.getPage(i)).getTextContent()).items.map((x) => ("str" in x ? x.str : "")).join(""));
  const stranica = d.numPages;
  await d.loadingTask.destroy();
  return { stranica, tekst: t.join("").replace(/\s+/g, "") };
}
const citaj = (xml: string) => new XMLParser({ parseTagValue: false }).parse(xml);

test("bilanca i RDG: aktiva je jednaka pasivi, a dobit je ista u oba izvještaja", async () => {
  for (const godina of [2025, 2026]) {
    const g = await godisnjiIzvjestaji(k, godina, DANAS), t = (id: string) => g.tekuca[id] ?? 0;
    expect([g.nerasporedeno, g.upozorenja]).toEqual([[], []]);
    expect(t("aktiva:E")).toBeGreaterThan(0);
    expect(t("aktiva:E")).toBe(t("pasiva:F"));
    expect(t("pasiva:A.VII")).toBe(t("rdg:XIII"));
    expect(t("rdg:XI")).toBe(t("rdg:IX") - t("rdg:X"));
  }
  const [prosla, ova] = [await godisnjiIzvjestaji(k, 2025, DANAS), await godisnjiIzvjestaji(k, 2026, DANAS)];
  expect(ova.prethodna).toEqual(prosla.tekuca);
  expect((await godisnjiIzvjestaji(k, 2026, "2026-12-24")).upozorenja).toEqual(["Godina još traje, pa su izvještaji privremeni."]);
});

test("raspored konta: vrijedi najdulji početak, a zbroj se ne može odabrati", () => {
  const moj = [{ konto: "12", pozicija: "aktiva:C.II.6" }, { konto: "1201", pozicija: "aktiva:C.II.3" }];
  expect([pozicijaKonta("1200", moj)?.pozicija, pozicijaKonta("12015", moj)?.pozicija]).toEqual(["aktiva:C.II.6", "aktiva:C.II.3"]);
  expect(() => provjeriRaspored([{ konto: "12", pozicija: "aktiva:C" }])).toThrow("Na tu poziciju ne mogu se rasporediti konta");
  expect(() => provjeriRaspored([moj[0]!, moj[0]!])).toThrow("dvaput");
});

test("PD: stopa, gubici, darovanja i predujam", () => {
  const u = (x: Partial<UnosPd>): UnosPd => ({ ...PRAZAN_PD, ...x });
  const a = izracunajPd(2026, 5_000_000, 3_000_000, 4_000_000, { 6: 10_000 }, u({ iznosi: { 6: 5_000, 56: 100_000 }, gubici: [{ godina: 2021, iznos: 300_000 }, { godina: 2024, iznos: 200_000 }] }));
  expect([1, 2, 3, 6, 26, 36, 37, 38, 43, 44, 55, 57, 58, 59].map((r) => a.redci[r])).toEqual([5_000_000, 3_000_000, 2_000_000, 15_000, 15_000, 2_015_000, 500_000, 1_515_000, 1000, 151_500, 151_500, 51_500, 0, 12_625]);

  const b = izracunajPd(2026, 1_000_000, 900_000, 0, {}, u({ gubici: [{ godina: 2024, iznos: 200_000 }, { godina: 2021, iznos: 150_000 }] }));
  expect([36, 37, 38, 39, 40, 41, 44].map((r) => b.redci[r])).toEqual([0, 0, 0, 100_000, 350_000, -250_000, 0]);
  expect(b.gubici.filter((g) => g.preneseni && g.godina < 2026).map((g) => [g.godina, g.prestaje, g.zaPrijenos])).toEqual([[2021, 50_000, 0], [2024, 0, 200_000]]);

  const c = izracunajPd(2026, 100_000_001, 0, 1_000_000, {}, u({ darovanja: { opca: 50_000, hrana: 0, primatelji: [], priznato: null } }));
  expect([c.redci["43"], c.darovanja.priznato, c.redci["14"]]).toEqual([1800, 20_000, 30_000]);
  expect(izracunajPd(2026, 100_000_000, 0, 0, {}, PRAZAN_PD).redci["43"]).toBe(1000);

  const s = izracunajPd(2026, 5_000_000, 3_000_000, 0, { "33.a": 20_000 }, u({ iznosi: { "33.a": 30_000, "50.4": 7 } }));
  expect([s.redci["33.a"], s.redci["35"], s.redci["38"], s.redci["50"], s.redci["50.4"]]).toEqual([50_000, 50_000, 1_950_000, 0, undefined]);
  const prije = izracunajPd(2025, 5_000_000, 3_000_000, 0, {}, u({ iznosi: { "33.a": 30_000 } }));
  expect([prije.redci["33.a"], prije.redci["35"]]).toEqual([undefined, 0]);
  expect(() => provjeriPd(u({ iznosi: { "33.a": 1 } }), 2025)).toThrow("Redak 33.a ne postoji");
  expect(() => provjeriPd(u({ konta: [{ redak: "50.4", konto: "4", posto: 1 }] }), 2026)).toThrow("Redak 50.4 ne postoji");
  const konta = [{ broj: "4154", naziv: "Sponzorstva" }, { broj: "4155", naziv: "Sponzorstva za općekorisne svrhe koja umanjuju poreznu osnovicu" }] as Konto[];
  expect([predloziKonta(konta, 2025), predloziKonta(konta, 2026)]).toEqual([[], [{ redak: "33.a", konto: "4155", posto: 100 }]]);
  expect(["34", "33.a", "4", "34.2", "33", "34.1"].sort(redomPd)).toEqual(["4", "33", "33.a", "34", "34.1", "34.2"]);
  expect(() => provjeriPd(u({ gubici: [{ godina: 2020, iznos: 1 }] }), 2026)).toThrow("najviše pet godina");
});

test("PD iz knjiga prolazi službenu shemu, a obrazac nosi iste iznose", async () => {
  expect((await prijavaPd(k, 2026, DANAS)).upozorenja).toHaveLength(2);
  await k.spremiUnosPd(2026, {
    sifraDjelatnosti: "74120", brojZaposlenih: 2, iznosi: { 6: 12_000, "33.a": 3_000, "34.1": 7_000, 56: 200_000 }, konta: [], gubici: [{ godina: 2024, iznos: 150_000 }],
    darovanja: { opca: 50_000, hrana: 0, primatelji: [{ naziv: "Udruga <Šuma>", oib: "12345678903", iznos: 10_000 }], priznato: null },
  }, osoba);
  const d = await prijavaPd(k, 2026, DANAS), g = await godisnjiIzvjestaji(k, 2026, DANAS), xml = pdXml(d, p, IZDANJE);
  expect([d.spremljeno, d.upozorenja, d.redci["1"], d.redci["2"]]).toEqual([true, [], g.tekuca["rdg:IX"], g.tekuca["rdg:X"]]);
  expect(await greske(xml, "pd-2026")).toEqual([]);
  const t = citaj(xml).ObrazacPD.Tijelo;
  expect(t).toMatchObject({ Podatak1: (d.redci["1"]! / 100).toFixed(2), Podatak6: "120.00", Podatak33a: "30.00", Podatak341: "70.00", Podatak56: "2000.00", Primatelji: { Primatelj: { NazivPrimatelja: "Udruga <Šuma>", IznosDarovanja: "100.00" } } });
  expect(() => pdXml({ ...d, godina: 2027 }, p, IZDANJE)).toThrow("nema provjeren obrazac");
  const pdf = await procitajPdf(await obrazacPd(d, p, false));
  expect(pdf.stranica).toBe(5);
  for (const x of ["OBRAZACPD", "33.aUkupaniznossponzorstava", "XI.POVRATPOREZA"]) expect(pdf.tekst).toContain(x);
  expect(pdf.tekst).toContain("Udruga<Šuma>");

  await k.spremiUnosPd(2026, { ...d.unos, iznosi: { 56: 90_000_000 } }, osoba);
  const v = await prijavaPd(k, 2026, DANAS), racun = { ...v, unos: { ...v.unos, povrat: "racun" as const } }, saZahtjevom = pdXml(racun, p, IZDANJE), iznosPovrata = (v.redci["58"]! / 100).toFixed(2);
  expect([v.redci["58"]! > 0, v.upozorenja]).toEqual([true, [expect.stringContaining("Odaberite hoće li se razlika za povrat")]]);
  expect(await greske(saZahtjevom, "pd-2026")).toEqual([]);
  expect(citaj(saZahtjevom).ObrazacPD.Tijelo.PovratPoreza).toEqual({ Povrat: "1", IznosZaPovrat: iznosPovrata, PovratNaRacun: { BrojRacuna: p.iban } });
  expect(pdXml({ ...v, unos: { ...v.unos, povrat: "predujam" } }, p, IZDANJE)).not.toContain("PovratPoreza");
  expect((await procitajPdf(await obrazacPd(racun, p, false))).tekst).toContain(`računzapovrat:${p.iban}`.replace(/\s/g, ""));

  const stara = { ...(await prijavaPd(k, 2025, DANAS)), unos: { ...d.unos, iznosi: {}, gubici: [] } }, xmlStare = pdXml(stara, p, IZDANJE), pdfStare = await procitajPdf(await obrazacPd(stara, p, false));
  expect(await greske(xmlStare, "pd")).toEqual([]);
  expect([xmlStare.includes("v9-0"), xmlStare.includes("Podatak33a"), pdfStare.stranica, pdfStare.tekst.includes("33.a")]).toEqual([true, false, 4, false]);
});

test("JOPPD: XML prolazi službenu shemu, a obrazac ima stranicu A i sve retke stranice B", async () => {
  const [place, postavke, putni] = [await k.place(), (await k.postavkePlaca())!, await k.putni()], datum = place.find((x) => x.temeljnica)!.datumIsplate, j = sastaviJoppd(place, putni, [], datum, 1);
  const podnositelj = { naziv: p.naziv, oib: p.oib, ...postavke.podnositelj };
  const xml = joppdXml(j, podnositelj, IZDANJE), o = citaj(xml).ObrazacJOPPD;
  expect(await greske(xml, "joppd")).toEqual([]);
  expect([o.StranaA.DatumIzvjesca, o.StranaA.OznakaIzvjesca, Number(o.StranaA.BrojRedaka)]).toEqual([datum, j.oznaka, j.redovi.length]);
  expect([o.StranaB.Primatelji.P].flat()).toHaveLength(j.redovi.length);
  expect(o.StranaB.Primatelji.P[0]).toMatchObject({ P17: (j.redovi[0]!.bruto / 100).toFixed(2) });
  expect(xml).not.toContain("<P18>");
  const puno = { ...j, redovi: Array.from({ length: 30 }, () => j.redovi[0]!) }, pdf = await procitajPdf(await obrazacJoppd(puno, podnositelj, "Ana Horvat"));
  expect(pdf.stranica).toBe(2 + 3);
  expect(pdf.tekst).toContain(j.oznaka);
  expect(pdf.tekst.split(j.redovi[0]!.oib).length - 1).toBeGreaterThanOrEqual(30);
});

test("JOPPD od 1. veljače 2027.: osnovna plaća, prekovremeni i bolovanje, i za ranije isplate", async () => {
  const place = structuredClone(await k.place()), postavke = (await k.postavkePlaca())!, p1 = place.find((x) => x.temeljnica)!, podnositelj = { naziv: p.naziv, oib: p.oib, ...postavke.podnositelj };
  Object.assign(p1.redovi![0]!, { osnovna: 130_000, prekovremeni: 12, bolovanje: 16 });
  for (const polje of ["osnovna", "prekovremeni", "bolovanje"] as const) delete p1.redovi![1]![polje];
  const slozi = (danas: string) => sastaviJoppd(place, [], [], p1.datumIsplate, 2, danas);
  expect([slozi("2027-01-31").novi, slozi("2027-02-01").novi]).toEqual([false, true]);
  const j = slozi("2027-02-01"), xml = joppdXml(j, podnositelj, IZDANJE), redovi = citaj(xml).ObrazacJOPPD.StranaB.Primatelji.P as Record<string, string>[];
  expect(await greske(xml, "joppd")).toEqual([]);
  expect(redovi.map((r) => [r.P61, r.P17, r.P18, r.P19])).toEqual([["0001", "1300.00", "12", "16"], ["0000", "0.00", "0", "0"], ["0001", (p1.redovi![1]!.radnik.bruto / 100).toFixed(2), "0", "0"], ["0000", "0.00", "0", "0"]]);
  expect(() => joppdTekst(j, podnositelj, { podnositelj }, IZDANJE)).toThrow("Preuzmite XML");
  const [novi, stari] = [await procitajPdf(await obrazacJoppd(j, podnositelj, "Ana Horvat")), await procitajPdf(await obrazacJoppd(slozi("2027-01-31"), podnositelj, "Ana Horvat"))];
  expect([novi, stari].map((x) => [x.tekst.includes("18.Odrađeniprekovremeni"), x.tekst.includes("19.Neodrađeni"), x.tekst.includes("17.Osnovna")])).toEqual([[true, true, true], [false, false, false]]);
});

test("obrasci PDV, ZP, PDV-S, bilanca i RDG nose nazive i iznose", async () => {
  const r = razdobljePdv("2026-03"), obrazac = sastaviObrazac([], [{ redak: "II.3", vrijednost: 1_234_567, porez: 308_642, opis: "x" }]);
  expect((await procitajPdf(await obrazacPdv(r, { obrazac, poNaplati: true }, p, { povrat: "racun", sastavio: "Ana Horvat", nacrt: false }))).tekst).toMatch(/12\.345,67.*3\.086,42/);
  for (const vrsta of ["zp", "pdv-s"] as const) {
    const z = await procitajPdf(await obrazacZbirna(vrsta, r, [{ partner: "Muster", porezniBroj: "DE123456789", drzava: "DE", dobra: 100_001, usluge: 20_002 }], p, "Ana Horvat"));
    expect(z.tekst).toContain("1.000,01");
    expect(z.tekst).toContain("123456789");
  }
  const g = await godisnjiIzvjestaji(k, 2026, DANAS);
  expect((await procitajPdf(await obrazacGfi("bilanca", g, p, "Ana Horvat"))).tekst).toContain("PLAĆENITROŠKOVI");
  expect((await procitajPdf(await obrazacGfi("rdg", g, p, "Ana Horvat"))).tekst).toContain("POSLOVNIPRIHODI");
});

test("ispis ekrana čuva tekst i broj stranica", async () => {
  const t = (tekst: string) => [{ v: "t" as const, x: 20, y: 40, t: tekst, vel: 12, tezina: 400, boja: "#000000" }, { v: "r" as const, x: 20, y: 60, w: 100, h: 1, boja: "#cccccc" }, { v: "p" as const, p: "M0 0h10v10z", m: [1, 0, 0, 1, 20, 80] as [number, number, number, number, number, number], boja: "#000000" }];
  expect(await procitajPdf(await ispisPdf("Popis čšž", [t("Prva čćšžđ"), t("Druga")]))).toMatchObject({ stranica: 2, tekst: expect.stringMatching(/Prvačćšžđ.*Druga/) });
});
