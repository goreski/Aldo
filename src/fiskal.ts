import { ispisi } from "./iznos.ts";
import type { Centi, Partner } from "./knjige.ts";

export const NACINI_PLACANJA = { T: "transakcijski račun", G: "gotovina", K: "kartica", O: "ostalo" } as const;
export type NacinPlacanja = keyof typeof NACINI_PLACANJA;
export const OKOLINE = { test: "Testna okolina", produkcija: "Produkcija" } as const;
export type Okolina = keyof typeof OKOLINE;

export type Kanal = "fiskalizacija" | "eracun" | "obican" | "nepoznat";

export function kanalRacuna(p: Pick<Partner, "oib" | "drzava" | "straniPorezniBroj" | "potrosac">, nacin: NacinPlacanja = "T"): Kanal {
  if (p.potrosac || nacin === "G" || nacin === "K") return "fiskalizacija";
  if (p.drzava !== "HR" || p.straniPorezniBroj) return "obican";
  return p.oib ? "eracun" : "nepoznat";
}

export interface PodaciFiskalizacije {
  okolina: Okolina;
  vrijeme: string;
  zki: string;
  nacin: NacinPlacanja;
  operaterOib: string;
  oibPrimatelja?: string;
}
export interface FiskalniZapis extends PodaciFiskalizacije {
  jir: string | null;
  poslano: string | null;
  naknadno: boolean | null;
  pokusaja: number;
  greska: string | null;
  trajna: boolean;
}

export const STANJA_ERACUNA = { ceka: "Čeka slanje", poslan: "Poslan", preuzet: "Kupac ga je preuzeo", prihvacen: "Kupac ga je prihvatio", odbijen: "Kupac ga je odbio", neuspjelo: "Slanje nije uspjelo" } as const;
export type StanjeSlanja = keyof typeof STANJA_ERACUNA;
export interface ZapisERacuna {
  okolina: Okolina;
  operaterOib: string;
  posrednik: string | null;
  vanjskiId: string | null;
  stanje: StanjeSlanja;
  opis: string | null;
  trajna: boolean;
  pokusaja: number;
  poslano: string | null;
}
export interface NaplataERacuna {
  racunId: string;
  oznaka: string;
  partner: string;
  datum: string;
  iznos: Centi;
}
export const VRSTE_ODBIJANJA = { N: "Podaci nisu točni, ali porez je isti", U: "Podaci nisu točni i utječu na porez", O: "Drugi razlog" } as const;
export interface PrimljeniERacun {
  posrednik: string;
  okolina: Okolina;
  vanjskiId: string;
  dokumentId: string;
  dokument: string;
  kada: string;
  odbijen: string | null;
}

export const poveznicaProvjere = (f: Pick<FiskalniZapis, "jir" | "zki" | "vrijeme">, iznos: Centi) =>
  `https://porezna.gov.hr/rn?${f.jir ? `jir=${f.jir}` : `zki=${f.zki}`}&datv=${f.vrijeme.slice(0, 16).replaceAll("-", "").replace("T", "_").replace(":", "")}&izn=${iznos}`;

export const NAJVISE_GOTOVINE: Centi = 70_000;
export const prevelikaGotovina = (p: Pick<Partner, "potrosac">, nacin: NacinPlacanja, iznos: Centi) =>
  (nacin === "G" && !p.potrosac && iznos > NAJVISE_GOTOVINE ? `Tvrtke međusobno smiju platiti gotovinom najviše ${ispisi(NAJVISE_GOTOVINE)} eura po računu` : null);

export const rokNapojnice = (datum: string) => new Date(Date.parse(datum) + 2 * 86_400_000).toISOString().slice(0, 10);
