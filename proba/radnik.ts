import "./zamjene/sredina.ts";
import datoteke from "virtual:datoteke";
import { aplikacija } from "../src/server/aplikacija.ts";
import { Prijava, sazmi } from "../src/server/prijava.ts";
import { danas } from "../src/server/radnja.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import { dodajTestnu } from "../src/testna.ts";
import { Datoteke, PohranaPreglednika } from "./pohrana.ts";
import { iskljuceno } from "./iskljuceno.ts";
import { obrisiSve, osigurajMjesta, pokreni, uTrajno } from "./zamjene/baza.ts";
import fs from "./zamjene/datoteke.ts";
import { PORUKA } from "./zamjene/nema.ts";

const MAPA = "/podaci", GOST = { korisnickoIme: "gost", lozinka: "proba" };
const javi = (p: object, prijenos: Transferable[] = []) => (self as unknown as Worker).postMessage(p, prijenos);

interface Zahtjev { id: number; put: string; metoda: string; zaglavlja: Record<string, string>; tijelo?: string | ArrayBuffer }
type Ured = { odgovori(z: Zahtjev): Promise<Response> };

async function otvori(): Promise<Ured> {
  const [{ trajno, prvi }, paket] = await Promise.all([pokreni(), fetch(datoteke).then((r) => r.json() as Promise<Record<string, string>>)]);
  for (const [put, sadrzaj] of Object.entries(paket)) {
    fs.mkdirSync(put.replace(/\/[^/]*$/, ""), { recursive: true });
    fs.writeFileSync(put, /\.(xls|png)$/.test(put) ? Buffer.from(sadrzaj, "base64") : sadrzaj);
  }
  fs.mkdirSync("/privremeno", { recursive: true });

  const novi = () => new SqliteUred(MAPA, new PohranaPreglednika());
  let spremljeno = new Datoteke(MAPA), ured: SqliteUred;
  if (prvi) {
    javi({ stanje: "priprema" });
    ured = novi();
    await ured.dodajKorisnika("Gost", "osoba", { korisnickoIme: GOST.korisnickoIme, lozinka: await sazmi(GOST.lozinka), administrator: true });
    await dodajTestnu(ured, danas());
    spremljeno.spremi();
    await ured.zatvori();
    spremljeno.zatvori();
    await uTrajno();
    spremljeno = new Datoteke(MAPA);
  }
  ured = novi();
  await ured.odbaciPrekinute();
  const gost = (await ured.zaPrijavu(GOST.korisnickoIme))!.id, { app } = await aplikacija(ured, { podaci: MAPA, pokretanje: "server" });
  const prijavi = async () => `aldo=${await new Prijava(ured).otvori(gost, { uredjaj: "Preglednik", adresa: null })}`;
  let kolacic = await prijavi();

  const pitaj = async (z: Zahtjev) => {
    const zahtjev = new Request(new URL(z.put, "http://aldo.proba"), { method: z.metoda, body: z.tijelo });
    const zaglavlja = new Headers({ ...z.zaglavlja, cookie: kolacic, host: "aldo.proba" });
    if (z.tijelo !== undefined) zaglavlja.set("content-length", String(typeof z.tijelo === "string" ? new TextEncoder().encode(z.tijelo).length : z.tijelo.byteLength));
    Object.defineProperty(zahtjev, "headers", { value: zaglavlja });
    return app.fetch(zahtjev);
  };
  return {
    async odgovori(z) {
      const put = z.put.replace(/^\/api\/v1|\?.*$/g, "");
      if (z.metoda === "POST" && iskljuceno(put)) return Response.json({ poruka: PORUKA }, { status: 403 });
      if (z.metoda !== "GET") await osigurajMjesta();
      let r = await pitaj(z);
      if (r.status === 401) { kolacic = await prijavi(); r = await pitaj(z); }
      if (z.metoda !== "GET") spremljeno.spremi();
      if (put === "/sjednica") return Response.json({ ...(await r.json() as object), proba: { trajno, lozinka: GOST.lozinka } });
      return r;
    },
  };
}

let ured: Promise<Ured> | undefined;
async function primi(z: Zahtjev): Promise<void> {
  let r: Response;
  try { r = await (await ured!).odgovori(z); } catch (e) { console.error(e); r = Response.json({ poruka: "Greška na serveru. Ništa nije spremljeno." }, { status: 500 }); }
  const javiDio = (d: object, prijenos: Transferable[] = []) => javi({ id: z.id, ...d }, prijenos);
  javiDio({ status: r.status, zaglavlja: [...r.headers] });
  const c = r.body?.getReader();
  try { for (let x = await c?.read(); x && !x.done; x = await c!.read()) javiDio({ dio: x.value }); } catch (e) { console.error(e); }
  javiDio({ kraj: true });
}

self.onmessage = ({ data }: MessageEvent<Zahtjev | "ispocetka">) => {
  if (data === "ispocetka") void Promise.resolve(ured).catch(() => {}).then(obrisiSve).finally(() => javi({ stanje: "obrisano" }));
  else void primi(data);
};
const cekanje = setTimeout(() => javi({ stanje: "ceka" }), 500);
void navigator.locks.request("aldo-proba", async () => {
  clearTimeout(cekanje);
  javi({ stanje: "otvara" });
  ured = otvori();
  await ured.then(() => javi({ stanje: "spremno" }), (e) => { console.error(e); javi({ stanje: "greska" }); });
  await new Promise(() => {});
});
