import { XMLParser } from "fast-xml-parser";
import { procitajEur } from "../iznos.ts";
import type { Centi } from "../knjige.ts";
import { ispravanIban, ispravanOib } from "../provjere.ts";
import { Necitljivo } from "./tablica.ts";

export interface StranaRacuna {
  naziv: string;
  oib?: string;
  porezniBroj?: string;
  adresa?: string;
  postanskiBroj?: string;
  mjesto?: string;
  drzava: string;
}

export interface ERacun {
  oznaka: string;
  odobrenje: boolean;
  datum: string;
  dospijece: string;
  izdavatelj: StranaRacuna & { iban?: string };
  primatelj: StranaRacuna;
  valuta: string;
  poNaplati: boolean;
  porezi: { kategorija: string; stopa: number; osnovica: Centi; pdv: Centi }[];
  iznos: Centi;
  predujam: Centi;
  stavke: string[];
  ispravlja?: string;
}

type Cvor = { [k: string]: any };
const VISE = new Set(["TaxTotal", "TaxSubtotal", "InvoiceLine", "CreditNoteLine", "PartyTaxScheme", "PartyIdentification", "PartyLegalEntity", "PaymentMeans", "BillingReference"]);
const put = (c: any, ...p: string[]): any => p.reduce((x, k) => (Array.isArray(x) ? x[0]?.[k] : x?.[k]), c);
const tekst = (x: any): string | undefined => (typeof x === "object" && x ? x["#text"] : x)?.toString().replace(/\s+/g, " ").trim() || undefined;
const iznos = (x: any): Centi => {
  const t = tekst(x) ?? "", c = procitajEur(t.replace(/^-/, ""));
  if (c === null || !t) throw new Necitljivo("eRačun ima iznos koji se ne može pročitati");
  return t.startsWith("-") && c ? -c : c;
};

export function procitajERacun(sadrzaj: Uint8Array): ERacun {
  const izvor = new TextDecoder().decode(sadrzaj);
  let k: Cvor;
  try {
    k = new XMLParser({ ignoreAttributes: false, removeNSPrefix: true, parseTagValue: false, parseAttributeValue: false, isArray: (n) => VISE.has(n) }).parse(izvor);
  } catch (e) {
    throw new Necitljivo("Datoteka nije ispravan XML", { cause: e });
  }
  k = k.StandardBusinessDocument ?? k;
  const odobrenje = !!k.CreditNote, r: Cvor | undefined = k.CreditNote ?? k.Invoice;
  const oznaka = tekst(r?.ID), datum = tekst(r?.IssueDate);
  if (!r || !oznaka || !datum) throw new Necitljivo("Ovo nije eRačun u obliku UBL 2.1");
  const ukupno = r.LegalMonetaryTotal as Cvor | undefined, racun = tekst(put(r.PaymentMeans, "PayeeFinancialAccount", "ID"))?.replace(/\s/g, "").toUpperCase();
  return {
    oznaka, odobrenje, datum, dospijece: tekst(r.DueDate) ?? tekst(put(r.PaymentMeans, "PaymentDueDate")) ?? datum,
    izdavatelj: { ...strana(put(r, "AccountingSupplierParty", "Party")), iban: racun && ispravanIban(racun) ? racun : undefined }, primatelj: strana(put(r, "AccountingCustomerParty", "Party")),
    valuta: tekst(r.DocumentCurrencyCode) ?? "EUR", poNaplati: /HRObracunPDVPoNaplati[^>]*>\s*[^<\s]|obračun prema naplaćen/i.test(izvor),
    porezi: ((r.TaxTotal?.[0]?.TaxSubtotal ?? []) as Cvor[]).map((p) => ({
      kategorija: tekst(put(p, "TaxCategory", "ID")) ?? "", stopa: Number(tekst(put(p, "TaxCategory", "Percent")) ?? 0), osnovica: iznos(p.TaxableAmount), pdv: iznos(p.TaxAmount),
    })),
    iznos: iznos(ukupno?.TaxInclusiveAmount ?? ukupno?.PayableAmount), predujam: ukupno?.PrepaidAmount === undefined ? 0 : iznos(ukupno.PrepaidAmount),
    stavke: ((r.InvoiceLine ?? r.CreditNoteLine ?? []) as Cvor[]).flatMap((s) => tekst(put(s, "Item", "Name")) ?? []),
    ispravlja: tekst(put(r.BillingReference, "InvoiceDocumentReference", "ID")),
  };
}

function strana(p: Cvor | undefined): StranaRacuna {
  const brojevi = [...(p?.PartyTaxScheme ?? []).map((x: Cvor) => x.CompanyID), ...(p?.PartyLegalEntity ?? []).map((x: Cvor) => x.CompanyID), p?.EndpointID, ...(p?.PartyIdentification ?? []).map((x: Cvor) => x.ID)]
    .flatMap((x) => tekst(x)?.replace(/\s/g, "") ?? []);
  const a = p?.PostalAddress as Cvor | undefined, drzava = tekst(put(a, "Country", "IdentificationCode"))?.toUpperCase() ?? "HR";
  return {
    naziv: tekst(put(p, "PartyLegalEntity", "RegistrationName")) ?? tekst(put(p, "PartyName", "Name")) ?? "",
    oib: drzava === "HR" ? brojevi.map((x) => x.replace(/^(9934:|HR)/, "")).find(ispravanOib) : undefined,
    porezniBroj: drzava === "HR" ? undefined : brojevi.find((x) => /^[A-Z]{2}[0-9A-Z]{2,28}$/.test(x)),
    adresa: tekst(a?.StreetName), postanskiBroj: tekst(a?.PostalZone), mjesto: tekst(a?.CityName), drzava: /^[A-Z]{2}$/.test(drzava) ? drzava : "HR",
  };
}
