import type { Posrednik, StanjeERacuna, Veza } from "./posrednik.ts";
import { OdbioPosrednik, porukaIz, zahtjev } from "./posrednik.ts";

const adrese = { test: "https://demo.moj-eracun.hr", produkcija: "https://www.moj-eracun.hr" };

async function zovi(v: Veza, put: string, tijelo: object = {}): Promise<any> {
  const { korisnik, lozinka, jedinica, program } = v.pristup;
  const t = await zahtjev(`${adrese[v.okolina]}${put}`, { tijelo: { Username: korisnik, Password: lozinka, CompanyId: v.oib, ...(jedinica ? { CompanyBu: jedinica } : {}), SoftwareId: program, ...tijelo } });
  try { return JSON.parse(t); } catch { return t; }
}
const jedan = (x: any) => (Array.isArray(x) ? x[0] : x);

export const mer: Posrednik = {
  naziv: "mer (Moj-eRačun)",
  polja: [
    { ime: "korisnik", naziv: "Korisnički broj" }, { ime: "lozinka", naziv: "Lozinka za API", tajno: true },
    { ime: "program", naziv: "Oznaka programa (SoftwareId)" }, { ime: "jedinica", naziv: "Poslovna jedinica, ako je imate", neobvezno: true },
  ],
  adrese,
  async provjeri(v) {
    const danas = new Date().toISOString().slice(0, 10), r = await zovi(v, "/apis/v2/queryInbox", { From: danas, To: danas });
    if (!Array.isArray(r)) throw new OdbioPosrednik(porukaIz(JSON.stringify(r)) || "Prijava nije uspjela");
  },
  async posalji(v, xml) {
    const r = await zovi(v, "/apis/v2/send", { File: xml });
    if (!r?.ElectronicId) throw new OdbioPosrednik(porukaIz(JSON.stringify(r)) || "Posrednik nije vratio oznaku eRačuna");
    return String(r.ElectronicId);
  },
  async nadji(v, r) {
    const p = await zovi(v, "/apis/v2/queryOutbox", { From: r.datum });
    if (!Array.isArray(p)) throw new Error(porukaIz(JSON.stringify(p)));
    const ima = p.find((x) => x.DocumentNr === r.oznaka && x.StatusId !== 50);
    return ima ? String(ima.ElectronicId) : null;
  },
  async stanje(v, id): Promise<StanjeERacuna> {
    const r = jedan(await zovi(v, "/apis/v2/queryDocumentProcessStatusOutbox", { ElectronicId: Number(id) }));
    if (!r) throw new Error("Posrednik ne nalazi eRačun");
    if (r.DocumentProcessStatusId === 1) return { stanje: "odbijen", opis: r.RejectReason ?? undefined };
    if (r.StatusId === 50) return { stanje: "neuspjelo", opis: r.StatusName };
    if (r.OutboundFiscalizationStatus === 1) {
      const f = jedan(await zovi(v, "/api/fiscalization/statusOutbox", { ElectronicId: Number(id), MessageType: 0 })), m = jedan(f?.messages) ?? f;
      return { stanje: "neuspjelo", opis: [m?.errorCode, m?.errorCodeDescription].filter(Boolean).join(" ") || "eRačun nije fiskaliziran" };
    }
    if (r.StatusId === 70) return { stanje: "poslan", opis: "Kupac nije u adresaru za eRačune. Pošaljite mu račun kao PDF ili na papiru" };
    return { stanje: [0, 2, 3].includes(r.DocumentProcessStatusId) ? "prihvacen" : r.StatusId === 40 ? "preuzet" : "poslan" };
  },
  async primljeni(v, od) {
    const r = await zovi(v, "/apis/v2/queryInbox", { From: od });
    if (!Array.isArray(r)) throw new Error(porukaIz(JSON.stringify(r)));
    return r.filter((x) => x.StatusId === 30 || x.StatusId === 40).map((x) => ({ id: String(x.ElectronicId), oznaka: String(x.DocumentNr) }));
  },
  async preuzmi(v, id) {
    const r = await zovi(v, "/apis/v2/receive", { ElectronicId: Number(id) });
    if (typeof r !== "string") throw new Error(porukaIz(JSON.stringify(r)));
    return r;
  },
  async prijaviNaplatu(v, id, n) {
    await zovi(v, "/api/fiscalization/markPaid", { ElectronicId: Number(id), PaymentDate: n.datum, PaymentAmount: n.iznos, PaymentMethod: n.nacin });
  },
  async odbij(v, id, o) {
    await zovi(v, "/api/fiscalization/reject", { ElectronicId: Number(id), RejectionDate: o.datum, RejectionReasonType: o.vrsta, RejectionReasonDescription: o.razlog });
  },
};
