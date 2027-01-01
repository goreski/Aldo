import { type Centi, Prekrsaj } from "./knjige.ts";
import type { SadrzajRacuna } from "./knjige.ts";
import { napomenePdv, type Porez, type StavkaIzlaznog, VRSTE_PDV, type VrstaPdv } from "./racuni.ts";

export const SPECIFIKACIJA = "urn:cen.eu:en16931:2017#compliant#urn:mfin.gov.hr:cius-2025:1.0#conformant#urn:mfin.gov.hr:ext-2025:1.0";

export interface ZaERacun {
  oznaka: string;
  datum: string;
  vrijeme: string;
  dospijece: string;
  osnovica: Centi;
  pdv: Centi;
  iznos: Centi;
  porezi: Porez[];
  poNaplati: boolean;
  sadrzaj: SadrzajRacuna;
  operater: { ime: string; oib: string };
}

const odbij = (poruka: string): never => { throw new Prekrsaj("KN004", poruka); };

const KATEGORIJE: Partial<Record<VrstaPdv, [string, string]>> = {
  "25": ["S", "HR:PDV25"], "13": ["S", "HR:PDV13"], "5": ["S", "HR:PDV5"], prijenos: ["AE", "HR:AE"], oslobodeno: ["E", "HR:E"], "oslobodeno-odbitak": ["E", "HR:E"], nula: ["Z", "HR:Z"], izvan: ["E", "HR:E"],
};

const JEDINICE: [string, string][] = [
  ["HUR", "h sat sati sata"], ["DAY", "dan dana"], ["MON", "mj mjesec mjeseca mjeseci"], ["ANN", "god godina godine"], ["MIN", "min minuta"], ["KGM", "kg"], ["GRM", "g gram"], ["TNE", "t tona"], ["LTR", "l lit litra"],
  ["MTR", "m metar"], ["MTK", "m2 m²"], ["MTQ", "m3 m³"], ["KMT", "km"], ["KWH", "kwh"], ["PR", "par para"], ["SET", "set komplet kompl kpl"],
];
const jedinica = (jm: string) => JEDINICE.find(([, n]) => n.split(" ").includes(jm.trim().toLowerCase().replace(/\.$/, "")))?.[0] ?? "H87";

const NEDOPUSTENI = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g;
const cisti = (t: string) => t.replace(NEDOPUSTENI, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
type Sadrzaj = string | undefined | false | Sadrzaj[];
const el = (ime: string, s: Sadrzaj, atributi: Record<string, string> = {}): string => {
  const t = Array.isArray(s) ? spoji(s) : s && cisti(s.trim());
  return t ? `<${ime}${Object.entries(atributi).map(([k, v]) => ` ${k}="${cisti(v)}"`).join("")}>${t}</${ime}>` : "";
};
const spoji = (s: Sadrzaj[]): string => s.map((x) => (Array.isArray(x) ? spoji(x) : x || "")).join("");

const broj = (n: number, decimala: number) => {
  const t = String(Math.abs(n)).padStart(decimala + 1, "0"), d = t.slice(-decimala).replace(/0+$/, "");
  return `${n < 0 ? "-" : ""}${t.slice(0, -decimala)}${d && `.${d}`}`;
};
const eura = (c: Centi) => `${c < 0 ? "-" : ""}${Math.trunc(Math.abs(c) / 100)}.${String(Math.abs(c) % 100).padStart(2, "0")}`;
const EUR = { currencyID: "EUR" };
const novac = (ime: string, c: Centi) => el(ime, eura(c), EUR);

export function nedostajeZaERacun(s: SadrzajRacuna): string[] {
  const { partner: k } = s, stavke = s.stavke as StavkaIzlaznog[];
  return [
    ...(k.adresa && k.mjesto && k.postanskiBroj ? [] : ["adresa kupca"]),
    ...((s.predujam && !s.ispravljaOznaku) || stavke.every((x) => x.kpd) ? [] : ["KPD za svaku stavku"]),
  ];
}

export function sastaviERacun(r: ZaERacun): string {
  const s = r.sadrzaj, p = s.izdavatelj!, k = s.partner, stavke = s.stavke as StavkaIzlaznog[], nedostaje = nedostajeZaERacun(s);
  if (nedostaje.length) odbij(`Za eRačun nedostaje: ${nedostaje.join(", ")}`);
  const oznake = (v: VrstaPdv) => KATEGORIJE[v] ?? odbij(`Vrsta PDV-a „${VRSTE_PDV[v].naziv}” ne može na eRačun domaćem kupcu`);
  const razlog = (x: StavkaIzlaznog[]) => (["AE", "E"].includes(oznake(x[0]!.pdv)[0]) ? napomenePdv(x).join(" ") : undefined);
  const kategorija = (ime: string, v: VrstaPdv, uz: { hr?: boolean; razlog?: string }, shema = "cac:TaxScheme") =>
    el(ime, [el("cbc:ID", oznake(v)[0]), uz.hr && el("cbc:Name", oznake(v)[1]), el("cbc:Percent", String(VRSTE_PDV[v].stopa)), el("cbc:TaxExemptionReason", uz.razlog), el(shema, [el("cbc:ID", "VAT")])]);
  const rekapitulacija = [...new Set(r.porezi.map((x) => oznake(x.vrsta)[1]))].map((hr) => {
    const g = r.porezi.filter((x) => oznake(x.vrsta)[1] === hr), zbroj = (k: "osnovica" | "pdv") => g.reduce((a, x) => a + x[k], 0);
    return { vrsta: g[0]!.vrsta, osnovica: zbroj("osnovica"), pdv: zbroj("pdv"), razlog: razlog(stavke.filter((x) => oznake(x.pdv)[1] === hr)) };
  });
  const pristojbe = [
    ...(s.pnp ? [{ hr: "HR:PP", naziv: "Porez na potrošnju", shema: "LOC", iznos: s.pnp.iznos, od: s.pnp }] : []),
    ...(s.povratnaNaknada ? [{ hr: "HR:POVNAK", naziv: "Povratna naknada", shema: "OTH", iznos: s.povratnaNaknada, od: undefined }] : []),
  ], zaDruge = pristojbe.reduce((a, x) => a + x.iznos, 0);
  const e = rekapitulacija.find((x) => oznake(x.vrsta)[0] === "E");
  const europska = [
    ...rekapitulacija.filter((x) => x !== e || !zaDruge).map((x) => ({ osnovica: x.osnovica, pdv: x.pdv, kategorija: kategorija("cac:TaxCategory", x.vrsta, { razlog: x.razlog }) })),
    ...(zaDruge ? [{ osnovica: (e?.osnovica ?? 0) + zaDruge, pdv: 0, kategorija: kategorija("cac:TaxCategory", "oslobodeno", { razlog: [e?.razlog, ...pristojbe.map((x) => `#${x.hr}#${x.naziv}`)].filter(Boolean).join(" ") }) }] : []),
  ];
  const oslobodeno = !!e || !!zaDruge, poNaplati = r.poNaplati && stavke.some((x) => VRSTE_PDV[x.pdv].stopa);
  const prosirenje = el("ext:UBLExtensions", [el("ext:UBLExtension", [el("ext:ExtensionContent", [el("hrextac:HRFISK20Data", [
    poNaplati && el("hrextac:HRObracunPDVPoNaplati", "Obračun po naplaćenoj naknadi"),
    oslobodeno && el("hrextac:HRTaxTotal", [novac("cbc:TaxAmount", r.pdv), ...rekapitulacija.map((x) => el("hrextac:HRTaxSubtotal", [
      novac("cbc:TaxableAmount", x.osnovica), novac("cbc:TaxAmount", x.pdv), kategorija("hrextac:HRTaxCategory", x.vrsta, { hr: true, razlog: x.razlog }, "hrextac:HRTaxScheme"),
    ])), ...pristojbe.map((x) => el("hrextac:HRTaxSubtotal", [
      novac("cbc:TaxableAmount", x.iznos), novac("cbc:TaxAmount", 0),
      el("hrextac:HRTaxCategory", [el("cbc:ID", "O"), el("cbc:Name", x.hr), el("cbc:Percent", "0"), el("hrextac:HRTaxScheme", [el("cbc:ID", x.shema)])]),
    ]))]),
    oslobodeno && el("hrextac:HRLegalMonetaryTotal", [novac("cbc:TaxExclusiveAmount", r.osnovica), novac("hrextac:OutOfScopeOfVATAmount", zaDruge)]),
  ])])])]);
  const strana = (x: { naziv: string; oib?: string; adresa?: string; postanskiBroj?: string; mjesto?: string }, uz: { pdv: string; email?: string }) => el("cac:Party", [
    el("cbc:EndpointID", x.oib, { schemeID: "9934" }),
    el("cac:PartyName", [el("cbc:Name", x.naziv)]),
    el("cac:PostalAddress", [el("cbc:StreetName", x.adresa), el("cbc:CityName", x.mjesto), el("cbc:PostalZone", x.postanskiBroj), el("cac:Country", [el("cbc:IdentificationCode", "HR")])]),
    el("cac:PartyTaxScheme", [el("cbc:CompanyID", `${uz.pdv === "VAT" ? "HR" : ""}${x.oib}`), el("cac:TaxScheme", [el("cbc:ID", uz.pdv)])]),
    el("cac:PartyLegalEntity", [el("cbc:RegistrationName", x.naziv), el("cbc:CompanyID", x.oib)]),
    uz.email && el("cac:Contact", [el("cbc:ElectronicMail", uz.email)]),
  ]);
  const ispravak = !!s.ispravljaOznaku, predujmovi = s.predujmovi ?? [];
  const placeno = s.predujam ? r.iznos : predujmovi.reduce((a, x) => a + x.iznos, 0);
  const proces = s.predujam ? "P4" : ispravak ? "P10" : predujmovi.length ? "P11" : "P1";
  const poziv = (oznaka: string | undefined, datum: string | undefined) => el("cac:BillingReference", [el("cac:InvoiceDocumentReference", [el("cbc:ID", oznaka), el("cbc:IssueDate", datum)])]);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2" xmlns:ext="urn:oasis:names:specification:ubl:schema:xsd:CommonExtensionComponents-2" xmlns:hrextac="urn:mfin.gov.hr:schema:xsd:HRExtensionAggregateComponents-1">${spoji([
    prosirenje,
    el("cbc:CustomizationID", SPECIFIKACIJA), el("cbc:ProfileID", proces), el("cbc:ID", r.oznaka),
    el("cbc:IssueDate", r.datum), el("cbc:IssueTime", r.vrijeme), !s.predujam && el("cbc:DueDate", r.dospijece), el("cbc:InvoiceTypeCode", ispravak ? "384" : s.predujam ? "386" : "380"),
    [...napomenePdv(stavke, poNaplati), s.napomena].map((n) => el("cbc:Note", n)),
    s.predujam && s.datumIsporuke !== r.datum && el("cbc:TaxPointDate", s.datumIsporuke),
    el("cbc:DocumentCurrencyCode", "EUR"),
    el("cac:OrderReference", [el("cbc:ID", s.narudzba)]),
    ispravak && poziv(s.ispravljaOznaku, s.ispravljaDatum),
    predujmovi.map((x) => poziv(x.storno, r.datum)),
    el("cac:ContractDocumentReference", [el("cbc:ID", s.ugovor)]),
    el("cac:AccountingSupplierParty", [strana(p, { pdv: p.uSustavuPdv ? "VAT" : "FRE", email: p.email }), el("cac:SellerContact", [el("cbc:ID", r.operater.oib), el("cbc:Name", r.operater.ime)])]),
    el("cac:AccountingCustomerParty", [strana(k, { pdv: "VAT", email: k.email })]),
    !s.predujam && el("cac:Delivery", [el("cbc:ActualDeliveryDate", s.datumIsporuke ?? r.datum)]),
    el("cac:PaymentMeans", [el("cbc:PaymentMeansCode", s.nacinPlacanja === "O" ? "1" : "30"), el("cbc:PaymentID", `HR00 ${r.oznaka}`), el("cac:PayeeFinancialAccount", [el("cbc:ID", p.iban)])]),
    pristojbe.map((x) => el("cac:AllowanceCharge", [
      el("cbc:ChargeIndicator", "true"), el("cbc:AllowanceChargeReason", `#${x.hr}#${x.naziv}`), x.od && el("cbc:MultiplierFactorNumeric", broj(x.od.postotak, 2)),
      novac("cbc:Amount", x.iznos), x.od && novac("cbc:BaseAmount", x.od.osnovica),
      el("cac:TaxCategory", [el("cbc:ID", "E"), el("cbc:Name", x.hr), el("cbc:Percent", "0"), el("cbc:TaxExemptionReason", x.naziv), el("cac:TaxScheme", [el("cbc:ID", "VAT")])]),
    ])),
    el("cac:TaxTotal", [novac("cbc:TaxAmount", r.pdv), ...europska.map((x) => el("cac:TaxSubtotal", [novac("cbc:TaxableAmount", x.osnovica), novac("cbc:TaxAmount", x.pdv), x.kategorija]))]),
    el("cac:LegalMonetaryTotal", [
      novac("cbc:LineExtensionAmount", r.osnovica), novac("cbc:TaxExclusiveAmount", r.osnovica + zaDruge), novac("cbc:TaxInclusiveAmount", r.iznos),
      !!zaDruge && novac("cbc:ChargeTotalAmount", zaDruge), !!placeno && novac("cbc:PrepaidAmount", placeno), novac("cbc:PayableAmount", r.iznos - placeno),
    ]),
    stavke.map((x, i) => el("cac:InvoiceLine", [
      el("cbc:ID", String(i + 1)), el("cbc:InvoicedQuantity", broj(x.kolicina, 3), { unitCode: jedinica(x.jm) }), novac("cbc:LineExtensionAmount", s.iznosi[i]!),
      el("cac:Item", [
        el("cbc:Name", x.naziv), el("cac:CommodityClassification", [el("cbc:ItemClassificationCode", x.kpd, { listID: "CG" })]),
        kategorija("cac:ClassifiedTaxCategory", x.pdv, { hr: true, razlog: oznake(x.pdv)[0] === "E" ? razlog([x]) : undefined }),
      ]),
      el("cac:Price", [
        el("cbc:PriceAmount", broj(x.cijena * (10_000 - (x.popust ?? 0)), 8), EUR),
        !!x.popust && el("cac:AllowanceCharge", [el("cbc:ChargeIndicator", "false"), el("cbc:Amount", broj(x.cijena * x.popust, 8), EUR), el("cbc:BaseAmount", broj(x.cijena, 4), EUR)]),
      ]),
    ])),
  ])}</Invoice>`;
}
