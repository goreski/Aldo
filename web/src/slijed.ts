import type { NaProvjeri } from "../../src/dopune.ts";
import { dohvati } from "./api.ts";
import { vratiSeNa, zamijeni } from "./povratak.ts";

export interface UPopisu { kljuc: string; put: string; skupina: string; kada: string | null; rok: string | null }

export const poredaj = <T extends Pick<UPopisu, "kada" | "rok">>(r: T[]): T[] =>
  [...r].sort((a, b) => (a.rok ?? "9").localeCompare(b.rok ?? "9") || (a.kada ?? "9").localeCompare(b.kada ?? "9"));

export function sljedeci(prije: string[], ovaj: string, sada: string[]): string | null {
  const ceka = new Set(sada.filter((k) => k !== ovaj)), n = prije.indexOf(ovaj);
  return [...prije.slice(n + 1), ...prije.slice(0, Math.max(n, 0))].find((k) => ceka.has(k)) ?? sada.find((k) => k !== ovaj) ?? null;
}

interface Slijed { kljuc: string; put: string; skupina: string; prije: string[]; poruka?: string }
let slijed: Slijed | null = null, zavrsna: string | null = null;

export const uSlijedu = (): Slijed | null => (slijed && slijed.put === location.hash ? slijed : null);
export function otvoriRedom(r: UPopisu, svi: UPopisu[], skupina: string, poruka?: string): void {
  slijed = { kljuc: r.kljuc, put: r.put, skupina, prije: svi.map((x) => x.kljuc), poruka };
}
export function uzmiPoruku(): string | null { const p = zavrsna; zavrsna = null; return p; }

function smiriKlik(): void {
  const stani = (e: Event) => { e.preventDefault(); e.stopPropagation(); };
  addEventListener("click", stani, true);
  setTimeout(() => removeEventListener("click", stani, true), 700);
}

export async function dalje(api: string, popis: string, redovi: (n: NaProvjeri) => UPopisu[], poruka: string, inace: () => void): Promise<void> {
  const s = uSlijedu();
  if (!s) return inace();
  const svi = await dohvati<NaProvjeri>(`${api}/na-provjeri`).then(redovi, () => null);
  if (uSlijedu() !== s) return;
  if (!svi) return inace();
  const ovi = svi.filter((r) => !s.skupina || r.skupina === s.skupina), n = sljedeci(s.prije, s.kljuc, ovi.map((r) => r.kljuc)), r = ovi.find((x) => x.kljuc === n);
  smiriKlik();
  if (r) { otvoriRedom(r, ovi, s.skupina, poruka); zamijeni(r.put); } else { zavrsna = poruka; vratiSeNa(popis); }
}
