import { type GodisnjiIzvjestaji, type Pozicija, POZICIJE } from "../izvjestaji.ts";
import type { Postavke } from "../racuni.ts";
import { type Celija, dan, iznos, noviPapir, type Red } from "./papir.ts";

const SIVO = "#d9d9d9", SVIJETLO = "#f0f0f0";

export async function obrazacGfi(vrsta: "bilanca" | "rdg", g: GodisnjiIzvjestaji, p: Postavke, sastavio: string): Promise<Uint8Array> {
  const bilanca = vrsta === "bilanca", naziv = bilanca ? "BILANCA" : "RAČUN DOBITI I GUBITKA", papir = await noviPapir({ naslov: `${bilanca ? "Bilanca" : "Račun dobiti i gubitka"} ${g.godina}`, pismo: "Tinos", dno: 52 });
  const X = 40, SIRINE = [48, 297, 85, 85], naslov = (t: string): Red => ({ v: 16, uz: true, c: [{ t: `**${t}**`, s: 4, pod: SIVO, por: "c" }] });
  const red = (x: Pozicija): Red => {
    if (!x.oznaka) return { v: 24, uz: true, c: [{ t: `**${x.naziv}**`, s: 4, pod: SIVO }] };
    const b = x.razina < 2 ? "**" : "", pod = x.razina === 0 || (x.dio === "rdg" && x.razina === 1) ? SVIJETLO : undefined, broj = (c?: number): Celija => ({ t: c ? `${b}${iznos(c)}${b}` : x.razina < 2 ? `${b}0,00${b}` : "", por: "d", pod });
    return { v: 14.5, uz: x.razina === 1 && x.zbroj, c: [{ t: `${b}${x.oznaka}${b}`, por: "c", pod }, { t: `${b}${x.naziv}${b}`, pod, uvlaka: Math.max(x.razina - 1, 0) * 9 }, broj(g.prethodna[x.id]), broj(g.tekuca[x.id])] };
  };
  const dio = (d: Pozicija["dio"]) => POZICIJE.filter((x) => x.dio === d).map(red), listovi = (c: string) => papir.tekst(c, X, 40, { vel: 8 });

  papir.nova().tekst(p.naziv, X, 58, { vel: 11, b: true }).tekst(`${p.adresa}, ${p.postanskiBroj} ${p.mjesto}`, X, 71, { vel: 9.5 }).tekst(`OIB: ${p.oib}`, X, 83, { vel: 9.5 });
  if (g.upozorenja.length) listovi(g.naDan < `${g.godina}-12-31` ? "Privremeni izvještaj, godina još traje." : "Izvještaj nije potpun.");
  papir.tekst(naziv, 298, 112, { vel: 14, b: true, por: "c" }).tekst(bilanca ? `stanje na dan ${dan(g.naDan)}.` : `u razdoblju od 01.01.${g.godina}. do ${dan(g.naDan)}.`, 298, 127, { vel: 10.5, por: "c" }).tekst("u eurima i centima", X + 515, 141, { vel: 8.5, por: "d" });
  const zaglavlje: Red[] = [{ v: 28, c: ["Oznaka pozicije", "Naziv pozicije", "Prethodna godina", "Tekuća godina"].map((t) => ({ t: `**${t}**`, por: "c", pod: SIVO })) }];
  let y = papir.tablica({ x: X, y: 146, sirine: SIRINE, vel: 9.2, rub: 3.5, okvir: 1.2, zaglavlje, redovi: bilanca ? [naslov("AKTIVA"), ...dio("aktiva"), naslov("PASIVA"), ...dio("pasiva")] : dio("rdg") });
  if (y > papir.visina - 100) { papir.nova(); y = 50; }
  papir.tekst("Sastavio:", X, y + 34, { vel: 9.5 }).tekst(sastavio, X + 42, y + 34, { vel: 9.5 }).crta(X + 40, y + 37, X + 200, y + 37).tekst("Osoba ovlaštena za zastupanje:", X + 235, y + 34, { vel: 9.5 }).crta(X + 368, y + 37, X + 515, y + 37);
  return papir.stranice(`${naziv}, ${p.naziv}`).pdf();
}
