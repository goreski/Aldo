import { stanjeRacuna } from "./budzet.ts";
import { omjer } from "./iznos.ts";
import type { Centi, Knjige } from "./knjige.ts";
import { Prekrsaj } from "./knjige.ts";
import type { Modul } from "./moduli.ts";
import { izracunajGodinu, type Ulaganje } from "./ulaganja.ts";

export const VRSTE_IMOVINE = {
  novac: { naziv: "Računi i gotovina", dug: false }, stednja: { naziv: "Štednja i mirovinski fondovi", dug: false }, ulaganje: { naziv: "Ulaganja", dug: false }, kripto: { naziv: "Kriptoimovina", dug: false }, nekretnina: { naziv: "Nekretnine", dug: false },
  vozilo: { naziv: "Vozila", dug: false }, "druga-imovina": { naziv: "Druga imovina", dug: false }, kredit: { naziv: "Krediti", dug: true }, dug: { naziv: "Drugi dugovi", dug: true },
} as const;
export type VrstaImovine = keyof typeof VRSTE_IMOVINE;

export interface Vrijednost { datum: string; iznos: Centi }
export interface UvjetiKredita {
  iznos: Centi;
  kamata: number;
  prvaRata: string;
  brojRata: number;
}
export interface NovaImovina {
  vrsta: VrstaImovine;
  naziv: string;
  vrijednosti: Vrijednost[];
  kredit?: UvjetiKredita;
  oznaka?: string;
  komada?: number;
  napomena?: string;
}
export interface UpisanaImovina extends NovaImovina { id: string; spremio: string }

const odbij = (poruka: string): never => { throw new Prekrsaj("KN004", poruka); };

export function provjeriImovinu(n: NovaImovina, danas: string): void {
  if (n.kredit && n.vrsta !== "kredit") odbij("Uvjeti otplate idu samo uz kredit");
  if (n.oznaka && n.vrsta !== "ulaganje") odbij("Oznaka ide samo uz ulaganje");
  if (n.oznaka && !n.komada) odbij("Uz oznaku upišite i broj komada");
  if (!n.kredit && !n.vrijednosti.length) odbij("Upišite vrijednost");
  if (n.vrijednosti.some((v) => v.iznos < 0)) odbij("Vrijednost ne može biti negativna. Dug upišite kao kredit ili drugi dug");
  if (n.vrijednosti.some((v) => v.datum > danas)) odbij("Datum ne može biti u budućnosti");
  if (new Set(n.vrijednosti.map((v) => v.datum)).size !== n.vrijednosti.length) odbij("Za isti dan upisane su dvije vrijednosti");
}

export function danRate(prva: string, i: number): string {
  const [g, m, d] = prva.split("-").map(Number) as [number, number, number], zadnji = new Date(Date.UTC(g, m + i, 0));
  return new Date(Date.UTC(zadnji.getUTCFullYear(), zadnji.getUTCMonth(), Math.min(d, zadnji.getUTCDate()))).toISOString().slice(0, 10);
}
export function anuitet({ iznos, kamata, brojRata }: Pick<UvjetiKredita, "iznos" | "kamata" | "brojRata">): Centi {
  const r = kamata / 120_000;
  return r ? Math.round((iznos * r) / (1 - (1 + r) ** -brojRata)) : Math.round(iznos / brojRata);
}
export function ostatakKredita(k: UvjetiKredita, upisano: Vrijednost[], naDan: string): Centi | null {
  const zadnja = [...upisano].filter((v) => v.datum <= naDan).sort((a, b) => a.datum.localeCompare(b.datum)).at(-1);
  if (!zadnja && naDan < danRate(k.prvaRata, -1)) return null;
  const rata = anuitet(k), r = k.kamata / 120_000;
  let ostatak = zadnja?.iznos ?? k.iznos;
  for (let i = 0; i < k.brojRata && ostatak > 0; i++) {
    const dan = danRate(k.prvaRata, i);
    if (dan > naDan) break;
    if (zadnja && dan <= zadnja.datum) continue;
    ostatak = i === k.brojRata - 1 ? 0 : Math.max(0, ostatak - (rata - Math.round(ostatak * r)));
  }
  return ostatak;
}

export const IZVORI_IZNOSA = { izvod: "Prema izvodu", nabavna: "Po nabavnoj vrijednosti", upisano: "Upisano", otplata: "Prema planu otplate" } as const;
export type IzvorIznosa = keyof typeof IZVORI_IZNOSA;
export interface RedNetoImovine { izvor: IzvorIznosa; id: string | null; vrsta: VrstaImovine; naziv: string; oznaka?: string; komada?: number; iznos: Centi; datum: string }
export interface StanjeNetoImovine { datum: string; ukupnaImovina: Centi; ukupniDugovi: Centi; netoImovina: Centi }
export interface PregledNetoImovine extends StanjeNetoImovine {
  redovi: RedNetoImovine[];
  bezStanja: string[];
  povijest: StanjeNetoImovine[];
}

interface Podaci { racuni: { id: string; naziv: string }[]; izvodi: Awaited<ReturnType<Knjige["izvodiBudzeta"]>>; stavke: Awaited<ReturnType<Knjige["stavkeBudzeta"]>>; ulaganja: Ulaganje[]; upisano: UpisanaImovina[] }

const zadnjaDo = (v: Vrijednost[], naDan: string) => v.filter((x) => x.datum <= naDan).sort((a, b) => a.datum.localeCompare(b.datum)).at(-1);

function redoviNaDan(p: Podaci, naDan: string): RedNetoImovine[] {
  const r: RedNetoImovine[] = [];
  for (const x of p.racuni) {
    const s = stanjeRacuna(p.izvodi.filter((i) => i.racunId === x.id), p.stavke.filter((y) => y.racunId === x.id), naDan);
    if (s) r.push({ izvor: "izvod", id: null, vrsta: "novac", naziv: x.naziv, ...s });
  }
  const polozaji = izracunajGodinu(p.ulaganja.filter((u) => u.datum <= naDan), Number(naDan.slice(0, 4))).polozaji, poOznaci = new Map(p.upisano.flatMap((u) => (u.oznaka ? [[u.oznaka, u] as const] : [])));
  for (const x of polozaji) {
    const u = poOznaci.get(x.oznaka), v = u && zadnjaDo(u.vrijednosti, naDan), zajednicko = { id: u?.id ?? null, vrsta: x.kripto ? "kripto" as const : "ulaganje" as const, naziv: x.naziv ?? x.oznaka, oznaka: x.oznaka, komada: x.komada };
    r.push(v ? { izvor: "upisano", ...zajednicko, iznos: v === zadnjaDo(u!.vrijednosti, "9999-12-31") ? omjer(v.iznos, x.komada, u!.komada!) : v.iznos, datum: v.datum } : { izvor: "nabavna", ...zajednicko, iznos: x.nabavna, datum: naDan });
  }
  for (const u of p.upisano) {
    if (u.oznaka && p.ulaganja.some((y) => y.oznaka === u.oznaka)) continue;
    const v = zadnjaDo(u.vrijednosti, naDan), ostatak = u.kredit ? ostatakKredita(u.kredit, u.vrijednosti, naDan) : null;
    if (ostatak !== null) r.push({ izvor: "otplata", id: u.id, vrsta: u.vrsta, naziv: u.naziv, iznos: ostatak, datum: naDan });
    else if (v) r.push({ izvor: "upisano", id: u.id, vrsta: u.vrsta, naziv: u.naziv, iznos: v.iznos, datum: v.datum });
  }
  return r;
}

function zbroji(redovi: RedNetoImovine[], datum: string): StanjeNetoImovine {
  let ukupnaImovina = 0, ukupniDugovi = 0;
  for (const r of redovi) if (VRSTE_IMOVINE[r.vrsta].dug) ukupniDugovi += r.iznos; else if (r.iznos < 0) ukupniDugovi -= r.iznos; else ukupnaImovina += r.iznos;
  return { datum, ukupnaImovina, ukupniDugovi, netoImovina: ukupnaImovina - ukupniDugovi };
}

export async function pregledNetoImovine(knjige: Knjige, naDan: string, nedostupni: Modul[]): Promise<PregledNetoImovine> {
  const budzet = !nedostupni.includes("budzet"), p: Podaci = {
    racuni: budzet ? await knjige.racuniBudzeta() : [], izvodi: budzet ? await knjige.izvodiBudzeta() : [], stavke: budzet ? await knjige.stavkeBudzeta() : [],
    ulaganja: nedostupni.includes("ulaganja") ? [] : (await knjige.ulaganja()).filter((u) => u.potvrdeno), upisano: await knjige.imovinaOsobe(),
  };
  const redovi = redoviNaDan(p, naDan), [g, m] = naDan.split("-").map(Number) as [number, number];
  const dani = [...new Set([...Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(g, m - 12 + i, 0)).toISOString().slice(0, 10)), naDan])];
  return {
    ...zbroji(redovi, naDan), redovi, bezStanja: p.racuni.filter((x) => !stanjeRacuna(p.izvodi.filter((i) => i.racunId === x.id), [], naDan)).map((x) => x.naziv),
    povijest: dani.map((d) => ({ d, r: d === naDan ? redovi : redoviNaDan(p, d) })).filter((x) => x.r.length).map((x) => zbroji(x.r, x.d)),
  };
}
