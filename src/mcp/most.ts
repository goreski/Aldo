import { readdir, readFile, realpath, stat } from "node:fs/promises";
import { basename, join, relative, resolve, sep } from "node:path";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { type Alat, noviPosluzitelj } from "./posluzitelj.ts";

const adresa = (process.env.ALDO_URL ?? "").replace(/\/+$/, ""), kljuc = process.env.ALDO_KLJUC ?? "";
const mape = process.argv.slice(2).filter((m) => m && !m.startsWith("${"));
const NAJVECA = 64 * 1024 * 1024;

async function zovi(put: string, o: RequestInit = {}): Promise<any> {
  let r: Response;
  try {
    r = await fetch(`${adresa}/api/v1${put}`, { ...o, headers: { ...o.headers, authorization: `Bearer ${kljuc}` } });
  } catch {
    throw new Error(`Aldo se ne javlja na ${adresa}. Zamolite osobu da ga pokrene.`);
  }
  const t = (await r.json().catch(() => null)) as any;
  if (!r.ok) throw new Error(r.status === 401 ? "Ključ za Aldo ne vrijedi. Novi se izrađuje u Aldu, na ekranu Povezivanje." : t?.poruka ?? `Aldo je vratio grešku ${r.status}`);
  return t;
}

const citanje = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };
const lokalni: Alat[] = mape.length ? [
  {
    name: "datoteke_popis", description: "Datoteke u mapama koje je osoba dopustila za uvoz", annotations: citanje,
    inputSchema: { type: "object", properties: { trazi: { type: "string", description: "Dio naziva" } } },
  },
  {
    name: "datoteka_pregledaj", description: "Čita jednu stranicu PDF-a ili sliku iz dopuštene mape, prepozna vrstu dokumenta i, ako može, klijenta kojem pripada. Ništa ne sprema", annotations: citanje,
    inputSchema: {
      type: "object", required: ["putanja"],
      properties: { putanja: { type: "string", description: "Iz datoteke_popis" }, stranica: { type: "integer", minimum: 1, description: "Bez ovoga prva" } },
    },
  },
  {
    name: "dokument_posalji", description: "Šalje datoteku s računala u Aldo i vraća dokumentId. Sadržaj ne prolazi kroz razgovor", annotations: { ...citanje, readOnlyHint: false },
    inputSchema: {
      type: "object", required: ["tvrtkaId", "putanja"],
      properties: { tvrtkaId: { type: "string", format: "uuid" }, putanja: { type: "string", description: "Iz datoteke_popis" } },
    },
  },
] : [];

async function datoteke(trazi: string) {
  const nadjeno: { putanja: string; velicina: number; izmijenjeno: string }[] = [];
  for (const m of mape)
    for (const d of await readdir(m, { withFileTypes: true, recursive: true })) {
      if (!d.isFile() || d.name.startsWith(".") || d.name.startsWith("~$") || !d.name.toLowerCase().includes(trazi.toLowerCase())) continue;
      if (nadjeno.length === 200) return { datoteke: nadjeno, poruka: "Prikazano je prvih 200. Suzite traženje." };
      const putanja = join(d.parentPath, d.name), s = await stat(putanja).catch(() => null);
      if (s) nadjeno.push({ putanja, velicina: s.size, izmijenjeno: s.mtime.toISOString() });
    }
  return { datoteke: nadjeno };
}

async function procitaj(putanja: string) {
  const prava = await realpath(resolve(mape[0]!, putanja)).catch(() => { throw new Error("Datoteka ne postoji"); });
  const dopustene = await Promise.all(mape.map((m) => realpath(m)));
  if (!dopustene.some((m) => { const r = relative(m, prava); return r && r !== ".." && !r.startsWith(`..${sep}`) && resolve(m, r) === prava && !/^[A-Za-z]:/.test(r); }))
    throw new Error("Datoteka nije u mapi koju je osoba dopustila");
  const s = await stat(prava);
  if (!s.isFile()) throw new Error("To nije datoteka");
  if (s.size > NAJVECA) throw new Error("Datoteka je veća od 64 MB");
  return { naziv: encodeURIComponent(basename(prava)), o: { method: "POST", headers: { "content-type": "application/octet-stream" }, body: await readFile(prava) } };
}
async function posalji(tvrtkaId: string, putanja: string) {
  const { naziv, o } = await procitaj(putanja);
  return zovi(`/tvrtke/${encodeURIComponent(tvrtkaId)}/dokumenti?naziv=${naziv}`, o);
}
async function pregledaj(putanja: string, stranica: number) {
  const { naziv, o } = await procitaj(putanja);
  return zovi(`/dokumenti/prepoznaj?naziv=${naziv}&stranica=${stranica}`, o);
}

const NOVI: Alat = {
  name: "novi_alati", annotations: { ...citanje, readOnlyHint: false },
  description: "Alati Alda kojih nema na vašem popisu, jer je Aldo u međuvremenu nadograđen ili nije bio pokrenut. Ako vam nedostaje alat za ono što osoba traži, pogledajte ovdje prije nego što kažete da ne možete. Bez polja vraća popis, uz ime oblik ulaza tog alata, a uz ime i ulaz poziva ga",
  inputSchema: { type: "object", properties: { ime: { type: "string", description: "Naziv alata" }, ulaz: { type: "object", description: "Podaci za alat. Kad ih alat ne traži, pošaljite {}" } } },
};
const OSVJEZI = 30_000;
let poslano = new Map<string, string>(), sada: Alat[] = [], kad = 0, javljeno = "";
const potpis = (popis: Alat[]) => new Map(popis.map((a) => [a.name, JSON.stringify(a)]));
async function ucitaj(): Promise<Alat[]> {
  sada = (await zovi("/alati")) as Alat[];
  kad = Date.now();
  return sada;
}
const razlika = () => sada.filter((a) => poslano.get(a.name) !== JSON.stringify(a));

async function noviAlati(ime?: string, ulaz?: Record<string, unknown>) {
  if (ime && ulaz) return pozoviAldo(ime, ulaz);
  await ucitaj();
  if (!ime) {
    const novi = razlika();
    return novi.length ? { alati: novi.map((a) => ({ ime: a.name, opis: a.description })), poruka: "Pošaljite ime da dobijete oblik ulaza, a ime i ulaz da alat pozovete." } : { alati: [], poruka: "Na popisu već imate sve alate." };
  }
  const a = sada.find((x) => x.name === ime);
  if (!a) throw new Error("Taj alat ne postoji");
  return { ime, opis: a.description, ulaz: a.inputSchema };
}
const pozoviAldo = (ime: string, ulaz: Record<string, unknown>) => zovi(`/alati/${encodeURIComponent(ime)}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(ulaz) });

serveStdio(() => noviPosluzitelj({
  popis: async () => {
    const popis = await ucitaj().catch(() => []);
    poslano = potpis(popis);
    return [...lokalni, NOVI, ...popis];
  },
  zastario: async () => {
    if (Date.now() - kad > OSVJEZI) await ucitaj().catch(() => {});
    const novi = razlika().map((a) => a.name), kljucevi = novi.join(", ");
    if (!novi.length) { javljeno = ""; return null; }
    const prvi = kljucevi !== javljeno;
    javljeno = kljucevi;
    return { prvi, poruka: `Vaš popis alata stariji je od Alda. ${novi.length > 12 ? `Novih ili promijenjenih alata ima ${novi.length}.` : `Novi ili promijenjeni: ${kljucevi}.`} Koristite ih kroz alat novi_alati. Da budu i na popisu, osoba treba do kraja zatvoriti i ponovno pokrenuti aplikaciju Claude.` };
  },
  pozovi: async (ime, ulaz) => {
    if (lokalni.length && ime === "datoteke_popis") return datoteke(String(ulaz.trazi ?? ""));
    if (lokalni.length && ime === "datoteka_pregledaj") return pregledaj(String(ulaz.putanja), Number(ulaz.stranica ?? 1));
    if (lokalni.length && ime === "dokument_posalji") return posalji(String(ulaz.tvrtkaId), String(ulaz.putanja));
    if (ime === NOVI.name) return noviAlati(ulaz.ime as string | undefined, ulaz.ulaz as Record<string, unknown> | undefined);
    return pozoviAldo(ime, ulaz);
  },
}));
