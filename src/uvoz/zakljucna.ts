import type { Stavka } from "../knjige.ts";
import { ISPRAVA_ZAKLJUCKA } from "../zakljucak.ts";

const PRIJENOSNA = /^(49|79|8)/, REZULTAT = /^9[45]/;
const saldo = (s: Stavka) => (s.duguje ?? 0) - (s.potrazuje ?? 0);
const zakljucna = (s: Stavka) => PRIJENOSNA.test(s.konto) || REZULTAT.test(s.konto) || s.konto.startsWith("7") || (s.konto.startsWith("4") && saldo(s) < 0);

export function odvojiZakljucna<T extends { datum: string; opis: string; isprava: string; vrstaIsprave?: string; stavke: Stavka[] }>(temeljnice: T[]): T[] {
  return temeljnice.flatMap((t) => {
    if (!t.datum.endsWith("-12-31")) return [t];
    const dio = t.stavke.filter(zakljucna), ostalo = t.stavke.filter((s) => !zakljucna(s)), uspjeh = dio.some((s) => /^[47]/.test(s.konto)), prijenosna = dio.some((s) => PRIJENOSNA.test(s.konto)), rezultat = dio.some((s) => REZULTAT.test(s.konto));
    if (!(prijenosna || (uspjeh && rezultat)) || dio.reduce((a, x) => a + saldo(x), 0)) return [t];
    const nova = { ...t, isprava: ISPRAVA_ZAKLJUCKA, vrstaIsprave: undefined, opis: t.opis === t.isprava ? t.opis : `${t.opis}, ${t.isprava}`, stavke: dio };
    return ostalo.length ? [{ ...t, stavke: ostalo }, nova] : [nova];
  });
}
