import type { Centi } from "./knjige.ts";
import { Prekrsaj } from "./knjige.ts";
import { plusDana } from "./rokovi.ts";

export const VRSTE_ARHIVA = { ugovor: "Ugovor", jamstvo: "Jamstvo", polica: "Polica osiguranja", rjesenje: "Porezno rješenje", isprava: "Osobna isprava", racun: "Račun", drugo: "Ostalo" } as const;
export type VrstaArhiva = keyof typeof VRSTE_ARHIVA;
export const PODSJETI_PRIJE = 30;

export interface NoviZapisArhiva {
  vrsta: VrstaArhiva;
  naziv: string;
  strana?: string;
  broj?: string;
  datum?: string;
  vrijediDo?: string;
  podsjetiPrije?: number;
  iznos?: Centi;
  napomena?: string;
}
export interface ZapisArhiva extends NoviZapisArhiva { id: string; spremio: string; kada: string; dokumenti: { id: string; naziv: string }[] }

export function provjeriZapisArhiva(z: NoviZapisArhiva): void {
  if (z.datum && z.vrijediDo && z.vrijediDo < z.datum) throw new Prekrsaj("KN004", "Istek ne može biti prije datuma dokumenta");
}

export interface Istek { id: string; naziv: string; datum: string }
export const kljucIsteka = (i: Pick<Istek, "id" | "datum">) => `arhiv-${i.datum.replaceAll("-", "")}:${i.id}`;
export const isteci = (sve: ZapisArhiva[], od: string, doDatuma: string): Istek[] =>
  sve.flatMap((z) => (z.vrijediDo && z.vrijediDo >= od && z.vrijediDo <= doDatuma ? [{ id: z.id, naziv: z.naziv, datum: z.vrijediDo }] : [])).sort((a, b) => a.datum.localeCompare(b.datum));

export const STANJA_ARHIVA = { "bez-roka": "Bez roka", vrijedi: "Vrijedi", uskoro: "Uskoro istječe", isteklo: "Isteklo" } as const;
export type StanjeArhiva = keyof typeof STANJA_ARHIVA;
export const stanjeArhiva = (z: NoviZapisArhiva, danas: string): StanjeArhiva =>
  !z.vrijediDo ? "bez-roka" : z.vrijediDo < danas ? "isteklo" : danas >= plusDana(z.vrijediDo, -(z.podsjetiPrije ?? PODSJETI_PRIJE)) ? "uskoro" : "vrijedi";
