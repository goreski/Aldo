import { stopeOpcine, ZADNJA_GODINA } from "../../stopeDohotka.ts";
import type { IzvorAdresa, Mjesto } from "./izvor.ts";
import { rpj } from "./rpj.ts";

export const IZVORI_ADRESA: Record<string, IzvorAdresa> = { rpj };
export const ZADANI_IZVOR_ADRESA = "rpj";

export interface NadjenaAdresa extends Mjesto {
  ulica?: string;
  kucniBroj?: string;
  nazivOpcine?: string;
}

const KOLIKO = 20;
export const razdvoji = (t: string): { ulica: string; kucniBroj?: string } => { const m = /^(.*\S)\s+(\d+\s?[\p{L}]?(?:\s?[/-]\s?[\p{L}\d]+)?)$/u.exec(t.trim()); return m ? { ulica: m[1]!, kucniBroj: m[2]! } : { ulica: t.trim() }; };
const uzOpcinu = <T extends Mjesto>(m: T) => { const nazivOpcine = m.opcina && stopeOpcine(m.opcina, ZADNJA_GODINA)?.naziv; return { ...m, ...(nazivOpcine && { nazivOpcine }) }; };

export const nadjiMjesta = async (trazi: string, izvor = ZADANI_IZVOR_ADRESA): Promise<NadjenaAdresa[]> => (await IZVORI_ADRESA[izvor]!.mjesta(trazi, KOLIKO)).map(uzOpcinu);

export async function nadjiUlice(trazi: string, gdje = "", izvor = ZADANI_IZVOR_ADRESA): Promise<NadjenaAdresa[]> {
  const [adresa = "", ...ostatak] = trazi.split(","), iza = ostatak.join(" ").trim(), i = IZVORI_ADRESA[izvor]!, cijela = adresa.trim(), dio = razdvoji(cijela), mjesto = iza || gdje;
  const [poCijeloj, poDijelu] = await Promise.all([i.ulice(cijela, mjesto, KOLIKO), dio.kucniBroj ? i.ulice(dio.ulica, mjesto, KOLIKO) : []]);
  return [...poCijeloj, ...poDijelu.map((u) => ({ ...u, kucniBroj: dio.kucniBroj }))].slice(0, KOLIKO).map(uzOpcinu);
}
