import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { z } from "zod";
import { slovo, uDatum } from "../pravila.ts";
import { type Celija, type List, Necitljivo, procitajTablicu } from "../tablica.ts";
import { potpun, VRSTE_TABLICA, type VrstaTablice } from "../poljaTablica.ts";
import type { Prepoznato } from "./index.ts";

const OBLICI_DATUMA = ["DD.MM.GGGG", "GGGG-MM-DD", "DD/MM/GGGG", "MM/DD/GGGG", "GGGGMMDD", "DD.MM.GG"] as const;
export const opisLista = z.object({
  datoteka: z.string().min(1).max(200), list: z.string().max(200),
  vrsta: z.enum(Object.keys(VRSTE_TABLICA) as [VrstaTablice, ...VrstaTablice[]]).nullable(),
  zaglavlje: z.int().min(0).max(1000),
  stupci: z.record(z.string().max(40), z.string().regex(/^[A-Z]{1,2}$/)),
  oblikDatuma: z.enum(OBLICI_DATUMA).default("DD.MM.GGGG"), decimalniZnak: z.enum([",", "."]).default(","), naDan: z.iso.date().optional(),
});
export type OpisLista = z.infer<typeof opisLista>;
export interface ProcitanaTablica { opis: OpisLista; stupci: { slovo: string; naziv: string; primjer: string }[] }

const TABLICA = /\.(xlsx|xls|csv|tsv|txt|dbf)$/i;
export function prepoznajTablice(putovi: string[]): Prepoznato | null {
  const datoteke = putovi.filter((p) => { const n = basename(p); return (TABLICA.test(n) && !n.startsWith("~$")) || n === "uvoz.json"; }).map((izvor) => ({ izvor, cilj: basename(izvor) }));
  if (!datoteke.some((d) => TABLICA.test(d.cilj))) return null;
  if (datoteke.length > 60) throw new Necitljivo("U odabranom je previše tablica. Odaberite samo glavnu knjigu, kontni plan, partnere i bruto bilancu");
  const vidjeno = new Set<string>();
  for (const { cilj } of datoteke) {
    if (vidjeno.has(cilj.toLowerCase())) throw new Necitljivo(`Više datoteka zove se ${cilj}. Odaberite samo jednu`);
    vidjeno.add(cilj.toLowerCase());
  }
  return { datoteke };
}

const cisto = (c: Celija | undefined) => String(c ?? "").toLowerCase().replaceAll("đ", "d").normalize("NFD").replace(/[^a-z0-9]/g, "").replace(/(eur|hrk|kn)$/, "");

const NAZIVI: Record<VrstaTablice, Record<string, string[]>> = {
  temeljnice: {
    datum: ["datumknjizenja", "datumknj", "datknj", "datumtemeljnice", "datumnaloga", "datum", "dat"], konto: ["konto", "brojkonta", "sifrakonta", "kontobroj"],
    duguje: ["duguje", "dugovno", "dugovni", "dugovniiznos", "iznosduguje", "dug"], potrazuje: ["potrazuje", "potrazno", "potrazni", "potrazniiznos", "iznospotrazuje", "pot"],
    iznos: ["iznos"], strana: ["strana", "dp", "dugpot", "stranaknjizenja"], opis: ["opis", "opisknjizenja", "opisstavke", "tekst", "opistemeljnice"],
    izvorniBroj: ["nalog", "brojnaloga", "temeljnica", "brojtemeljnice", "brtemeljnice", "brnaloga", "nalogzaknjizenje"], isprava: ["isprava", "brojisprave", "dokument", "brojdokumenta", "brdokumenta"],
    datumDokumenta: ["datumdokumenta", "datumisprave", "datdok", "datumdok"], partner: ["sifrapartnera", "partner", "sifrakomitenta", "komitent", "poslovnipartner", "partnersifra", "nazivpartnera"],
    veza: ["brojracuna", "racun", "veza", "veznibroj", "vezniracun", "veznidokument"], datumRacuna: ["datumracuna"], dospijece: ["dospijece", "datumdospijeca", "valuta"],
  },
  salda: {
    konto: ["konto", "brojkonta", "sifrakonta", "kontobroj"], naziv: ["nazivkonta", "naziv", "opiskonta", "opis"], saldo: ["saldo", "konacnisaldo", "zavrsnisaldo", "stanje"],
    duguje: ["saldoduguje", "dugovnisaldo", "saldodugovni", "saldodug", "ukupnoduguje", "duguje", "dugovno", "dugovni"], potrazuje: ["saldopotrazuje", "potraznisaldo", "saldopotrazni", "saldopot", "ukupnopotrazuje", "potrazuje", "potrazno", "potrazni"],
  },
  konta: { broj: ["konto", "brojkonta", "sifrakonta", "kontobroj", "broj", "sifra", "oznaka"], naziv: ["nazivkonta", "naziv", "opiskonta", "opis"] },
  partneri: {
    oznaka: ["sifra", "sifrapartnera", "sifrakomitenta", "oznaka", "id", "broj", "rb"], naziv: ["naziv", "nazivpartnera", "partner", "komitent", "nazivkomitenta", "imeiprezime"], oib: ["oib", "oibpartnera"],
    straniPorezniBroj: ["pdvid", "pdvidbroj", "vatid", "vat", "stranporeznibroj", "straniporeznibroj"], adresa: ["adresa", "ulica", "ulicaibroj"], postanskiBroj: ["postanskibroj", "ptt", "posta", "pbroj"],
    mjesto: ["mjesto", "grad"], drzava: ["oznakadrzave", "drzava"], email: ["email", "eposta", "eadresa", "mail"], iban: ["iban", "ziroracun"],
  },
};
const SVI_NAZIVI = new Set(Object.values(NAZIVI).flatMap((v) => Object.values(v).flat()));

function nadjiZaglavlje(redovi: Celija[][]): number {
  let najbolji = 0, naj = 1;
  redovi.slice(0, 30).forEach((r, i) => { const n = r.filter((c) => SVI_NAZIVI.has(cisto(c))).length; if (n > naj) [naj, najbolji] = [n, i + 1]; });
  return najbolji;
}

function nadjiStupce(vrsta: VrstaTablice, nazivi: string[]): Record<string, string> {
  const r: Record<string, string> = {}, uzeti = new Set<number>();
  for (const [polje, moguci] of Object.entries(NAZIVI[vrsta])) for (const m of moguci) {
    const i = vrsta === "salda" ? nazivi.lastIndexOf(m) : nazivi.indexOf(m);
    if (i < 0 || uzeti.has(i)) continue;
    r[polje] = slovo(i);
    uzeti.add(i);
    break;
  }
  if (r.saldo) { delete r.duguje; delete r.potrazuje; }
  if (r.duguje && r.potrazuje) { delete r.iznos; delete r.strana; }
  return r;
}

const brojStupca = (s: string) => [...s].reduce((a, x) => a * 26 + x.charCodeAt(0) - 64, 0) - 1;
const vrijednosti = (redovi: Celija[][], od: number, stupac: string | undefined) => (stupac ? redovi.slice(od, od + 500).map((r) => r[brojStupca(stupac)]).filter((c) => c !== null && c !== undefined && String(c).trim() !== "") : []) as (string | number)[];

function pogodiDatum(uzorak: (string | number)[]): OpisLista["oblikDatuma"] {
  const t = uzorak.map(String);
  if (t.length && t.every((x) => /^\d{8}$/.test(x))) return "GGGGMMDD";
  if (t.some((x) => /^\d{4}\D/.test(x))) return "GGGG-MM-DD";
  const dijelovi = t.map((x) => x.match(/\d+/g) ?? []).filter((d) => d.length >= 3);
  if (dijelovi.length && dijelovi.every((d) => d[2]!.length === 2)) return "DD.MM.GG";
  if (!dijelovi.some((d) => Number(d[0]) > 12) && dijelovi.some((d) => Number(d[1]) > 12)) return "MM/DD/GGGG";
  return "DD.MM.GGGG";
}
function pogodiZnak(uzorak: (string | number)[]): "," | "." {
  let zarez = 0, tocka = 0;
  for (const x of uzorak) { const m = typeof x === "string" ? /([.,])\d{1,2}\D*$/.exec(x) : null; if (m) m[1] === "," ? zarez++ : tocka++; }
  return tocka > zarez ? "." : ",";
}
function danIzNaslova(redovi: Celija[][]): string | undefined {
  const dani = redovi.flatMap((r) => r.flatMap((c) => [...String(c ?? "").matchAll(/\d{1,2}\.\s?\d{1,2}\.\s?\d{4}|\d{4}-\d{2}-\d{2}/g)].flatMap((m) => uDatum(m[0], "DD.MM.GGGG") ?? [])));
  return dani.sort().at(-1);
}

function dopuni(l: List, o: OpisLista): OpisLista {
  const s = o.stupci, datumi = vrijednosti(l.redovi, o.zaglavlje, s.datum), iznosi = [s.duguje, s.potrazuje, s.iznos, s.saldo].flatMap((x) => vrijednosti(l.redovi, o.zaglavlje, x));
  return { ...o, oblikDatuma: pogodiDatum(datumi), decimalniZnak: pogodiZnak(iznosi), naDan: o.vrsta === "salda" ? o.naDan ?? danIzNaslova(l.redovi.slice(0, Math.max(0, o.zaglavlje - 1))) : undefined };
}

function predlozi(datoteka: string, l: List): OpisLista {
  const zaglavlje = nadjiZaglavlje(l.redovi), nazivi = zaglavlje ? l.redovi[zaglavlje - 1]!.map(cisto) : [];
  const osnova = { datoteka, list: l.naziv, zaglavlje, oblikDatuma: "DD.MM.GGGG", decimalniZnak: "," } as const;
  const t = nadjiStupce("temeljnice", nazivi), s = nadjiStupce("salda", nazivi), k = nadjiStupce("konta", nazivi), p = nadjiStupce("partneri", nazivi);
  const brojke = vrijednosti(l.redovi, zaglavlje, k.broj), suKonta = brojke.length > 0 && brojke.every((x) => /^[\d\s.]{1,12}$/.test(String(x)));
  const [vrsta, stupci]: [VrstaTablice | null, Record<string, string>] = potpun({ ...osnova, vrsta: "temeljnice", stupci: t }) ? ["temeljnice", t]
    : t.konto && t.izvorniBroj && t.duguje && t.potrazuje ? ["temeljnice", t]
    : potpun({ ...osnova, vrsta: "salda", stupci: s, naDan: "2000-01-01" }) ? ["salda", s]
    : p.naziv && (p.oib || p.adresa || p.mjesto || p.iban) ? ["partneri", p]
    : k.broj && k.naziv && suKonta ? ["konta", k] : [null, {}];
  return dopuni(l, { ...osnova, vrsta, stupci });
}

async function listovi(mapa: string): Promise<{ datoteka: string; l: List }[]> {
  const svi = [];
  for (const datoteka of readdirSync(mapa).filter((d) => TABLICA.test(d)).sort((a, b) => a.localeCompare(b, "hr")))
    for (const l of await procitajTablicu(datoteka, readFileSync(join(mapa, datoteka)))) if (l.redovi.some((r) => r.some((c) => c !== null))) svi.push({ datoteka, l });
  return svi;
}

export async function procitajTablice(mapa: string, zadano?: OpisLista[]): Promise<ProcitanaTablica[]> {
  const svi = await listovi(mapa), opisi = svi.map(({ datoteka, l }) => {
    const o = zadano?.find((x) => x.datoteka === datoteka && x.list === l.naziv);
    if (!o) return predlozi(datoteka, l);
    const trazi = o.vrsta && !Object.keys(o.stupci).length && o.zaglavlje;
    return dopuni(l, trazi ? { ...o, stupci: nadjiStupce(o.vrsta!, (l.redovi[o.zaglavlje - 1] ?? []).map(cisto)) } : o);
  });
  const zadnji = zadnjiDan(svi, opisi);
  return svi.map(({ l }, i) => {
    const opis = opisi[i]!, sirina = Math.min(702, Math.max(...l.redovi.slice(0, 200).map((r) => r.length)));
    if (opis.vrsta === "salda" && !opis.naDan && zadnji) opis.naDan = zadnji;
    return { opis, stupci: Array.from({ length: sirina }, (_, j) => ({
      slovo: slovo(j), naziv: opis.zaglavlje ? String(l.redovi[opis.zaglavlje - 1]?.[j] ?? "").trim().slice(0, 80) : "", primjer: String(vrijednosti(l.redovi, opis.zaglavlje, slovo(j))[0] ?? "").slice(0, 80),
    })).filter((x) => x.naziv || x.primjer) };
  });
}

function zadnjiDan(svi: { l: List }[], opisi: OpisLista[]): string | undefined {
  return opisi.flatMap((o, i) => (o.vrsta === "temeljnice" && o.stupci.datum ? svi[i]!.l.redovi.slice(o.zaglavlje).flatMap((r) => uDatum(r[brojStupca(o.stupci.datum!)] ?? null, o.oblikDatuma) ?? []) : [])).reduce<string | undefined>((a, b) => (!a || b > a ? b : a), undefined);
}

export function zapisiOpis(mapa: string, opisi: OpisLista[]): void {
  const tablice = opisi.flatMap(({ datoteka, list, vrsta, zaglavlje, stupci: { naziv, ...stupci }, oblikDatuma, decimalniZnak, naDan }): object[] => {
    if (!vrsta) return [];
    const u = { datoteka, list, zaglavlje, oblikDatuma, decimalniZnak }, svi = { ...stupci, ...(naziv && { naziv }) }, konto = stupci.konto ?? stupci.broj;
    const samoNajniza = vrsta === "salda" || vrsta === "konta", bezKonta = konto ? [{ stupac: konto, je: "zbroj" }] : [];
    return [{ ...u, vrsta, stupci: vrsta === "salda" ? stupci : svi, preskoci: bezKonta, samoNajniza, ...(vrsta === "salda" && { naDan }) },
      ...(vrsta === "salda" && naziv && stupci.konto ? [{ ...u, vrsta: "konta", stupci: { broj: stupci.konto, naziv }, preskoci: bezKonta, samoNajniza }] : [])];
  });
  writeFileSync(join(mapa, "uvoz.json"), JSON.stringify({ program: "Drugi program", tablice }));
}
export const imaOpis = (mapa: string) => existsSync(join(mapa, "uvoz.json"));

export async function uzorci(mapa: string, redaka: number): Promise<{ datoteka: string; list: string; redci: Record<string, string>[] }[]> {
  return (await listovi(mapa)).map(({ datoteka, l }) => ({
    datoteka, list: l.naziv, redci: l.redovi.slice(0, redaka).map((r) => Object.fromEntries(r.slice(0, 60).flatMap((c, j) => (c === null ? [] : [[slovo(j), String(c).slice(0, 60)]])))),
  }));
}
