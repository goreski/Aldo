import { ispisiDatum } from "../../datum.ts";
import type { NoviPrimitak } from "../../primici.ts";
import type { NovoUlaganje } from "../../ulaganja.ts";

export interface Platforma {
  naziv: string;
  uputa: string;
  prepoznaj(stupci: string[]): boolean;
  procitaj(redci: Redak[]): Procitano;
}

export interface Redak { broj: number; uzmi(...stupci: string[]): string }

export type PosaoIzvoda = Omit<NovoUlaganje, "tecaj" | "referenca"> & { referenca: string; provjeri?: Provjeri };
export type PrimitakIzvoda = Omit<NoviPrimitak, "tecaj" | "referenca"> & { referenca: string };

export interface Procitano {
  poslovi: PosaoIzvoda[];
  primici: PrimitakIzvoda[];
  rucno: { redak: number; opis: string; razlog: Razlog }[];
  bezUcinka: number;
}

export const RAZLOZI = {
  nepoznato: "Aldo ne zna što ovaj redak znači",
  nepotpuno: "U retku nedostaje datum, količina ili iznos",
  poluga: "Trgovanje s polugom i izvedenice Aldo ne računa",
  prijenos: "Imovina je stigla s drugog mjesta. Upišite kad je i za koliko kupljena, ako je već nema u popisu",
  dogadaj: "Događaj kod izdavatelja, na primjer izdvajanje ili spajanje. Upišite ga prema obavijesti platforme",
  ispravak: "Ispravak ranijeg primitka. Ispravite taj primitak u popisu",
} as const;
export type Razlog = keyof typeof RAZLOZI;

export const PROVJERITE = {
  podjela: "Provjerite broj dodatnih dionica",
  dobiveno: "Dobiveno bez plaćanja, pa je nabavna cijena nula. Oporezuje li se i sam primitak, provjerite s Poreznom upravom",
} as const;
export type Provjeri = keyof typeof PROVJERITE;

export function broj(t: string, decimala: number): number | null {
  const m = /^([-+−]?)(\d*)(?:\.(\d*))?(?:e([-+]?\d{1,2}))?$/i.exec(t.replace(/[,\s]/g, ""));
  if (!m || !(m[2] || m[3])) return null;
  const c = m[2]! + (m[3] ?? ""), pomak = decimala - (m[3] ?? "").length + Number(m[4] ?? 0);
  const n = pomak >= 0 ? BigInt(c) * 10n ** BigInt(pomak) : (2n * BigInt(c) + 10n ** BigInt(-pomak)) / (2n * 10n ** BigInt(-pomak));
  const x = Number(n);
  return Number.isSafeInteger(x) ? (m[1] && m[1] !== "+" && x ? -x : x) : null;
}
export const komada = (t: string) => broj(t, 8);
export const novac = (t: string) => broj(t, 2);

export function trenutak(t: string): { datum: string; vrijeme?: string } | null {
  const m = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}(?::\d{2})?)(?:\.\d+)?(Z|[-+]\d{2}:?\d{2})?)?$/.exec(t.trim());
  if (!m) return null;
  const d = new Date(m[2] ? `${m[1]}T${m[2]}${m[3] ?? "Z"}` : `${m[1]}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  if (!m[2]) return { datum: m[1]! };
  const [datum, vrijeme] = d.toLocaleString("sv-SE", { timeZone: "Europe/Zagreb" }).split(" ") as [string, string];
  return { datum, vrijeme };
}

export function reference(platforma: string): (...dijelovi: string[]) => string {
  const bilo = new Map<string, number>();
  return (...dijelovi) => {
    const r = `${platforma}:${dijelovi.join("|")}`.slice(0, 180), n = (bilo.get(r) ?? 0) + 1;
    bilo.set(r, n);
    return n > 1 ? `${r}#${n}` : r;
  };
}

const ISIN = /^[A-Z]{2}[A-Z0-9]{9}\d$/;
export const jeIsin = (t: string) => ISIN.test(t);
export const drzavaIzIsina = (isin: string) => (jeIsin(isin) && !/^(X|EU)/.test(isin) ? isin.slice(0, 2) : undefined);
export const prazno = (): Procitano => ({ poslovi: [], primici: [], rucno: [], bezUcinka: 0 });
export const uOpis = (x: string | { datum: string } | null | undefined) => (typeof x === "object" && x ? ispisiDatum(x.datum) : x);
