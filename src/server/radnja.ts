import { z } from "zod";
import { type Knjige, Prekrsaj } from "../knjige.ts";
import { ispravanOib } from "../provjere.ts";
import type { Modul } from "../moduli.ts";
import type { Korisnik, Razina, Ured } from "../ured.ts";

export interface Okolnosti { ured: Ured; korisnik: Korisnik; knjige: Knjige; nedostupni: Modul[] }

export interface Radnja {
  ime: string;
  opis: string;
  metoda: "GET" | "POST";
  put: string;
  pravo: "prijavljen" | "administrator" | Razina;
  alat: boolean;
  ulaz: z.ZodObject;
  izvedi(k: Okolnosti, ulaz: any): Promise<unknown>;
}

export const radnja = <U extends z.ZodObject>(
  ime: string, opis: string, metoda: "GET" | "POST", put: string, pravo: Radnja["pravo"], ulaz: U,
  izvedi: (k: Okolnosti, ulaz: z.infer<U>) => Promise<unknown>,
): Radnja => ({ ime, opis, metoda, put, pravo, alat: false, ulaz, izvedi });
export const alat: typeof radnja = (...x) => ({ ...radnja(...x), alat: true });

export const danas = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Zagreb" });
export const sada = () => new Date().toLocaleString("sv-SE", { timeZone: "Europe/Zagreb" }).replace(" ", "T");
export const pdf = (naziv: string, sadrzaj: Uint8Array) => ({ naziv: `${naziv.replace(/[^\p{L}\p{N} ._-]+/gu, " ").trim()}.pdf`, sadrzaj: Buffer.from(sadrzaj).toString("base64") });
export const datum = z.iso.date("Datum mora biti u obliku GGGG-MM-DD");
export const tekst = (n: number) => z.string().trim().min(1, "Obavezno polje").max(n);
export const oib = z.string().trim().regex(/^\d{11}$/, "OIB ima 11 znamenki").refine(ispravanOib, "OIB nije ispravan");
export const eposta = z.string().trim().check(z.email("E-adresa nije ispravna"));
export const eura = z.number().min(-1e10).max(1e10).refine((x) => Math.abs(x * 100 - Math.round(x * 100)) < 1e-4, "Iznos smije imati najviše dvije decimale").transform((x) => Math.round(x * 100));
export const neobvezno = (n: number) => z.string().trim().max(n).transform((t) => t || undefined).optional();
export const centi = z.int().min(-99_999_999_999_999).max(99_999_999_999_999);
export const konto = z.object({ broj: z.string().trim().regex(/^\d{3,8}$/, "Broj konta ima od 3 do 8 znamenki"), naziv: tekst(200) });
export const tvrtkaId = z.uuid();
export const razdoblje = { tvrtkaId, od: datum, do: datum };
const LAKE_RIJECI = new Set(["", "lozinka", "mojalozinka", "zaporka", "sifra", "password", "passw", "pass", "aldo", "admin", "administrator", "korisnik", "knjigovodstvo", "racunovodstvo", "dobrodosli", "welcome", "hrvatska", "zagreb", "qwerty", "qwertz", "qwertyuiop", "qwertzuiop", "asdfghjkl", "abcdefghij", "iloveyou", "volimte", "letmein", "dinamo", "hajduk"]);
export function lakoSePogadja(l: string, korisnicko = ""): boolean {
  const mala = l.normalize("NFKC").toLowerCase(), slova = mala.normalize("NFD").replace(/[^a-z]/g, ""), ime = korisnicko.replace(/[^a-z]/g, "");
  return new Set(mala).size < 5 || LAKE_RIJECI.has(slova) || (ime.length > 0 && slova === ime);
}
export function provjeriNovu(l: string, korisnicko: string): void {
  if (lakoSePogadja(l, korisnicko)) throw new Prekrsaj("KN004", "Ova se lozinka lako pogađa. Upišite nekoliko nepovezanih riječi");
}
export const lozinka = z.string().min(10, "Lozinka mora imati barem 10 znakova").max(200).refine((l) => !lakoSePogadja(l), "Ova se lozinka lako pogađa. Upišite nekoliko nepovezanih riječi");
export const mojaLozinka = z.string().min(1, "Upišite svoju lozinku").max(200);
export const korisnickoIme = z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{2,40}$/, "Korisničko ime smije imati slova bez kvačica, brojke, točku i crticu");

export const T = "/tvrtke/:tvrtkaId";
