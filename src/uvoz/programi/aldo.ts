import { createHash } from "node:crypto";
import { closeSync, copyFileSync, createReadStream, existsSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, renameSync } from "node:fs";
import { basename, join } from "node:path";
import { StringDecoder } from "node:string_decoder";
import { z } from "zod";
import type { ZapisIzvoza } from "../../izvoz.ts";
import { SVI_MODULI } from "../../moduli.ts";
import { raspakiraj } from "../../raspakiraj.ts";
import { datotekeSheme, otvoriBazu } from "../../sqlite/baza.ts";
import { uMapi } from "../../sqlite/knjige.ts";
import { type IzvorTablica, izTablica, NeispravnaTablica, prepoznajShemu, type Redak } from "../../sqlite/izTablica.ts";
import { VRSTE_KLIJENATA, type VrstaKlijenta } from "../../ured.ts";
import type { GotoveKnjige, Kontrola } from "../prijenos.ts";
import { Necitljivo, procitajTablicu } from "../tablica.ts";
import type { Prepoznato } from "./index.ts";

const ZAPIS = "aldo.json", OPIS = "PROCITAJ-ME.txt", PREGLED = "pregled.xlsx", ZIP = "izvoz.zip";
const PRVA_SHEMA = 38;
const DATOTEKA = new RegExp(`^(${[ZAPIS, OPIS, PREGLED].map((n) => n.replace(".", "\\.")).join("|")}|tablice/[a-z_]+\\.json|dokumenti/[^/\\\\:\\0]+)$`);
const izIzvoza = (put: string) => DATOTEKA.test(put) && !/\/\.{1,2}$/.test(put);

export function prepoznajAldo(putovi: string[]): Prepoznato | null {
  if (putovi.some((p) => /^aldo-kopija-.*\.zip(\.age)?$/.test(basename(p)))) throw new Necitljivo("Ovo je sigurnosna kopija cijelog Alda, a ne izvoz jednog klijenta. Vraća se na prvom ekranu novog Alda");
  const korijeni = putovi.filter((p) => /(^|\/)tablice\/tvrtka\.json$/.test(p)).map((p) => p.slice(0, -"tablice/tvrtka.json".length));
  const zipovi = putovi.filter((p) => /^aldo-izvoz-.*\.zip$/i.test(basename(p)));
  if (!zipovi.length && putovi.length === 1 && /\.zip$/i.test(putovi[0]!)) zipovi.push(putovi[0]!);
  if (korijeni.length + zipovi.length > 1 && !(korijeni.length === 1 && zipovi.length === 1)) throw new Necitljivo("U odabranom je više izvoza iz Alda. Odaberite samo jedan");
  if (zipovi.length) return { datoteke: [{ izvor: zipovi[0]!, cilj: ZIP }] };
  const [korijen] = korijeni;
  if (korijen === undefined) return null;
  return { datoteke: putovi.filter((p) => p.startsWith(korijen) && izIzvoza(p.slice(korijen.length))).map((izvor) => ({ izvor, cilj: izvor.slice(korijen.length) })) };
}

const zapisIzvoza = z.object({
  aldo: z.literal("izvoz"), shema: z.int().min(PRVA_SHEMA),
  klijent: z.object({ naziv: z.string(), oib: z.string().nullable(), vrsta: z.enum(Object.keys(VRSTE_KLIJENATA) as [VrstaKlijenta, ...VrstaKlijenta[]]), iskljuceni: z.array(z.string()) }),
  redaka: z.record(z.string(), z.int()), salda: z.array(z.object({ naDan: z.iso.date(), konta: z.record(z.string(), z.int()) })),
});
const promijenjen = (sto: string, uzrok?: unknown) => new Necitljivo(`Izvoz nije cijel ili je mijenjan: ${sto}. Napravite novi ili preuzmite isti ponovno`, { cause: uzrok });

function* redci(put: string, naziv: string): Generator<Redak> {
  const d = openSync(put, "r"), b = Buffer.alloc(1 << 16), znakovi = new StringDecoder("utf8");
  let ostatak = "", kraj = false;
  const procitaj = (t: string): Redak | null => {
    if (t === "[" || t === "") return null;
    if (t === "]") { kraj = true; return null; }
    try {
      const r: unknown = JSON.parse(t.endsWith(",") ? t.slice(0, -1) : t);
      if (r && typeof r === "object" && !Array.isArray(r)) return r as Redak;
    } catch { }
    throw promijenjen(`tablica ${naziv}`);
  };
  try {
    for (let n: number; (n = readSync(d, b)) > 0;) {
      const dijelovi = (ostatak + znakovi.write(b.subarray(0, n))).split("\n");
      ostatak = dijelovi.pop()!;
      for (const t of dijelovi) { const r = procitaj(t.trimEnd()); if (r) yield r; }
    }
    procitaj(ostatak.trim());
    if (!kraj) throw promijenjen(`tablica ${naziv}`);
  } finally { closeSync(d); }
}

export async function izAlda(izvor: string, radna: string): Promise<GotoveKnjige> {
  const zip = existsSync(join(izvor, "tablice")) ? null : readdirSync(izvor).filter((f) => /\.zip$/i.test(f));
  if (zip && zip.length !== 1) throw new Necitljivo("U mapi mora biti jedan izvoz iz Alda");
  const mapa = zip ? join(radna, "izvoz") : izvor;
  if (zip) await raspakiraj(join(izvor, zip[0]!), mapa, { nijeZip: () => new Necitljivo("Ova datoteka nije izvoz iz Alda"), ostecen: (uzrok) => promijenjen("ZIP", uzrok) }, (nazivi) => {
    if (!nazivi.includes("tablice/tvrtka.json")) throw new Necitljivo("Ova datoteka nije izvoz iz Alda");
    return nazivi.filter(izIzvoza);
  });

  const zapis = procitajZapis(mapa), napomene: string[] = [], baza = join(radna, "knjige.sqlite"), najnovija = datotekeSheme("tvrtka").length;
  const nazivi = readdirSync(join(mapa, "tablice")).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).sort();
  const tablice: IzvorTablica = { nazivi, redovi: (n) => redci(join(mapa, "tablice", `${n}.json`), n) };
  const shema = zapis?.shema ?? prepoznajShemu(tablice, PRVA_SHEMA);
  if (shema === null || shema > najnovija) throw new Necitljivo("Izvoz je iz novije verzije Alda. Prvo nadogradite Aldo");
  const upisano = (() => {
    try { return izTablica(baza, shema, tablice); } catch (e) { if (e instanceof NeispravnaTablica) throw promijenjen(`tablica ${e.tablica}`, e); throw e; }
  })();
  for (const t of new Set([...Object.keys(zapis?.redaka ?? {}), ...(zapis ? nazivi : [])])) if (upisano.redaka[t] !== zapis!.redaka[t]) throw promijenjen(`tablica ${t}`);
  if (upisano.prekinuto.length) throw promijenjen(`tablica ${upisano.prekinuto[0]}`);

  const b = otvoriBazu(baza, "tvrtka"), koliko = (t: string) => b.prepare(`select count(*) as n from ${t}`).get()!.n as number;
  try {
    const tvrtka = b.prepare("select naziv, oib from tvrtka").get() as { naziv: string; oib: string | null } | undefined;
    if (!tvrtka) throw promijenjen("tablica tvrtka");
    const dani = b.prepare("select min(datum) as od, max(datum) as do from temeljnica").get() as { od: string | null; do: string | null };
    const dokumenti = b.prepare("select naziv, sazetak, datoteka from dokument order by naziv").all() as unknown as ZapisDokumenta[];
    const nema = await slozi(dokumenti, join(mapa, "dokumenti"), join(radna, "dokumenti"), !!zip);
    for (const n of nema) napomene.push(`Dokumenta ${n} nema u izvozu ili je mijenjan, pa nije vraćen.`);
    if (!zapis) napomene.push("Izvoz je iz starije verzije Alda, u kojoj ne piše koji su moduli bili isključeni. Isključite ih ponovno u postavkama klijenta.");
    napomene.push("Pristup klijentu imate samo vi. Ostalim korisnicima dodijelite ga ponovno.");
    napomene.push("Certifikata, posrednika za eRačune i drugih povezanih usluga nema u izvozu. Postavite ih ponovno.");
    napomene.push("Razgovora s modelom i ranijih zapisa s ekrana Povijest nema u izvozu.");
    return {
      program: "Aldo", baza, dokumenti: join(radna, "dokumenti"), napomene,
      klijent: { naziv: tvrtka.naziv, oib: tvrtka.oib ?? undefined, vrsta: zapis?.klijent.vrsta ?? staraVrsta(mapa), iskljuceni: SVI_MODULI.filter((m) => zapis?.klijent.iskljuceni.includes(m)) },
      sazetak: { od: dani.od ?? undefined, do: dani.do ?? undefined, temeljnica: koliko("temeljnica"), konta: koliko("konto"), partnera: koliko("partner"), racuna: koliko("racun"), dokumenata: dokumenti.length - nema.length, sredstava: koliko("sredstvo") },
      kontrole: zapis ? zapis.salda.map(({ naDan, konta }) => kontrola(naDan, Object.entries(konta))) : dani.do ? [await izPregleda(mapa, dani.do)] : [],
    };
  } finally { b.close(); }
}

function procitajZapis(mapa: string): ZapisIzvoza | null {
  const put = join(mapa, ZAPIS);
  if (!existsSync(put)) return null;
  let sadrzaj: unknown;
  try { sadrzaj = JSON.parse(readFileSync(put, "utf8")); } catch (e) { throw promijenjen(ZAPIS, e); }
  const r = zapisIzvoza.safeParse(sadrzaj);
  if (!r.success) throw promijenjen(ZAPIS, r.error);
  return r.data as ZapisIzvoza;
}

const kontrola = (naDan: string, salda: Iterable<[string, number]>): Kontrola => ({ naDan, salda: new Map([...salda].map(([k, saldo]) => [k, { saldo, odstupanje: 0 }])), otvoreno: new Map() });

async function izPregleda(mapa: string, naDan: string): Promise<Kontrola> {
  const put = join(mapa, PREGLED), salda = new Map<string, number>();
  if (!existsSync(put)) throw promijenjen(PREGLED);
  for (const l of (await procitajTablicu(PREGLED, readFileSync(put))).filter((x) => x.naziv.startsWith("Glavna knjiga"))) {
    const [konto, duguje, potrazuje] = ["Konto", "Duguje", "Potražuje"].map((n) => l.redovi[0]!.indexOf(n)) as [number, number, number];
    for (const r of l.redovi.slice(1)) salda.set(String(r[konto]), (salda.get(String(r[konto])) ?? 0) + Math.round(Number(r[duguje] ?? 0) * 100) - Math.round(Number(r[potrazuje] ?? 0) * 100));
  }
  return kontrola(naDan, salda);
}

function staraVrsta(mapa: string): VrstaKlijenta {
  const put = join(mapa, OPIS), naziv = existsSync(put) ? /^Vrsta: (.+?)\r?$/m.exec(readFileSync(put, "utf8"))?.[1] : undefined;
  const vrsta = (Object.keys(VRSTE_KLIJENATA) as VrstaKlijenta[]).find((v) => VRSTE_KLIJENATA[v] === naziv);
  if (!vrsta) throw promijenjen(OPIS);
  return vrsta;
}

interface ZapisDokumenta { naziv: string; sazetak: string; datoteka: string }
async function slozi(dokumenti: ZapisDokumenta[], izvor: string, cilj: string, premjesti: boolean): Promise<string[]> {
  if (dokumenti.some((d) => !uMapi(d.datoteka))) throw promijenjen("tablica dokument");
  mkdirSync(cilj);
  const trazeni = new Map(dokumenti.map((d) => [d.sazetak, d]));
  for (const f of existsSync(izvor) ? readdirSync(izvor, { withFileTypes: true }) : []) {
    if (!f.isFile()) continue;
    const put = join(izvor, f.name), h = createHash("sha256");
    for await (const dio of createReadStream(put)) h.update(dio);
    const sazetak = h.digest("hex"), d = trazeni.get(sazetak);
    if (!d) continue;
    if (premjesti) renameSync(put, join(cilj, d.datoteka)); else copyFileSync(put, join(cilj, d.datoteka));
    trazeni.delete(sazetak);
  }
  return [...trazeni.values()].map((d) => d.naziv);
}
