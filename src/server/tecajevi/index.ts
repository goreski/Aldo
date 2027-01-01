import { hnb } from "./hnb.ts";
import type { IzvorTecaja } from "./izvor.ts";

export const IZVORI_TECAJA: Record<string, IzvorTecaja> = { hnb };
export const ZADANI_IZVOR = "hnb";

export interface Par { valuta: string; datum: string }
export const kljucPara = (p: Par) => `${p.valuta}|${p.datum}`;

const poznati = new Map<string, number>();
const ODJEDNOM = 6, NAJVISE_PADOVA = 3;

export async function tecajevi(parovi: Par[], izvor = ZADANI_IZVOR): Promise<Map<string, number>> {
  const trazi = [...new Map(parovi.filter((p) => p.valuta !== "EUR").map((p) => [kljucPara(p), p])).values()], red = trazi.filter((p) => !poznati.has(`${izvor}|${kljucPara(p)}`));
  let padova = 0;
  await Promise.all(Array.from({ length: Math.min(ODJEDNOM, red.length) }, async () => {
    for (let p = red.shift(); p && padova < NAJVISE_PADOVA; p = red.shift()) {
      try {
        const t = await IZVORI_TECAJA[izvor]!.dohvati(p.valuta, p.datum);
        if (t) poznati.set(`${izvor}|${kljucPara(p)}`, t);
      } catch { padova++; }
    }
  }));
  return new Map(trazi.flatMap((p) => { const t = poznati.get(`${izvor}|${kljucPara(p)}`); return t ? [[kljucPara(p), t] as const] : []; }));
}
