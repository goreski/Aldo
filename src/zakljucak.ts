import type { Centi, Knjige, Prijedlog, Stavka } from "./knjige.ts";

export const ISPRAVA_ZAKLJUCKA = "Zaključak";

export interface PravilaZakljucka {
  naDan: string;
  konta: string[];
  dobit: string;
  gubitak: string;
}

export async function pripremiZakljucna(knjige: Knjige, p: PravilaZakljucka): Promise<Prijedlog | null> {
  const salda = await knjige.brutoBilanca({ od: p.naDan, do: p.naDan });
  const redovi = salda.filter((r) => r.saldo !== 0 && p.konta.some((k) => r.konto.startsWith(k)));
  if (!redovi.length) return null;
  const strana = (konto: string, saldo: Centi, razlog: string): Stavka =>
    saldo > 0 ? { konto, duguje: saldo, razlog } : { konto, potrazuje: -saldo, razlog };
  const rezultat = redovi.reduce((a, r) => a + r.saldo, 0);
  const stavke = redovi.map((r) => strana(r.konto, -r.saldo, "Zaključak konta na kraju poslovne godine"));
  if (rezultat) stavke.push(strana(rezultat < 0 ? p.dobit : p.gubitak, rezultat, rezultat < 0 ? "Dobit godine" : "Gubitak godine"));
  return { datum: p.naDan, opis: `Zaključna knjiženja na dan ${p.naDan}`, isprava: ISPRAVA_ZAKLJUCKA, stavke };
}
