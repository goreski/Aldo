import { randomInt, timingSafeEqual } from "node:crypto";
import { Prekrsaj } from "../knjige.ts";
import { type Korisnik, Odbijeno, type OdabranaPosta, type Ured } from "../ured.ts";
import { POSTE } from "./posta/index.ts";
import type { Poruka } from "./posta/posta.ts";
import { otisak, PrevisePokusaja } from "./prijava.ts";

const SAT = 3_600_000;
export const KOD_MINUTA = 10;
const POKUSAJA = 5;
const SLANJA_NA_SAT = 5;
const ODGODA = 24 * SAT;

const kodovi = new Map<string, { svrha: string; otisak: string; do: number; pokusaja: number }>();
const slanja = new Map<string, number[]>();

export async function posaljiPostu(p: OdabranaPosta | null, poruka: Poruka): Promise<void> {
  const vrsta = p && POSTE[p.vrsta];
  if (!vrsta) throw new Prekrsaj("KN004", "Slanje e-pošte nije postavljeno");
  await uzPostu(() => vrsta.posalji(p.pristup, poruka));
}
export async function uzPostu<T>(posao: () => Promise<T>): Promise<T> {
  try { return await posao(); } catch (e) {
    if (e instanceof Prekrsaj) throw e;
    throw new Prekrsaj("KN004", `Poslužitelj za poštu nije prihvatio zahtjev: ${(e as Error).message.slice(0, 500)}`, { cause: e });
  }
}

export async function posaljiKod(ured: Ured, korisnikId: string, svrha: string, prima: string, sastavi: (kod: string) => Omit<Poruka, "prima">): Promise<void> {
  const sada = Date.now(), nedavna = (slanja.get(korisnikId) ?? []).filter((t) => t > sada - SAT);
  if (nedavna.length >= SLANJA_NA_SAT) throw new PrevisePokusaja("Poslano je previše kodova. Pokušajte ponovno za sat vremena.");
  slanja.set(korisnikId, [...nedavna, sada]);
  kodovi.delete(korisnikId);
  const kod = String(randomInt(1e8)).padStart(8, "0");
  await posaljiPostu((await ured.posta()).postavke, { prima, ...sastavi(`${kod.slice(0, 4)} ${kod.slice(4)}`) });
  kodovi.set(korisnikId, { svrha, otisak: otisak(kod), do: Date.now() + KOD_MINUTA * 60_000, pokusaja: 0 });
}

export function potvrdiKod(korisnikId: string, svrha: string, upisan: string): void {
  const k = kodovi.get(korisnikId);
  if (!k || k.svrha !== svrha || k.do < Date.now()) throw new Odbijeno("Kod više ne vrijedi. Zatražite novi.");
  if (++k.pokusaja > POKUSAJA) { kodovi.delete(korisnikId); throw new Odbijeno("Kod više ne vrijedi. Zatražite novi."); }
  if (!timingSafeEqual(Buffer.from(otisak(upisan.replace(/\s/g, ""))), Buffer.from(k.otisak))) throw new Odbijeno("Kod nije ispravan");
  kodovi.delete(korisnikId);
}

export async function zapreka(ured: Ured, osoba: Korisnik): Promise<{ razlog: "posta" | "adresa" | "odgoda"; od?: string } | null> {
  const { postavke, promijenjena } = await ured.posta();
  if (!postavke) return { razlog: "posta" };
  if (!osoba.eposta) return { razlog: "adresa" };
  const od = Math.max(...[promijenjena, osoba.epostaPromijenjena].map((t) => (t ? Date.parse(t) + ODGODA : 0)));
  return od > Date.now() ? { razlog: "odgoda", od: new Date(od).toISOString() } : null;
}

export async function obavijesti(ured: Ured, predmet: string, tekst: string, uz: { posta?: OdabranaPosta | null; dodatno?: string } = {}): Promise<void> {
  const p = uz.posta ?? (await ured.posta()).postavke;
  if (!p) return;
  const adrese = new Set((await ured.korisnici()).flatMap((k) => (k.administrator && k.eposta ? [k.eposta] : [])));
  if (uz.dodatno) adrese.add(uz.dodatno);
  await Promise.all([...adrese].map((prima) => posaljiPostu(p, { prima, predmet, tekst }).catch((e) => console.error("Obavijest e-poštom nije poslana:", (e as Error).message))));
}
