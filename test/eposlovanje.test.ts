import { afterEach, beforeEach, expect, test } from "vitest";
import { eposlovanje as e } from "../src/server/posrednici/eposlovanje.ts";
import { mreza, OdbioPosrednik } from "../src/server/posrednici/posrednik.ts";

const OIB = "12345678903", KUPAC = "11111111119", KLJUC = "tajni-kljuc", dohvati = mreza.dohvati;
const veza = { okolina: "test" as const, oib: OIB, pristup: { kljuc: KLJUC, program: "Aldo-001" } }, racun = { oznaka: "12-1-1", datum: "2027-01-04", kupac: KUPAC };
let pozivi: { metoda: string; put: string; tijelo: any }[], odgovori: Record<string, (put: string) => unknown>;
const greska = (error: string, details: string, status = 400) => new Response(JSON.stringify({ error, details }), { status });

beforeEach(() => {
  [pozivi, odgovori] = [[], {}];
  mreza.dohvati = async (url, o) => {
    expect(url.startsWith("https://test.eposlovanje.hr/api/v2/")).toBe(true);
    expect((o.headers as Record<string, string>).authorization).toBe(KLJUC);
    const put = url.slice("https://test.eposlovanje.hr/api/v2".length);
    pozivi.push({ metoda: o.method!, put, tijelo: o.body ? JSON.parse(o.body as string) : null });
    const r = Object.entries(odgovori).find(([p]) => put.startsWith(p))?.[1](put);
    return r instanceof Response ? r : new Response(r === undefined ? "" : JSON.stringify(r));
  };
});
afterEach(() => { mreza.dohvati = dohvati; });

test("prijava: ključ mora biti od te tvrtke i s uključenom fiskalizacijom", async () => {
  const c = { companyName: "Primjer", vatId: OIB, documents: { canSend: true, canReceive: true }, fiscalization: { automaticFiscalizeOutgoingInvoices: true, automaticFiscalizeIncomingInvoices: true } };
  const uz = (x: object) => { odgovori["/company/info"] = () => ({ ...c, ...x }); return e.provjeri(veza); };
  await uz({});
  await expect(uz({ vatId: KUPAC })).rejects.toThrow(`API ključ pripada drugoj tvrtki: Primjer, OIB ${KUPAC}`);
  await expect(uz({ fiscalization: { automaticFiscalizeOutgoingInvoices: true, automaticFiscalizeIncomingInvoices: false } })).rejects.toThrow("uključite automatsku fiskalizaciju");
  await expect(uz({ documents: { canSend: false, canReceive: true } })).rejects.toThrow("nije uključeno slanje");
  odgovori = { "/company/info": () => greska("Nije pronađeno", "", 404), "/document/outgoing": () => greska("Greška pri autentifikaciji korisnika", "Neispravan API ključ.") };
  await expect(e.provjeri(veza)).rejects.toThrow("Neispravan API ključ.");
});

test("slanje vraća oznaku, a prolazne se greške razlikuju od trajnih", async () => {
  odgovori["/document/send"] = () => ({ id: 345, message: "ok" });
  expect(await e.posalji(veza, "<Invoice/>", racun)).toBe("345");
  expect(pozivi).toEqual([{ metoda: "POST", put: "/document/send", tijelo: { document: "<Invoice/>", softwareId: "Aldo-001" } }]);
  const uz = async (naslov: string, opis: string) => { odgovori["/document/send"] = () => greska(naslov, opis); return e.posalji(veza, "<Invoice/>", racun).catch((x) => x); };
  expect(await uz("Greška pri validaciji dokumenta", "[HR-BR-37] Račun mora sadržavati oznaku operatera")).toBeInstanceOf(OdbioPosrednik);
  for (const opis of ["Servis za validaciju nije vratio rezultat: unreachable", `Nije bilo moguće provjeriti adresar (AMS) za primatelja 9934:${KUPAC}.`]) expect(await uz("Greška", opis)).not.toBeInstanceOf(OdbioPosrednik);
});

test("kupcu izvan adresara račun se prijavljuje Poreznoj upravi, a naplata po podacima računa", async () => {
  odgovori = { "/document/send": () => greska("Greška pri zaprimanju dokumenta", `Primatelj 9934:${KUPAC} nije registriran u AMS-u. Ovom primatelju ne možete dostaviti eRačun`), "/ereporting/reportdocument": () => ({ responseId: "x" }) };
  const id = await e.posalji(veza, "<Invoice/>", racun);
  expect(pozivi.at(-1)).toMatchObject({ put: "/ereporting/reportdocument", tijelo: { type: "IR", document: "<Invoice/>" } });
  odgovori["/ereporting/reportdocument"] = () => greska("Greška prilikom izvještavanja", "kod greške: 'S008'. Porezna uprava već ima ovaj zapis evidentiran; ovaj zahtjev zato nije evidentiran ponovno.");
  expect(await e.posalji(veza, "<Invoice/>", racun)).toBe(id);
  const prije = pozivi.length;
  expect(await e.stanje(veza, id)).toMatchObject({ stanje: "poslan", opis: expect.stringContaining("PDF") });
  expect(pozivi).toHaveLength(prije);
  await e.prijaviNaplatu(veza, id, { datum: "2027-01-05", iznos: 12.5, nacin: "T" }, racun);
  expect(pozivi.at(-1)).toMatchObject({ put: "/ereporting/paid", tijelo: { documentId: "12-1-1", issueDate: "2027-01-04", supplierPartyId: OIB, customerPartyId: KUPAC, paymentDate: "2027-01-05", paidAmount: 12.5, paymentType: 1 } });
  await e.prijaviNaplatu(veza, "345", { datum: "2027-01-05", iznos: 1, nacin: "Z" }, racun);
  expect(pozivi.at(-1)).toMatchObject({ put: "/ereporting/paid/345", tijelo: { paymentDate: "2027-01-05", paidAmount: 1, paymentType: 3 } });
});

test("traži već poslani račun po broju, godini i strankama", async () => {
  odgovori["/document/statuslookup"] = () => ({ id: 77 });
  expect(await e.nadji(veza, racun)).toBe("77");
  expect(Object.fromEntries(new URLSearchParams(pozivi[0]!.put.split("?")[1]))).toEqual({ documentId: "12-1-1", supplierPartyVATId: OIB, customerPartyVATId: KUPAC, issueYear: "2027" });
  odgovori["/document/statuslookup"] = () => greska("Dokument nije pronađen", "Dokument sa poslanim parametrima ne postoji");
  expect(await e.nadji(veza, racun)).toBeNull();
  odgovori["/document/statuslookup"] = () => greska("Previše zahtjeva", "Dosegnut je limit", 429);
  await expect(e.nadji(veza, racun)).rejects.toThrow("limit");
});

test("stanja kod kupca i ishod prijave Poreznoj upravi", async () => {
  const stanje = (status: number, x: object = {}) => { odgovori["/document/status/"] = () => ({ status, statusHistory: [], ...x }); return e.stanje(veza, "345"); };
  expect(await stanje(3)).toEqual({ stanje: "poslan" });
  expect(await stanje(4)).toEqual({ stanje: "preuzet" });
  expect(await stanje(7)).toEqual({ stanje: "prihvacen" });
  expect(await stanje(6, { statusHistory: [{ status: 4, statusText: "Isporučen" }, { status: 6, note: "Kriva cijena" }] })).toEqual({ stanje: "odbijen", opis: "Kriva cijena" });
  expect(await stanje(9, { statusHistory: [{ status: 9, statusText: "Primatelj nedostupan" }] })).toEqual({ stanje: "neuspjelo", opis: "Primatelj nedostupan" });
  const neuspjela = { type: 1, success: false, errorCode: "S005", errorDescription: "OIB" };
  expect(await stanje(4, { eReportingRequests: [neuspjela, { type: 4, success: true }] })).toEqual({ stanje: "neuspjelo", opis: "S005 OIB" });
  expect(await stanje(4, { eReportingRequests: [neuspjela, { type: 1, success: true }] })).toEqual({ stanje: "preuzet" });
});

test("primljeni se čitaju do zadnje stranice, a odbijanje se smije ponoviti", async () => {
  odgovori = { "/document/incoming": (p) => Array.from({ length: p.includes("offset=0") ? 1000 : 2 }, (_, i) => ({ id: i, documentId: `R-${i}` })), "/document/get/": () => ({ document: "<Invoice/>" }) };
  expect(await e.primljeni(veza, "2027-01-01")).toHaveLength(1002);
  expect(pozivi).toHaveLength(2);
  expect(await e.preuzmi(veza, "5")).toBe("<Invoice/>");
  const odbij = async (status: number) => { odgovori["/document/status/"] = () => ({ status }); pozivi = []; await e.odbij(veza, "5", { datum: "2027-01-05", vrsta: "U", razlog: "Krivi PDV" }); return pozivi.filter((p) => p.metoda === "POST"); };
  expect(await odbij(4)).toMatchObject([{ put: "/document/changestatus/5", tijelo: { status: 6, note: "Krivi PDV" } }, { put: "/ereporting/rejected/5", tijelo: { rejectionDate: "2027-01-05", rejectionType: 2, rejectionReason: "Krivi PDV" } }]);
  odgovori["/ereporting/rejected/"] = () => greska("Dokument je već odbijen", "Odbijanje ovog dokumenta već je evidentirano kod Porezne uprave.");
  expect(await odbij(6)).toMatchObject([{ put: "/ereporting/rejected/5" }]);
});
