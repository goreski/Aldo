import type { RazdobljePdv, RedZbirne } from "../pdv.ts";
import { zbirniRedovi } from "../pdvXml.ts";
import type { Postavke } from "../racuni.ts";
import { type Celija, iznos, noviPapir, type Papir, type Red } from "./papir.ts";

const MJESECI = ["siječanj", "veljača", "ožujak", "travanj", "svibanj", "lipanj", "srpanj", "kolovoz", "rujan", "listopad", "studeni", "prosinac"];
const u = (t: string, vel = 8.8): Celija => ({ t, por: "c", vel }), broj = (c?: number): Celija => ({ t: iznos(c, true), por: "d" }), IZNOS = "(u eurima i centima)";
const X = 40, W = 515;

function zaglavlje(papir: Papir, naziv: string, p: Postavke): void {
  papir.nova().tekst(`OBRAZAC ${naziv}`, X + W, 40, { vel: 10.5, por: "d" });
  papir.tablica({ x: X, y: 52, sirine: [102, 88], vel: 8.8, redovi: [{ v: 28, c: [{ t: "POREZNA UPRAVA\nPODRUČNI URED (1)" }, {}] }, { v: 22, c: [{ t: "ISPOSTAVA (2)" }, { t: p.ispostava, por: "c", vel: 10 }] }] });
  papir.tablica({ x: X + 262, y: 52, sirine: [112, 26, 115], vel: 8.8, redovi: [
    { v: 28, c: [{ t: "PDV identifikacijski broj\n(3)" }, { t: "HR", vel: 10 }, { t: p.oib, vel: 10 }] }, { v: 32, c: [{ t: "Porezni obveznik\n(naziv/ime i prezime) (4)" }, { t: p.naziv, s: 2, vel: 10 }] },
    { v: 32, c: [{ t: "Adresa\n(mjesto, ulica i broj) (5)" }, { t: `${p.postanskiBroj} ${p.mjesto}, ${p.adresa}`, s: 2, vel: 9.5 }] }, { v: 30, c: [{ t: "PDV identifikacijski broj poreznog zastupnika (6)" }, { t: "HR", vel: 10 }, {}] },
  ] });
}
function dno(papir: Papir, y: number, sastavio: string, [a, b, c]: [number, number, number]): Uint8Array {
  if (y > papir.visina - 110) { papir.nova(); y = 40; }
  papir.tablica({ x: X, y: y + 30, sirine: [118, 134], vel: 8.8, redovi: [{ v: 19, c: [{ t: "Potvrđujem istinitost navedenih podataka.", s: 2, vel: 9.5 }] }, { v: 30, c: [u(`Obračun sastavio\n(ime i prezime) (${a})`), { t: sastavio, vel: 10 }] }] });
  papir.tablica({ x: X + 290, y: y + 30, sirine: [102, 123], vel: 8.8, redovi: [{ v: 19, c: [u(`Potpis (${b})`), {}] }, { v: 30, c: [u(`Broj telefona/fax/e-mail\n(${c})`), {}] }] });
  return papir.pdf();
}

export async function obrazacZbirna(vrsta: "zp" | "pdv-s", r: RazdobljePdv, zapisi: RedZbirne[], p: Postavke, sastavio: string): Promise<Uint8Array> {
  const zp = vrsta === "zp", redovi = zbirniRedovi(r, zapisi), naziv = zp ? "ZP" : "PDV-S", papir = await noviPapir({ naslov: `Obrazac ${naziv} ${r.oznaka}`, pismo: "Arimo" });
  const [g, m] = r.oznaka.split("-") as [string, string], mjesec = `Za mjesec ${MJESECI[Number(m) - 1]} godina ${g}.`, dobra = redovi.reduce((a, x) => a + x.dobra, 0), usluge = redovi.reduce((a, x) => a + x.usluge, 0);
  const prazni = (n: number, stupaca: number): Red[] => Array.from({ length: Math.max(0, n - redovi.length) }, () => ({ v: 15, c: Array.from({ length: stupaca }, () => ({})) }));
  zaglavlje(papir, naziv, p);
  if (zp) {
    papir.tekst("ZBIRNA PRIJAVA", X + W / 2, 210, { vel: 12, b: true, por: "c" }).tekst("Zbirna prijava za isporuke dobara i usluga u druge države članice Europske unije", X + W / 2, 235, { vel: 10, b: true, por: "c" }).tekst(mjesec, X + W / 2, 248, { vel: 10, b: true, por: "c" }).tekst("(7)", X + W / 2, 262, { vel: 8, por: "c" });
    const sirine = [32, 41, 76, 82, 88, 94, 102];
    let y = papir.tablica({ x: X, y: 272, sirine, vel: 9.5, zaglavlje: [{ v: 78, c: [u("Red. br.\n\n(8)"), u("Kôd države\n\n(9)"), u("PDV identifikacijski broj primatelja (bez kôda države)\n(10)"), u(`Vrijednost isporuke dobara\n${IZNOS}\n(11)`), u(`Vrijednost isporuke dobara u postupcima 42 i 63\n${IZNOS}\n(12)`), u(`Vrijednost isporuke dobara u okviru trostranog posla\n${IZNOS}\n(13)`), u(`Vrijednost obavljenih usluga\n${IZNOS}\n(14)`)] }],
      redovi: [...redovi.map((x, i): Red => ({ v: 15, c: [u(`${i + 1}.`, 9.5), u(x.drzava, 9.5), { t: x.broj }, broj(x.dobra), broj(0), broj(0), broj(x.usluge)] })), ...prazni(6, 7), { v: 24, c: [{ t: "Ukupna vrijednost", s: 3, por: "c" }, broj(dobra), broj(0), broj(0), broj(usluge)] }] });
    if (y > papir.visina - 220) { papir.nova(); y = 40; }
    y = papir.tablica({ x: X, y, sirine: sirine.slice(0, 5), vel: 9.5, redovi: [{ v: 20, c: [{ t: "Aranžman za premještanje dobara", s: 5, por: "c" }] }, { v: 52, c: [u("Red. br.\n(19)", 8), u("Kôd države primatelja\n(20)", 8), u("PDV identifikacijski broj potencijalnog primatelja (21)", 8), u("PDV identifikacijski broj potencijalnog primatelja koji je zamijenjen (22)", 8), u("Povrat dobara\n(23)", 8)] }, ...Array.from({ length: 3 }, (): Red => ({ v: 15, c: [{}, {}, {}, {}, {}] }))] });
    return dno(papir, y, sastavio, [24, 25, 26]);
  }
  papir.tekst("Prijava za stjecanje dobara i primljene usluge iz drugih država članica Europske unije", X + W / 2, 214, { vel: 10, b: true, por: "c" }).tekst(mjesec, X + W / 2, 227, { vel: 10, b: true, por: "c" }).tekst("(7)", X + W / 2, 241, { vel: 8, por: "c" });
  const y = papir.tablica({ x: X, y: 262, sirine: [35, 64, 97, 144, 175], vel: 9.5, zaglavlje: [{ v: 62, c: [u("Red. br.\n\n(8)"), u("Kôd države isporučitelja\n(9)"), u("PDV identifikacijski broj isporučitelja (bez kôda države)\n(10)"), u(`Vrijednost stečenih dobara\n${IZNOS}\n(11)`), u(`Vrijednost primljenih usluga\n${IZNOS}\n(12)`)] }],
    redovi: [...redovi.map((x, i): Red => ({ v: 15, c: [u(`${i + 1}.`, 9.5), u(x.drzava, 9.5), { t: x.broj }, broj(x.dobra), broj(x.usluge)] })), ...prazni(14, 5), { v: 30, c: [{ t: "Ukupna vrijednost", s: 3, por: "c" }, broj(dobra), broj(usluge)] }] });
  return dno(papir, y, sastavio, [15, 16, 17]);
}
