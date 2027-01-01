import { XMLParser } from "fast-xml-parser";
import { expect, test } from "vitest";
import { sastaviERacun } from "../src/eracun.ts";
import { izracunajIzlazni, type StavkaIzlaznog, type VrstaPdv } from "../src/racuni.ts";
import type { Racun } from "../src/knjige.ts";
import { vrijediKpd } from "../src/sifre/kpd.ts";

const IZDAVATELJ: NonNullable<Racun["sadrzaj"]["izdavatelj"]> = { naziv: "Primjer d.o.o.", oib: "12345678903", adresa: "Ulica 1", postanskiBroj: "10000", mjesto: "Zagreb", iban: "HR1210010051863000160", uSustavuPdv: true, poNaplati: false, prostor: "1", uredaj: "1" };
const KUPAC = { naziv: "Kupac d.o.o.", oib: "11111111119", adresa: "Riva 2", postanskiBroj: "21000", mjesto: "Split" };
const stavka = (pdv: VrstaPdv, x: Partial<StavkaIzlaznog> = {}): StavkaIzlaznog => ({ naziv: "Usluga", jm: "sat", kolicina: 1000, cijena: 1_000_000, pdv, kpd: "62.10.11", ...x });
function racun(stavke: StavkaIzlaznog[], o: { sadrzaj?: object; izdavatelj?: object; poNaplati?: boolean } = {}) {
  const izdavatelj = { ...IZDAVATELJ, ...o.izdavatelj }, i = izracunajIzlazni(stavke, izdavatelj);
  const xml = sastaviERacun({
    oznaka: "2-1-1", datum: "2027-01-04", vrijeme: "10:20:30", dospijece: "2027-01-20", osnovica: i.osnovica, pdv: i.pdv, iznos: i.iznos, porezi: i.porezi, poNaplati: !!o.poNaplati,
    sadrzaj: { izdavatelj, partner: KUPAC, stavke, iznosi: i.stavke, pnp: i.pnp, povratnaNaknada: i.povratnaNaknada, ...o.sadrzaj } as Parameters<typeof sastaviERacun>[0]["sadrzaj"], operater: { ime: "Ana Anić", oib: "12345678903" },
  });
  const polje = ["InvoiceLine", "TaxSubtotal", "HRTaxSubtotal"], r = new XMLParser({ removeNSPrefix: true, parseTagValue: false, ignoreAttributes: true, isArray: (n) => polje.includes(n) }).parse(xml).Invoice;
  return { r, hr: r.UBLExtensions?.UBLExtension.ExtensionContent.HRFISK20Data };
}
const kategorije = (x: any[], ime = "TaxCategory") => x.map((y) => [y[ime].ID, y[ime].Percent, y.TaxableAmount, y.TaxAmount, y[ime].TaxExemptionReason]);

test("svaka kategorija PDV-a je u rekapitulaciji jednom, a razlog stoji samo gdje je dopušten", () => {
  const { r, hr } = racun([stavka("25"), stavka("oslobodeno", { razlog: "čl. 39." }), stavka("oslobodeno-odbitak", { razlog: "čl. 47." }), stavka("prijenos"), stavka("nula", { razlog: "čl. 38." })]);
  const ocekivano = [
    ["S", "25", "100.00", "25.00", undefined], ["E", "0", "200.00", "0.00", "Oslobođeno PDV-a: čl. 39. Oslobođeno PDV-a: čl. 47."],
    ["AE", "0", "100.00", "0.00", "Prijenos porezne obveze prema čl. 75. st. 3. Zakona o PDV-u."], ["Z", "0", "100.00", "0.00", undefined],
  ];
  expect(kategorije(r.TaxTotal.TaxSubtotal)).toEqual(ocekivano);
  expect(kategorije(hr.HRTaxTotal.HRTaxSubtotal, "HRTaxCategory")).toEqual(ocekivano);
  expect(hr.HRTaxTotal.HRTaxSubtotal.map((x: any) => x.HRTaxCategory.Name)).toEqual(["HR:PDV25", "HR:E", "HR:AE", "HR:Z"]);
  expect(hr.HRLegalMonetaryTotal).toEqual({ TaxExclusiveAmount: "500.00", OutOfScopeOfVATAmount: "0.00" });
  expect(r.InvoiceLine.map((x: any) => x.Item.ClassifiedTaxCategory.TaxExemptionReason)).toEqual([undefined, "Oslobođeno PDV-a: čl. 39.", "Oslobođeno PDV-a: čl. 47.", undefined, undefined]);
});

test("izvan sustava PDV-a: porezni broj umjesto PDV ID-a i oslobođenje", () => {
  const { r, hr } = racun([stavka("izvan")], { izdavatelj: { uSustavuPdv: false } }), stranka = (x: any) => [x.Party.PartyTaxScheme.CompanyID, x.Party.PartyTaxScheme.TaxScheme.ID];
  expect(stranka(r.AccountingSupplierParty)).toEqual(["12345678903", "FRE"]);
  expect(stranka(r.AccountingCustomerParty)).toEqual(["HR11111111119", "VAT"]);
  expect(kategorije(r.TaxTotal.TaxSubtotal)).toEqual([["E", "0", "100.00", "0.00", "PDV nije obračunat prema čl. 90. st. 2. Zakona o PDV-u."]]);
  expect(hr.HRTaxTotal.TaxAmount).toBe("0.00");
});

test("proširenje se piše samo kad treba, a obračun po naplati samo uz PDV", () => {
  expect(racun([stavka("25")]).hr).toBeUndefined();
  expect(racun([stavka("25")], { poNaplati: true }).hr).toEqual({ HRObracunPDVPoNaplati: "Obračun po naplaćenoj naknadi" });
  expect(racun([stavka("prijenos")], { poNaplati: true }).hr).toBeUndefined();
});

test("ispravak je korektivni račun s minusom u količini i poveznicom na izvorni", () => {
  const { r } = racun([stavka("25", { kolicina: -1500, popust: 1000 })], { sadrzaj: { ispravljaOznaku: "1-1-1", ispravljaDatum: "2026-12-01" } }), [l] = r.InvoiceLine;
  expect([r.ProfileID, r.InvoiceTypeCode, r.BillingReference.InvoiceDocumentReference]).toEqual(["P10", "384", { ID: "1-1-1", IssueDate: "2026-12-01" }]);
  expect([l.InvoicedQuantity, l.LineExtensionAmount, l.Price]).toEqual(["-1.5", "-135.00", { PriceAmount: "90", AllowanceCharge: { ChargeIndicator: "false", Amount: "10", BaseAmount: "100" } }]);
  expect(r.LegalMonetaryTotal.PayableAmount).toBe("-168.75");
});

test("predujam nema KPD ni dospijeće, storno ga poništava, a konačni se račun poziva na storno", () => {
  const p = racun([stavka("25", { kpd: undefined })], { sadrzaj: { predujam: true, datumIsporuke: "2026-12-29" } }).r;
  expect([p.ProfileID, p.InvoiceTypeCode, p.TaxPointDate, p.DueDate, p.Delivery, p.BillingReference]).toEqual(["P4", "386", "2026-12-29", undefined, undefined, undefined]);
  expect(p.LegalMonetaryTotal).toMatchObject({ TaxInclusiveAmount: "125.00", PrepaidAmount: "125.00", PayableAmount: "0.00" });
  const storno = { predujam: true, ispravljaOznaku: "1-1-1", ispravljaDatum: "2026-12-29" }, s = racun([stavka("25", { kolicina: -1000 })], { sadrzaj: storno }).r;
  expect([s.ProfileID, s.InvoiceTypeCode, s.BillingReference.InvoiceDocumentReference.ID, s.LegalMonetaryTotal.PrepaidAmount, s.LegalMonetaryTotal.PayableAmount]).toEqual(["P4", "384", "1-1-1", "-125.00", "0.00"]);
  expect(() => racun([stavka("25", { kolicina: -1000, kpd: undefined })], { sadrzaj: storno })).toThrow("KPD");
  const f = racun([stavka("25", { kolicina: 3000 })], { sadrzaj: { predujmovi: [{ id: "a", oznaka: "1-1-1", datum: "2026-12-29", iznos: 12_500, storno: "2-1-1" }] } }).r;
  expect([f.ProfileID, f.InvoiceTypeCode, f.BillingReference.InvoiceDocumentReference]).toEqual(["P11", "380", { ID: "2-1-1", IssueDate: "2027-01-04" }]);
  expect(f.LegalMonetaryTotal).toMatchObject({ TaxExclusiveAmount: "300.00", TaxInclusiveAmount: "375.00", PrepaidAmount: "125.00", PayableAmount: "250.00" });
});

test("porez na potrošnju i povratna naknada su trošak izvan osnovice PDV-a", () => {
  const { r, hr } = racun([stavka("25", { pnp: true, povratnih: 2, kolicina: 10_000 }), stavka("oslobodeno", { razlog: "čl. 39." })], { izdavatelj: { porezNaPotrosnju: 300, povratnaNaknada: 10 } });
  expect(r.AllowanceCharge).toMatchObject([
    { ChargeIndicator: "true", AllowanceChargeReason: "#HR:PP#Porez na potrošnju", MultiplierFactorNumeric: "3", Amount: "30.00", BaseAmount: "1000.00", TaxCategory: { ID: "E", Name: "HR:PP" } },
    { AllowanceChargeReason: "#HR:POVNAK#Povratna naknada", Amount: "2.00", TaxCategory: { ID: "E", Name: "HR:POVNAK" } }]);
  expect(kategorije(r.TaxTotal.TaxSubtotal)).toEqual([["S", "25", "1000.00", "250.00", undefined], ["E", "0", "132.00", "0.00", "Oslobođeno PDV-a: čl. 39. #HR:PP#Porez na potrošnju #HR:POVNAK#Povratna naknada"]]);
  expect(r.LegalMonetaryTotal).toEqual({ LineExtensionAmount: "1100.00", TaxExclusiveAmount: "1132.00", TaxInclusiveAmount: "1382.00", ChargeTotalAmount: "32.00", PayableAmount: "1382.00" });
  expect(hr.HRTaxTotal.HRTaxSubtotal.map((x: any) => [x.HRTaxCategory.ID, x.HRTaxCategory.Name, x.HRTaxCategory.HRTaxScheme.ID, x.TaxableAmount])).toEqual([["S", "HR:PDV25", "VAT", "1000.00"], ["E", "HR:E", "VAT", "100.00"], ["O", "HR:PP", "LOC", "30.00"], ["O", "HR:POVNAK", "OTH", "2.00"]]);
  expect(hr.HRLegalMonetaryTotal).toEqual({ TaxExclusiveAmount: "1100.00", OutOfScopeOfVATAmount: "32.00" });
});

test("popis KPD-a mijenja se 1. siječnja 2027.", () => {
  expect(["62.10.11", "16.11.31", "16.11.30", "62.10.99", "62.10"].map((x) => [vrijediKpd(x, "2026-12-31"), vrijediKpd(x, "2027-01-01")])).toEqual([[true, true], [true, false], [false, true], [false, false], [false, false]]);
});
