import { createCanvas } from "@napi-rs/canvas";
import { zipSync } from "fflate";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { komuPripada, obradi, prepoznaj } from "../src/dokumenti.ts";
import type { Knjige } from "../src/knjige.ts";
import { pregledajPaket } from "../src/paket.ts";
import { zaAgenta } from "../src/server/radnjeDokumenata.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import { procitajERacun } from "../src/uvoz/eracun.ts";
import { brojTocaka } from "../src/uvoz/slika.ts";
import { procitajTablicu } from "../src/uvoz/tablica.ts";

const b = (t: string) => new TextEncoder().encode(t);
const [NAS, DOBAVLJAC, TRECI] = ["12345678903", "11111111119", "22222222226"];
interface Izmjene { oznaka?: string; izdavatelj?: string; primatelj?: string; ukupno?: string; vrsta?: "Invoice" | "CreditNote"; ispravlja?: string; porezi?: [string, string, string, string][]; dodatak?: string }
const racun = ({ oznaka = "15-1-1", izdavatelj = DOBAVLJAC, primatelj = NAS, ukupno = "125.00", vrsta = "Invoice", ispravlja, porezi = [["S", "25", "100.00", "25.00"]], dodatak = "" }: Izmjene = {}) => b(`<?xml version="1.0" encoding="UTF-8"?>
<${vrsta} xmlns="urn:oasis:names:specification:ubl:schema:xsd:${vrsta}-2" xmlns:cac="urn:cac" xmlns:cbc="urn:cbc">${dodatak}
<cbc:ID>${oznaka}</cbc:ID><cbc:IssueDate>2026-12-01</cbc:IssueDate><cbc:DueDate>2026-12-15</cbc:DueDate><cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>
${ispravlja ? `<cac:BillingReference><cac:InvoiceDocumentReference><cbc:ID>${ispravlja}</cbc:ID></cac:InvoiceDocumentReference></cac:BillingReference>` : ""}
<cac:AccountingSupplierParty><cac:Party><cbc:EndpointID schemeID="9934">${izdavatelj}</cbc:EndpointID><cac:PostalAddress><cbc:StreetName>Izmišljena 5</cbc:StreetName><cbc:CityName>Split</cbc:CityName><cbc:PostalZone>21000</cbc:PostalZone><cac:Country><cbc:IdentificationCode>HR</cbc:IdentificationCode></cac:Country></cac:PostalAddress>
<cac:PartyTaxScheme><cbc:CompanyID>HR${izdavatelj}</cbc:CompanyID></cac:PartyTaxScheme><cac:PartyLegalEntity><cbc:RegistrationName>Mreža &amp; sinovi d.o.o.</cbc:RegistrationName></cac:PartyLegalEntity></cac:Party></cac:AccountingSupplierParty>
<cac:AccountingCustomerParty><cac:Party><cac:PartyTaxScheme><cbc:CompanyID>HR${primatelj}</cbc:CompanyID></cac:PartyTaxScheme><cac:PartyLegalEntity><cbc:RegistrationName>Primjer</cbc:RegistrationName></cac:PartyLegalEntity></cac:Party></cac:AccountingCustomerParty>
<cac:TaxTotal>${porezi.map(([k, s, o, p]) => `<cac:TaxSubtotal><cbc:TaxableAmount currencyID="EUR">${o}</cbc:TaxableAmount><cbc:TaxAmount currencyID="EUR">${p}</cbc:TaxAmount><cac:TaxCategory><cbc:ID>${k}</cbc:ID><cbc:Percent>${s}</cbc:Percent></cac:TaxCategory></cac:TaxSubtotal>`).join("")}</cac:TaxTotal>
<cac:LegalMonetaryTotal><cbc:TaxInclusiveAmount currencyID="EUR">${ukupno}</cbc:TaxInclusiveAmount><cbc:PayableAmount currencyID="EUR">${ukupno}</cbc:PayableAmount></cac:LegalMonetaryTotal>
<cac:${vrsta}Line><cac:Item><cbc:Name>Internet</cbc:Name></cac:Item></cac:${vrsta}Line></${vrsta}>`);
const izvod = (broj: string, pocetno = "100.00", zavrsno = "95.50") => b(`<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.02"><BkToCstmrStmt><Stmt><LglSeqNb>${broj}</LglSeqNb><Acct><Id><IBAN>HR1210010051863000160</IBAN></Id></Acct>
${[["OPBD", pocetno], ["CLBD", zavrsno]].map(([v, i]) => `<Bal><Tp><CdOrPrtry><Cd>${v}</Cd></CdOrPrtry></Tp><Amt Ccy="EUR">${i}</Amt><CdtDbtInd>CRDT</CdtDbtInd><Dt><Dt>2026-12-0${broj}</Dt></Dt></Bal>`).join("")}
<Ntry><Amt Ccy="EUR">4.50</Amt><CdtDbtInd>DBIT</CdtDbtInd><Sts>BOOK</Sts><BookgDt><Dt>2026-12-0${broj}</Dt></BookgDt><AddtlNtryInf>Naknada</AddtlNtryInf></Ntry></Stmt></BkToCstmrStmt></Document>`);
const pdf = (retci: string[]) => {
  const s = `BT /F1 12 Tf 50 700 Td ${retci.map((r) => `(${r}) Tj 0 -20 Td`).join(" ")} ET`;
  return b(`%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n4 0 obj<</Length ${s.length}>>stream\n${s}\nendstream endobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>`);
};

let mapa: string, ured: SqliteUred, k: Knjige, osoba: string, tvrtka: string;
beforeEach(async () => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  osoba = await ured.dodajKorisnika("Ana", "osoba");
  tvrtka = await ured.dodajTvrtku({ naziv: "Primjer", oib: NAS });
  await ured.dajPristup(osoba, tvrtka);
  k = await ured.knjige(osoba, tvrtka);
  await k.dodajKonta(["1000", "1201", "1400", "2200", "2400", "4100", "4650", "7510"].map((broj) => ({ broj, naziv: `Konto ${broj}` })));
  const stope = (x: string) => ({ 25: x, 13: x, 5: x });
  await k.spremiPostavke({
    naziv: "Primjer", oib: NAS, adresa: "Ulica 1", postanskiBroj: "10000", mjesto: "Zagreb", iban: "HR1723600001101234565", uSustavuPdv: true, poNaplati: false, prostor: "1", uredaj: "1", rokPlacanja: 15,
    konta: { kupci: "1201", dobavljaci: "2200", prihod: "7510", banka: "1000", pdv: stope("2400"), pretporez: stope("1400"), pdvPrijenos: "2400", pretporezPrijenos: "1400" },
  });
});
afterEach(async () => { await ured.zatvori(); rmSync(mapa, { recursive: true }); });

const dodaj = async (naziv: string, s: Uint8Array) => (await k.dodajDokument(naziv, s, osoba, prepoznaj(naziv, s))).id;
const kreni = (u: { dokumentIds?: string[]; konto?: string } = {}) => obradi(k, osoba, { danas: "2026-12-23", nedostupni: [], ...u });
const stanje = async (id: string) => (await k.dokumenti()).find((d) => d.id === id)!;
const odobri = async (id: string) => {
  const { pregled, zaUpis } = await pregledajPaket(k, (await k.paket(id))!);
  expect(pregled.greske).toEqual([]);
  await k.odobriPaket(id, osoba, zaUpis);
};

test("vrstu određuje sadržaj, a ne naziv", () => {
  expect([["a.xml", racun()], ["b.txt", izvod("1")], ["c", pdf(["x"])], ["d.csv", b("a;b")], ["e.jpg", Uint8Array.of(0xff, 0xd8, 0xff, 0xe0)], ["f.heic", b("ftypheic")], ["g.xml", b("<html/>")]].map(([n, s]) => prepoznaj(n as string, s as Uint8Array)))
    .toEqual(["eracun", "izvod", "pdf", "tablica", "slika", "ostalo", "ostalo"]);
});

test("eRačun: za novog dobavljača pita konto, a zatim ga pamti", async () => {
  const [a, c] = [await dodaj("a.xml", racun()), await dodaj("c.xml", racun({ oznaka: "16-1-1" }))];
  expect(await kreni()).toMatchObject({ paketId: null });
  expect(await stanje(a)).toMatchObject({ stanje: "pitanje", traziKonto: true, biljeska: "Prvi račun dobavljača Mreža & sinovi d.o.o.: Internet. Na koji konto ide?" });
  const { paketId } = await kreni({ dokumentIds: [a], konto: "4100" });
  expect(await stanje(c)).toMatchObject({ stanje: "provjera", paketId });
  await odobri(paketId!);
  expect(await stanje(a)).toMatchObject({ stanje: "proknjizen" });
  expect(await k.partneri()).toMatchObject([{ naziv: "Mreža & sinovi d.o.o.", oib: DOBAVLJAC, mjesto: "Split" }]);
  expect((await k.racuni("ulazni", { od: "2026-12-01", do: "2026-12-31" })).map((r) => [r.oznaka, r.iznos, r.dospijece])).toEqual(expect.arrayContaining([["15-1-1", 12_500, "2026-12-15"], ["16-1-1", 12_500, "2026-12-15"]]));

  const d = await dodaj("d.xml", racun({ oznaka: "17-1-1", porezi: [["S", "25", "100.0000", "25.00"], ["S", "13", "10.00", "1.30"]], ukupno: "136.30" }));
  const novi = await kreni();
  expect((await k.paket(novi.paketId!))!.prijedlozi).toMatchObject([{ vrsta: "racun", dokumentId: d, podaci: { stavke: [{ konto: "4100", pdv: "25", odbitakPosto: 100 }, { konto: "4100", pdv: "13", pdvIznos: 130 }] } }]);
  await k.odbaciPaket(novi.paketId!, osoba);
  expect(await stanje(d)).toMatchObject({ stanje: "spremljen", biljeska: "Prijedlog je odbačen" });
});

test("eRačun koji nije jasan ne pogađa se", async () => {
  const slucajevi: [Izmjene, string, string][] = [
    [{ izdavatelj: NAS, primatelj: DOBAVLJAC }, "pitanje", "izdala vaša tvrtka"], [{ primatelj: TRECI }, "pitanje", "glasi na drugog kupca"], [{ ukupno: "130.00" }, "pitanje", "Na koji konto"],
  ];
  for (const [x, s, t] of slucajevi) {
    const id = await dodaj("x.xml", racun(x));
    await kreni();
    expect(await stanje(id)).toMatchObject({ stanje: s, biljeska: expect.stringContaining(t) });
    if (x.ukupno) { await kreni({ dokumentIds: [id], konto: "4100" }); expect(await stanje(id)).toMatchObject({ stanje: "ceka", biljeska: "Zbroj po stopama PDV-a ne odgovara ukupnom iznosu računa" }); }
  }
  const p = await dodaj("p.xml", racun({ oznaka: "P", porezi: [["AE", "0", "100.00", "0.00"]], ukupno: "100.00" }));
  const { paketId } = await kreni({ dokumentIds: [p], konto: "4100" });
  expect((await k.paket(paketId!))!.prijedlozi.at(-1)).toMatchObject({ podaci: { stavke: [{ pdv: "prijenos", stopa: 25 }] }, pitanje: expect.stringContaining("prijenosom porezne obveze") });
  await odobri(paketId!);
  const opet = await dodaj("opet.xml", racun({ oznaka: "P", porezi: [["AE", "0", "100.00", "0.00"]], ukupno: "100.00", dodatak: "<!-- -->" }));
  await kreni();
  expect(await stanje(opet)).toMatchObject({ stanje: "spremljen", biljeska: "Račun je već u Aldu" });
});

test("odobrenje se veže na račun koji ispravlja", async () => {
  const o = (ispravlja?: string) => racun({ vrsta: "CreditNote", oznaka: `O${ispravlja}`, ispravlja, ukupno: "12.50", porezi: [["S", "25", "10.00", "2.50"]] });
  const a = await dodaj("a.xml", racun());
  await odobri((await kreni({ dokumentIds: [a], konto: "4100" })).paketId!);
  const [dobro, lose] = [await dodaj("d.xml", o("15-1-1")), await dodaj("l.xml", o("99-1-1"))];
  await odobri((await kreni()).paketId!);
  expect(await stanje(dobro)).toMatchObject({ stanje: "proknjizen" });
  expect(await stanje(lose)).toMatchObject({ stanje: "ceka", biljeska: expect.stringContaining("nije u knjigama") });
  expect(await k.otvoreneStavke("2026-12-31")).toMatchObject([{ veza: "15-1-1/2026", saldo: -11_250 }]);
});

test("izvod: konto računa u banci pita se jednom", async () => {
  const [a, c] = [await dodaj("1.xml", izvod("1")), await dodaj("2.xml", izvod("2", "95.50", "91.00"))];
  await kreni();
  expect(await stanje(c)).toMatchObject({ stanje: "pitanje", traziKonto: true });
  await kreni({ dokumentIds: [a], konto: "1000" });
  expect([(await stanje(a)).stanje, (await stanje(c)).stanje]).toEqual(["provjera", "provjera"]);
  expect(await k.izvodi()).toMatchObject([{ broj: "2", konto: "1000" }, { broj: "1" }]);
  const opet = await dodaj("opet.xml", b(`${new TextDecoder().decode(izvod("1"))} `));
  await kreni();
  expect(await stanje(opet)).toMatchObject({ stanje: "spremljen", biljeska: "Izvod je već u Aldu" });
});

test("isključeni modul ne dobiva prijedloge, a slika i tablica čekaju agenta", async () => {
  const i = await dodaj("1.xml", izvod("1")), t = await dodaj("t.csv", b("a;b\n1;2"));
  await kreni({ nedostupni: ["novac", "budzet"] } as object);
  expect([(await stanje(i)).stanje, (await stanje(t)).stanje, (await k.izvodi()).length]).toEqual(["ceka", "ceka", 0]);
});

test("klijent se prepoznaje po OIB-u ili IBAN-u, a dvojbeni ostaje nepoznat", async () => {
  const klijenti = [{ id: "nas", oib: NAS, ibani: ["HR1210010051863000160"] }, { id: "drugi", oib: DOBAVLJAC, ibani: [] }];
  expect(await komuPripada("eracun", racun(), klijenti)).toBe("nas");
  expect(await komuPripada("eracun", racun({ primatelj: TRECI }), klijenti)).toBe("drugi");
  expect(await komuPripada("izvod", izvod("1"), klijenti)).toBe("nas");
  expect(await komuPripada("pdf", pdf([`Kupac OIB: ${NAS}`]), klijenti)).toBe("nas");
  expect(await komuPripada("pdf", pdf([`Kupac HR${NAS}`, `Prodavatelj ${DOBAVLJAC}`]), klijenti)).toBeNull();
  expect(await komuPripada("eracun", b("<Invoice>"), klijenti)).toBeNull();
});

test("agent PDF čita kao tekst, a fotografiju kao smanjenu sliku", async () => {
  const p = await zaAgenta("pdf", pdf(["Racun broj 15-1-1 od 1.12.2026.", "Ukupno 125,00 EUR"]), 1);
  expect(p).toMatchObject({ stranica: 1, brojStranica: 1, tekst: "Racun broj 15-1-1 od 1.12.2026.\nUkupno 125,00 EUR", slika: undefined });
  await expect(zaAgenta("pdf", pdf(["x"]), 2)).rejects.toThrow("nema tu stranicu");
  await expect(zaAgenta("pdf", b("%PDF-1.4 smece"), 1)).rejects.toThrow("oštećen");
  const c = createCanvas(4000, 3000);
  const s = await zaAgenta("slika", new Uint8Array(await c.encode("png")), 1), d = Buffer.from(s.slika!.data, "base64");
  expect(prepoznaj("", d)).toBe("slika");
  expect(d.length).toBeLessThan(100_000);
});

test("mala datoteka s golemom slikom ili tablicom odbija se prije raspakiravanja", async () => {
  const c = createCanvas(300, 200), png = new Uint8Array(await c.encode("png"));
  for (const s of [png, await c.encode("jpeg", 80), await c.encode("webp", 80), await c.encode("webp", 100)]) expect(brojTocaka(new Uint8Array(s))).toBe(60_000);
  const golema = png.slice();
  new DataView(golema.buffer).setUint32(16, 60_000);
  new DataView(golema.buffer).setUint32(20, 60_000);
  await expect(zaAgenta("slika", golema, 1)).rejects.toThrow("Slika je prevelika");
  await expect(zaAgenta("slika", png.slice(0, 10), 1)).rejects.toThrow("ne može pročitati");
  await expect(procitajTablicu("a.xlsx", zipSync({ "xl/worksheets/sheet1.xml": new Uint8Array(101_000_000) }))).rejects.toThrow("prevelika");
  const lazna = zipSync({ "xl/worksheets/sheet1.xml": b("<a/>") });
  new DataView(lazna.buffer).setUint32(22, 4_000_000_000, true);
  await expect(procitajTablicu("a.xlsx", lazna)).rejects.toThrow("prevelika");
});

test("eRačun u omotnici i naplaćene naknade", () => {
  const t = new TextDecoder().decode(racun({ dodatak: "<x:HRObracunPDVPoNaplati xmlns:x='u'>Obračun po naplaćenoj naknadi</x:HRObracunPDVPoNaplati>" })).replace(/^<\?.*\?>/, "");
  expect(procitajERacun(b(`<StandardBusinessDocument>${t}</StandardBusinessDocument>`))).toMatchObject({ oznaka: "15-1-1", poNaplati: true, iznos: 12_500, izdavatelj: { oib: DOBAVLJAC } });
  expect(() => procitajERacun(b("<Invoice><ID>1</ID></Invoice>"))).toThrow("nije eRačun");
});
