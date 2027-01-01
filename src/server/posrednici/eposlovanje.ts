import type { NasRacun, Posrednik, StanjeERacuna, Veza } from "./posrednik.ts";
import { OdbioPosrednik, zahtjev } from "./posrednik.ts";

const adrese = { test: "https://test.eposlovanje.hr", produkcija: "https://eracun.eposlovanje.hr" };

const PROLAZNO = /Servis za validaciju nije vratio rezultat|Nije bilo moguće provjeriti adresar|trenutačno nije dostupna/;
const kaze = (e: unknown, tekst: RegExp) => e instanceof OdbioPosrednik && tekst.test(e.message);

async function zovi(v: Veza, put: string, tijelo?: object): Promise<any> {
  try {
    const t = await zahtjev(`${adrese[v.okolina]}/api/v2${put}`, { metoda: tijelo ? "POST" : "GET", zaglavlja: { authorization: v.pristup.kljuc! }, tijelo });
    return t.trim() ? JSON.parse(t) : null;
  } catch (e) { throw kaze(e, PROLAZNO) ? new Error((e as Error).message) : e; }
}
const upit = (x: Record<string, string>) => new URLSearchParams(x).toString();

const PRIJAVLJEN = "prijavljen:";
const VEC_PRIJAVLJENO = /već ima ovaj zapis evidentiran/;
const stranke = (v: Veza, r: NasRacun) => ({ documentId: r.oznaka, issueDate: r.datum, supplierPartyId: v.oib, customerPartyId: r.kupac });

export const eposlovanje: Posrednik = {
  naziv: "ePoslovanje",
  polja: [{ ime: "kljuc", naziv: "API ključ", tajno: true }, { ime: "program", naziv: "Oznaka programa (SoftwareID), na primjer Aldo-001" }],
  adrese,
  async provjeri(v) {
    let c;
    try { c = await zovi(v, "/company/info"); } catch (e) {
      if (!kaze(e, /^404/)) throw e;
      return void await zovi(v, "/document/outgoing?limit=1");
    }
    if (c.vatId !== v.oib) throw new OdbioPosrednik(`API ključ pripada drugoj tvrtki: ${c.companyName}, OIB ${c.vatId}`);
    if (!c.documents.canSend || !c.documents.canReceive) throw new OdbioPosrednik("Tvrtki kod ePoslovanja nije uključeno slanje i primanje eRačuna");
    if (!c.fiscalization.automaticFiscalizeOutgoingInvoices || !c.fiscalization.automaticFiscalizeIncomingInvoices)
      throw new OdbioPosrednik("Kod ePoslovanja uključite automatsku fiskalizaciju izlaznih i ulaznih računa, jer ih Aldo ne prijavljuje zasebno");
  },
  async posalji(v, xml, r) {
    try { return String((await zovi(v, "/document/send", { document: xml, softwareId: v.pristup.program })).id); } catch (e) {
      if (!kaze(e, /nije registriran u AMS-u/)) throw e;
    }
    try { await zovi(v, "/ereporting/reportdocument", { document: xml, type: "IR" }); } catch (e) { if (!kaze(e, VEC_PRIJAVLJENO)) throw e; }
    return PRIJAVLJEN + r.oznaka;
  },
  async nadji(v, r) {
    try {
      return String((await zovi(v, `/document/statuslookup?${upit({ documentId: r.oznaka, supplierPartyVATId: v.oib, customerPartyVATId: r.kupac, issueYear: r.datum.slice(0, 4) })}`)).id);
    } catch (e) { if (kaze(e, /Dokument nije pronađen/)) return null; throw e; }
  },
  async stanje(v, id): Promise<StanjeERacuna> {
    if (id.startsWith(PRIJAVLJEN)) return { stanje: "poslan", opis: "Kupac nije u adresaru za eRačune. Pošaljite mu račun kao PDF ili na papiru" };
    const d = await zovi(v, `/document/status/${id}`), zadnji = (d.statusHistory ?? []).filter((s: any) => s.status === d.status).at(-1);
    if (d.status === 6) return { stanje: "odbijen", opis: zadnji?.note || undefined };
    if (d.status === 9) return { stanje: "neuspjelo", opis: zadnji?.statusText || undefined };
    const prijave = (d.eReportingRequests ?? []).filter((p: any) => p.type === 1), greska = prijave.find((p: any) => p.success === false);
    if (greska && !prijave.some((p: any) => p.success)) return { stanje: "neuspjelo", opis: [greska.errorCode, greska.errorDescription].filter(Boolean).join(" ") || "eRačun nije fiskaliziran" };
    return { stanje: [5, 7, 8].includes(d.status) ? "prihvacen" : d.status === 4 ? "preuzet" : "poslan" };
  },
  async primljeni(v, od) {
    const svi: any[] = [], STRANICA = 1000;
    for (let n = STRANICA; n === STRANICA;) {
      const s = await zovi(v, `/document/incoming?${upit({ insertedFrom: `${od}T00:00:00`, limit: String(STRANICA), offset: String(svi.length) })}`);
      svi.push(...s);
      n = s.length;
    }
    return svi.map((x) => ({ id: String(x.id), oznaka: String(x.documentId) }));
  },
  async preuzmi(v, id) { return (await zovi(v, `/document/get/${id}`)).document; },
  async prijaviNaplatu(v, id, n, r) {
    const prijavljen = id.startsWith(PRIJAVLJEN);
    try {
      await zovi(v, `/ereporting/paid${prijavljen ? "" : `/${id}`}`, { ...(prijavljen ? stranke(v, r) : {}), paymentDate: n.datum, paidAmount: n.iznos, paymentType: { T: 1, O: 2, Z: 3 }[n.nacin] });
    } catch (e) { if (!kaze(e, VEC_PRIJAVLJENO)) throw e; }
  },
  async odbij(v, id, o) {
    if ((await zovi(v, `/document/status/${id}`)).status !== 6) await zovi(v, `/document/changestatus/${id}`, { status: 6, changedOn: new Date().toISOString(), note: o.razlog });
    try {
      await zovi(v, `/ereporting/rejected/${id}`, { rejectionDate: o.datum, rejectionType: { N: 1, U: 2, O: 3 }[o.vrsta], rejectionReason: o.razlog });
    } catch (e) { if (!kaze(e, /već je evidentirano|već ima ovaj zapis evidentiran/)) throw e; }
  },
};
