import type { Plan } from "../prijenos.ts";
import { Necitljivo } from "../tablica.ts";
import { izAlda, prepoznajAldo } from "./aldo.ts";
import { iposNazivi, iposTvrtke, prepoznajIpos, procitajIpos } from "./ipos/izvor.ts";
import { pripremiUvoz } from "./ipos/uvoz.ts";
import { prepoznajTablice } from "./predlozi.ts";
import { izTablica } from "./tablice.ts";

export interface TvrtkaPrograma { oznaka: string; naziv: string; oib?: string }

export interface Prepoznato {
  datoteke: { izvor: string; cilj: string }[];
  tvrtke?: string[];
}

export interface Program {
  naziv: string;
  mapa: string;
  prepoznaj: (datoteke: string[], tvrtka?: string) => Prepoznato | null;
  tvrtke?: (mapa: string) => string[];
  nazivi?: (mapa: string, tvrtke: string[]) => TvrtkaPrograma[];
  pripremi: (mapa: string, tvrtka: string, radna: string) => Plan | Promise<Plan>;
}

export const PROGRAMI: Record<string, Program> = {
  ipos: { naziv: "iPOS", mapa: "mapa DATA", prepoznaj: prepoznajIpos, tvrtke: iposTvrtke, nazivi: iposNazivi, pripremi: (mapa, tvrtka) => pripremiUvoz(procitajIpos(mapa, tvrtka)) },
  aldo: { naziv: "Aldo", mapa: "mapa u kojoj je izvoz, kao ZIP ili raspakiran", prepoznaj: prepoznajAldo, pripremi: (mapa, _, radna) => izAlda(mapa, radna) },
  tablice: { naziv: "Tablice iz bilo kojeg programa", mapa: "mapa s tablicama i datotekom uvoz.json", prepoznaj: prepoznajTablice, pripremi: (mapa) => izTablica(mapa) },
};

export function prepoznajProgram(datoteke: string[], tvrtka?: string): { program: string } & Prepoznato {
  for (const [program, p] of Object.entries(PROGRAMI)) {
    const r = p.prepoznaj(datoteke, tvrtka);
    if (r) return { program, ...r };
  }
  throw new Necitljivo("U odabranom nema podataka koje Aldo može prenijeti. Odaberite izvoz iz Alda, mapu DATA iz iPOS-a ili tablice izvezene u Excel, CSV ili DBF");
}
