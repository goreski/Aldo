import { type GodisnjiDohodak, type UnosDohotka, VRSTE_PRIMITAKA } from "../dohodak.ts";
import { DRZAVE, oznakaDrzave } from "../drzave.ts";
import type { OsobniPodaci } from "../ulaganja.ts";
import { type Celija, iznos, noviPapir, type Red } from "./papir.ts";

const SIVO = "#bfbfbf", SVIJETLO = "#d9d9d9", HRVATSKA = "99191";
const STUPCI: [string, number][] = [
  ["7. Država", 44], ["8. Oznaka države / međunarodne organizacije isplatitelja primitka", 48], ["9. Opis primitka", 62], ["10. Oznaka vrste primitka", 38], ["11. Vrsta primitka prema UIDO", 38], ["12. Vrsta primitka prema OECD", 38], ["13. Primitak", 48], ["14. Izdatak", 44], ["15. Dohodak", 48],
  ["16. Uplaćeni porez i prirez u tuzemstvu", 46], ["17. Uplaćeni porez i prirez u inozemstvu", 46], ["18.1. Porezni obveznik raspolaže s potvrdom o plaćenom porezu", 48], ["18.2. Porezni obveznik će potvrdu o plaćenom porezu dostaviti do 30.11.", 50], ["19. Metoda izbjegavanja dvostrukog oporezivanja", 50], ["20. Iznos poreza koji se može uračunati", 48], ["21. Ukupno za povrat / uplatu", 44]];

export const zaInoDoh = (u: UnosDohotka, g: GodisnjiDohodak) => u.primici.map((p, i) => ({ p, d: g.primici[i]! })).filter(({ p }) => p.ino && !(p.vrsta === "mirovina" && p.ino.metoda === "I"));

export async function obrazacInoDoh(u: UnosDohotka, g: GodisnjiDohodak, o: OsobniPodaci): Promise<Uint8Array> {
  const papir = await noviPapir({ naslov: `Obrazac INO-DOH ${g.godina}`, pismo: "Arimo", dno: 40 }), S = [22, ...STUPCI.map(([, w]) => w)], W = S.reduce((a, b) => a + b, 0), X = (841.92 - W) / 2, ime = `${o.ime} ${o.prezime}`;
  const redovi = zaInoDoh(u, g), siva = (t: string, x: Partial<Celija> = {}): Celija => ({ t: `**${t}**`, pod: SVIJETLO, por: "c", ...x }), sredina = (t: string): Celija => ({ t, por: "c" }), broj = (c: number, nula = false): Celija => ({ t: iznos(c, nula), por: "d" });
  papir.nova(841.92, 595.32).tekst("MINISTARSTVO FINANCIJA, POREZNA UPRAVA", X, 50, { vel: 7, b: true }).tekst("PODRUČNI URED ______________________", X, 63, { vel: 7, b: true }).tekst("ISPOSTAVA ___________________________", X, 76, { vel: 7, b: true })
    .tekst("Obrazac INO-DOH", X + W, 66, { vel: 11, b: true, por: "d" }).tekst("I Z V J E Š Ć E", 421, 92, { vel: 10, b: true, por: "c" }).tekst("o inozemnom dohotku rezidenata i tuzemnom neoporezivom dohotku nerezidenata, porezu na dohodak i prirezu", 421, 107, { vel: 9, b: true, por: "c" }).tekst(`za ${g.godina}. godinu`, 421, 121, { vel: 9, b: true, por: "c" });
  let y = papir.tablica({ x: X, y: 134, sirine: [W / 2, W / 2], vel: 8, okvir: 1, redovi: [{ v: 15, uz: true, c: [{ t: "**1. Podaci o isplatitelju / podnositelju primitka**", s: 2, pod: SIVO }] }, { v: 20, c: [{ t: `1. Naziv/Ime i prezime:  ${ime}` }, { t: `2. OIB:  ${o.oib}` }] }] });
  y = papir.tablica({ x: X, y: y + 12, sirine: S, vel: 5.8, rub: 2, okvir: 1,
    zaglavlje: [
      { v: 14, uz: true, c: [{ t: "**2. Podaci o primitku iz inozemstva rezidenata i tuzemnom neoporezivom primitku nerezidenata, porezu na dohodak i prirezu (iznosi u eurima i centima)**", s: 17, pod: SIVO, vel: 7.5 }] },
      { v: 26, c: [siva("1. R.B.", { r: 2 }), siva("2. Ime i prezime", { s: 5 }), siva("3. OIB primatelja primitka", { s: 2 }), siva("4. Oznaka države rezidentnosti", { s: 2 }), siva("5. Porezni broj u državi rezidentnosti", { s: 3 }), siva("6. IBAN računa u banci (ako primatelj primitka ima otvoren bankovni račun u inozemstvu)", { s: 4 })] },
      { v: 40, c: STUPCI.map(([t]) => siva(t)) },
    ],
    redovi: redovi.flatMap(({ p, d }, i): Red[] => { const { ino, vrsta } = p, v = VRSTE_PRIMITAKA[vrsta], ima = ino!.metoda === "U" && ino!.porezVani > 0; return [
      { v: 14, uz: true, c: [{ t: String(i + 1), r: 2, por: "c" }, { t: ime, s: 5, vel: 7 }, { t: o.oib, s: 2, por: "c", vel: 7 }, { t: HRVATSKA, s: 2, por: "c", vel: 7 }, { s: 3 }, { s: 4 }] },
      { v: 18, c: [sredina(DRZAVE[ino!.drzava]!.naziv), sredina(oznakaDrzave(ino!.drzava)), sredina(v.naziv), sredina(v.oznaka), {}, sredina(v.clanak), broj(d.primitak, true), broj(d.izdatak + d.doprinosi, true), broj(d.dohodak, true), broj(d.porez, true), broj(d.porezVani, true),
        sredina(ima ? (ino!.potvrda === "ima" ? "DA" : "NE") : ""), sredina(ima && ino!.potvrda !== "ima" ? (ino!.potvrda === "slijedi" ? "DA" : "NE") : ""), sredina(ino!.metoda), broj(ino!.metoda === "U" ? d.uracunato : 0, ino!.metoda === "U"), {}] }]; }) });
  if (y > papir.visina - 235) { papir.nova(841.92, 595.32); y = 36; }
  const isprave = [redovi.some(({ p }) => p.ino!.potvrda === "ima" && p.ino!.porezVani) ? "Potvrda inozemnog poreznog tijela o uplaćenom porezu" : "", ...["", "", ""]];
  y = papir.tablica({ x: X, y: y + 12, sirine: [W], vel: 8, okvir: 1, redovi: [{ v: 14, uz: true, c: [{ t: "**3. Popis priloženih isprava**", pod: SIVO }] }, ...isprave.map((t, i): Red => ({ v: 13, c: [{ t: `${i + 1}. ${t}` }] }))] });
  y = papir.tablica({ x: X, y: y + 8, sirine: [W], vel: 8, okvir: 1, redovi: [{ v: 14, uz: true, c: [{ t: "**4. Napomene poreznog obveznika/opunomoćenika/poreznog savjetnika**", pod: SIVO }] }, { v: 13, c: [{ t: u.napomena ?? "" }] }, { v: 13, c: [{}] }] });
  papir.tekst("U ______________________  dana ______________", X + 150, y + 26, { vel: 8 }).tekst("Za istinitost i vjerodostojnost podataka jamčim vlastitim potpisom ______________________________", X + W, y + 44, { vel: 8, b: true, por: "d" })
    .tekst("Popunio Aldo za prijepis u ePoreznu. Stupac 14 sadrži i doprinose iz primitka. Stupac 11 i prazan stupac 12 popunite prema ugovoru o izbjegavanju dvostrukog oporezivanja, a stupac 21 utvrđuje Porezna uprava.", X, y + 64, { vel: 6.5 });
  return papir.pdf();
}
