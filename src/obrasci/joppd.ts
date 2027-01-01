import type { Joppd, Podnositelj, RedJoppd } from "../joppd.ts";
import { polje12, polje17, zbrojevi } from "../joppd.ts";
import { type Celija, dan, iznos, noviPapir, type Red } from "./papir.ts";

const LILA = "#e5dfec", MO1 = "doprinosa za mirovinsko osiguranje na temelju generacijske solidarnosti", MO2 = "doprinosa za mirovinsko osiguranje na temelju individualne kapitalizirane štednje";
const PREDUJAM = "Ukupan iznos predujma poreza na dohodak i prireza porezu na dohodak po osnovi", SAMI = "po osnovi obavljanja samostalne djelatnosti za osobe koje su same za sebe obvezne obračunati doprinose", POSEBNI = "za osiguranike za koje se doprinos uplaćuje prema posebnim propisima";
const V = [["1.", `${PREDUJAM} nesamostalnog rada (1.1.+1.2.)`], ["1.1.", "Ukupan zbroj stupaca 14.1. i 14.2. sa stranice B pod oznakom stjecatelja primitka/osiguranika (plaća)"], ["1.2.", "Ukupan zbroj stupaca 14.1. i 14.2. sa stranice B pod oznakom stjecatelja primitka/osiguranika (mirovina)"],
  ["2.", `${PREDUJAM} dohotka od kapitala`], ["3.", `${PREDUJAM} dohotka od imovinskih prava i posebnih vrsti imovine`], ["4.", `${PREDUJAM} dohotka od osiguranja`], ["5.", `${PREDUJAM} primitka od kojeg se utvrđuje drugi dohodak`], ["6.", `${PREDUJAM} dohotka od kamata`]] as const;
const VI1 = [`${MO1} po osnovi radnog odnosa`, `${MO1} po osnovi drugog dohotka`, `${MO1} po osnovi poduzetničke plaće`, `${MO1} ${POSEBNI}`, `posebnog ${MO1} za osobe osigurane u određenim okolnostima`, `dodatnog ${MO1} za staž osiguranja koji se računa s povećanim trajanjem`, `${MO1} ${SAMI}`];
const VI2 = [`${MO2} po osnovi radnog odnosa`, `${MO2} po osnovi drugog dohotka`, `${MO2} po osnovi poduzetničke plaće`, `${MO2} ${POSEBNI}`, `dodatnog ${MO2} za staž osiguranja koji se računa s povećanim trajanjem`, `${MO2} ${SAMI}`];
const ZO = "doprinosa za zdravstveno osiguranje", ZR = "doprinosa za zaštitu zdravlja na radu";
const VI3 = [`${ZO} po osnovi radnog odnosa`, `${ZR} po osnovi radnog odnosa`, `${ZO} po osnovi poduzetničke plaće`, `${ZR} po osnovi poduzetničke plaće`, `${ZO} po osnovi drugog dohotka`, "posebnog doprinosa za korištenje zdravstvene zaštite u inozemstvu", `dodatnog ${ZO} – za obveznike po osnovi korisnika mirovina`,
  `${ZO} - ${POSEBNI}`, `${ZR} - ${POSEBNI}`, `posebnog ${ZR} - za osobe osigurane u određenim okolnostima`, `${ZO} ${SAMI}`, `${ZR} ${SAMI}`];
const VI4 = ["doprinosa za zapošljavanje", "posebnog doprinosa za zapošljavanje osoba s invaliditetom", "doprinosa za zapošljavanje po osnovi poduzetničke plaće", `doprinosa za zapošljavanje ${SAMI}`];

export function stranicaA(j: Joppd): { oznaka: string; naziv: string; iznos: number }[] {
  const u = zbrojevi(j), skupina = (o: string, nazivi: string[], iznosi: number[]) => nazivi.map((n, i) => ({ oznaka: `${o}${i + 1}.`, naziv: `Ukupan iznos ${n}`, iznos: iznosi[i]! }));
  return [
    ...V.map(([o, naziv], i) => ({ oznaka: `V.${o}`, naziv: naziv!, iznos: u.predujam[i]! })), ...skupina("VI.1.", VI1, u.mio1), ...skupina("VI.2.", VI2, u.mio2), ...skupina("VI.3.", VI3, u.zdravstveno),
    { oznaka: "VII.", naziv: "Isplaćeni neoporezivi primici", iznos: u.neoporezivi },
  ].filter((x) => x.iznos !== 0);
}

type Dva = [string, string, number, (r: RedJoppd) => string | undefined, (r: RedJoppd) => string | undefined];
const c = (n: number) => iznos(n, true), ne = () => c(0);
const B: Dva[] = [
  ["2. Šifra općine/grada prebivališta /boravišta", "3. Šifra općine/grada rada", 32, (r) => r.opcina, (r) => r.opcinaRada],
  ["4. OIB stjecatelja/osiguranika", "5. Ime i prezime stjecatelja/osiguranika", 58, (r) => r.oib, (r) => r.imePrezime],
  ["6.1. Oznaka stjecatelja/ osiguranika", "6.2. Oznaka primitka/obveze doprinosa", 40, (r) => r.stjecatelj, (r) => r.primitak],
  ["7.1. Obveza dodatnog doprinosa za MO za staž s povećanim trajanjem", "7.2. Oznaka načina umanjenja mjesečne osnovice za obračun doprinosa za MO na temelju generacijske solidarnosti", 36, () => "0", (r) => String(r.nacinUmanjenja)],
  ["8. Oznaka prvog/zadnjeg mjeseca u osiguranju po istoj osnovi", "9. Oznaka punog/ nepunog radnog vremena ili rada s polovicom radnog vremena", 42, (r) => String(r.mjesecOsiguranja), (r) => String(r.radnoVrijeme)],
  ["10. Ukupni sati rada prema kojima se radi obračun", "10.1. Razdoblje obračuna\nod", 33, (r) => String(r.sati), (r) => dan(r.od)],
  ["10.0. Ukupni neodrađeni sati rada (10.-odrađeni sati rada)", "10.2. Razdoblje obračuna\ndo", 31, (r) => String(r.neodradeni), (r) => dan(r.do)],
  ["11. Iznos primitka (oporezivi)", "12. Osnovica za obračun doprinosa", 43, (r) => c(r.bruto), (r) => c(polje12(r))],
  ["12.1. Doprinos za mirovinsko osiguranje", "12.2. Doprinos za mirovinsko osiguranje - II STUP", 35, (r) => c(r.mio1), (r) => c(r.mio2)],
  ["12.3. Doprinos za zdravstveno osiguranje", "12.4. Doprinos za zaštitu zdravlja na radu", 36, (r) => c(r.zdravstveno), ne],
  ["12.5. Doprinos za zapošljavanje", "12.6. Dodatni doprinos za mirovinsko osig. za staž osiguranja koji se računa s povećanim trajanjem", 38, ne, ne],
  ["12.7. Dodatni doprinos za mirovinsko osiguranje za staž osiguranja koji se računa s povećanim trajanjem- II STUP", "12.8. Poseban doprinos za korištenje zdravstvene zaštite u inozemstvu", 47, ne, ne],
  ["12.9. Iznos umanjenja mjesečne osnovice za obračun doprinosa za MO na temelju generacijske solidarnosti", "13.1. Izdatak", 36, (r) => c(r.umanjenje), (r) => c(r.izvanPlace?.izdatak ?? 0)],
  ["13.2. Izdatak - uplaćeni doprinos za mirovinsko osiguranje", "13.3. Dohodak", 50, (r) => c(r.mio1 + r.mio2), (r) => c(r.dohodak)],
  ["13.4. Osobni odbitak", "13.5. Porezna osnovica", 43, (r) => c(r.odbitak), (r) => c(r.osnovicaPoreza)],
  ["14.1. Iznos obračunanog poreza na dohodak", "14.2. Iznos obračunanog prireza porezu na dohodak", 39, (r) => c(r.porez), ne],
  ["15.1. Oznaka neoporezivog primitka", "15.2. Iznos neoporezivog primitka", 38, (r) => r.sifraNeoporezivog, (r) => c(r.neoporezivi)],
  ["16.1. Oznaka načina isplate", "16.2. Iznos za isplatu", 42, (r) => String(r.nacinIsplate), (r) => c(r.isplaceno)],
];
const STARI: Dva[] = [["17. Obračunani primitak od nesam. rada (plaća)", "", 43, (r) => c(polje17({ novi: false }, r)), () => ""]];
const NOVI: Dva[] = [["17. Osnovna mjesečna plaća/ugovoreni mjesečni iznos", "18. Odrađeni prekovremeni sati rada", 43, (r) => c(polje17({ novi: true }, r)), (r) => String(r.prekovremeni ?? 0)], ["19. Neodrađeni sati rada - bolovanje", "", 34, (r) => String(r.bolovanje ?? 0), () => ""]];

export async function obrazacJoppd(j: Joppd, p: Podnositelj, sastavio: string): Promise<Uint8Array> {
  const papir = await noviPapir({ naslov: `JOPPD ${j.oznaka}`, pismo: "Tinos" }), u = zbrojevi(j);
  const naslov = (oznaka: string, t: string, s = 1): Red => ({ v: 13, uz: true, c: [{ t: oznaka, pod: LILA }, { t, pod: LILA, s }] });
  const podatak = (oznaka: string, t: string, n = 0): Red => ({ v: 12, c: [{ t: oznaka }, { t }, { t: iznos(n, true), por: "d" }] });
  const razmak: Red = { v: 9, c: [{}, {}, {}] };
  const skupina = (oznaka: string, ime: string, nazivi: string[], iznosi: number[]): Red[] => [naslov(oznaka, ime, 2), ...nazivi.map((n, i) => podatak(`${i + 1}.`, `Ukupan iznos ${n}`, iznosi[i])), razmak];
  const X = 25, W = [40, 448, 57], lila = (t: string, x: Partial<Celija> = {}): Celija => ({ t, pod: LILA, ...x });

  papir.nova().tekst("MINISTARSTVO FINANCIJA, POREZNA UPRAVA", 73, 66, { vel: 11, b: true }).tekst("SREDIŠNJI REGISTAR OSIGURANIKA", 73, 79, { vel: 11, b: true }).tekst("OBRAZAC JOPPD", 425, 79, { vel: 11, b: true }).tekst("- stranica A-", 445, 92, { vel: 11, b: true })
    .tekst("I Z V J E Š Ć E", 298, 106, { vel: 12, b: true, por: "c" }).tekst("o primicima, porezu na dohodak i prirezu te doprinosima za obvezna osiguranja", 298, 130, { vel: 12, b: true, por: "c" }).tekst(`na dan ${dan(j.datum)}.`, 298, 153, { vel: 12, b: true, por: "c" });
  let y = papir.tablica({ x: X, y: 172, sirine: [40, 118, 42, 34, 72, 105, 77, 57], redovi: [
    { v: 15, c: [lila("I."), lila("OZNAKA IZVJEŠĆA"), { t: j.oznaka, por: "c", s: 1 }, lila("II."), lila("VRSTA IZVJEŠĆA", { s: 3 }), { t: String(j.vrsta), por: "c" }] },
    { v: 13, c: [lila("III."), lila("PODACI O:"), lila("III.1. PODNOSITELJU IZVJEŠĆA", { s: 4 }), lila("III.2. OBVEZNIKU PLAĆANJA", { s: 2 })] },
    ...([["Naziv/ime i prezime", p.naziv, p.naziv], ["Adresa", ...Array(2).fill(`${p.mjesto}, ${p.ulica} ${p.kucniBroj}`)], ["Adresa elektroničke pošte", p.email, p.email], ["OIB", p.oib, p.oib]] as [string, string, string][])
      .map(([n, a, b], i): Red => ({ v: 12, c: [{ t: `${i + 1}.` }, { t: n }, { t: a, s: 4 }, { t: b, s: 2 }] })),
    { v: 12, c: [{ t: "5." }, { t: "Oznaka podnositelja" }, { t: String(p.oznaka), s: 4 }, { s: 2, pod: LILA }] },
    { v: 24, c: [lila("IV.1."), lila("BROJ OSOBA ZA KOJE SE PODNOSI IZVJEŠĆE"), { t: String(j.osoba), por: "c" }, lila("IV.2."), lila("BROJ REDAKA NA POPISU POJEDINAČNIH OBRAČUNA SA STRANICE B", { s: 3 }), { t: String(j.redovi.length), por: "c" }] },
  ] });
  y = papir.tablica({ x: X, y, sirine: W, redovi: [
    { v: 24, c: [lila("V."), lila("PODACI O UKUPNOM IZNOSU OBRAČUNANOG PREDUJMA POREZA NA DOHODAK I PRIREZA POREZU NA DOHODAK"), lila("I Z N O S\n(u eurima i centima)", { por: "c", vel: 7.5 })] },
    ...V.map(([o, t], i) => podatak(o, t, u.predujam[i])), razmak, naslov("VI.", "PODACI O UKUPNOM IZNOSU OBRAČUNANOG DOPRINOSA", 2),
    ...skupina("VI.1.", "DOPRINOS ZA MIROVINSKO OSIGURANJE NA TEMELJU GENERACIJSKE SOLIDARNOSTI", VI1, u.mio1), ...skupina("VI.2.", "DOPRINOS ZA MIROVINSKO OSIGURANJE NA TEMELJU INDIVIDUALNE KAPITALIZIRANE ŠTEDNJE", VI2, u.mio2),
    ...skupina("VI.3.", "DOPRINOS ZA ZDRAVSTVENO OSIGURANJE", VI3, u.zdravstveno), ...skupina("VI.4.", "DOPRINOS ZA ZAPOŠLJAVANJE", VI4, u.zaposljavanje),
    { v: 13, c: [lila("VII."), lila("ISPLAĆENI NEOPOREZIVI PRIMICI"), { t: iznos(u.neoporezivi, true), por: "d" }] },
    { v: 13, c: [lila("VIII."), lila("NAPLAĆENA KAMATA ZA DOPRINOSE ZA MIROVINSKO OSIGURANJE NA TEMELJU INDIVIDUALNE KAPITALIZIRANE ŠTEDNJE"), { t: iznos(0, true), por: "d" }] },
    { v: 13, c: [lila("IX."), lila("UKUPAN IZNOS NEOPOREZIVIH PRIMITAKA NEREZIDENATA KOJE ISPLAĆUJU NEPROFITNE ORGANIZACIJE DO PROPISANOG IZNOSA"), { t: iznos(0, true), por: "d" }] },
    naslov("X.", "PODACI O BROJU OSOBA I NAKNADI UTVRĐENOJ SUKLADNO ODREDBAMA ZAKONA O PROFESIONALNOJ REHABILITACIJI I ZAPOŠLJAVANJU OSOBA S INVALIDITETOM", 2),
    { v: 12, c: [{ t: "1." }, { t: "Broj osoba s invaliditetom koje je obveznik bio dužan zaposliti" }, { t: "0", por: "d" }] }, podatak("2.", "Iznos obračunane naknade"),
  ] }) + 24;
  if (y > papir.visina - 90) { papir.nova(); y = 70; }
  papir.tekst("IZVJEŠĆE SASTAVIO", 78, y, { vel: 7 }).tekst("(IME, PREZIME I POTPIS)", 78, y + 9, { vel: 7 }).tekst(sastavio, 176, y + 7, { vel: 9 }).crta(172, y + 9, 288, y + 9).tekst("POTPIS OVLAŠTENE", 306, y - 8, { vel: 7 }).tekst("OSOBE OBVEZNIKA", 306, y, { vel: 7 }).tekst("PODNOŠENJA", 306, y + 9, { vel: 7 }).crta(408, y + 9, 540, y + 9)
    .tekst("POTPIS SLUŽBENIKA PU", 78, y + 32, { vel: 7 }).crta(172, y + 33, 288, y + 33).tekst("DATUM PRIMITKA", 306, y + 32, { vel: 7 }).tekst("|____|____|   |____|____|   |___|___|___|___|", 408, y + 32, { vel: 7 });

  const stupci = [...B, ...(j.novi ? NOVI : STARI)], NA_LISTU = 12, listova = Math.ceil(j.redovi.length / NA_LISTU), sirine = [18, ...stupci.map((s) => s[2])], x = (842 - sirine.reduce((a, b) => a + b, 0)) / 2;
  for (let l = 0; l < listova; l++) {
    papir.nova(841.92, 595.32).tekst("- stranica B-", 720, 40, { vel: 6.4, b: true }).tekst(`I. OIB podnositelja izvješća  ${p.oib}`, x, 50, { vel: 6.4, b: true }).tekst(`II. Oznaka izvješća  ${j.oznaka}`, 260, 50, { vel: 6.4, b: true }).tekst(`III. Vrsta izvješća  ${j.vrsta}`, 400, 50, { vel: 6.4, b: true })
      .tekst("- iznosi u eurima i centima -", 520, 50, { vel: 5.4, b: true }).tekst(`IV. Redni broj stranice ${l + 1} / ${listova}`, 720, 50, { vel: 6.4, b: true });
    papir.tablica({ x, y: 55, sirine, vel: 4.6, rub: 2, okvir: 1, redovi: [
      { v: 44, c: [lila("1. Redni broj", { r: 2, por: "c" }), ...stupci.map((s) => lila(s[0], { por: "c" }))] }, { v: 52, c: stupci.map((s) => lila(s[1], { por: "c" })) },
      ...j.redovi.slice(l * NA_LISTU, (l + 1) * NA_LISTU).flatMap((r): Red[] => [{ v: 15, c: [{ t: String(r.rb), r: 2, por: "c", vel: 6 }, ...stupci.map((s): Celija => ({ t: s[3](r), por: "c", vel: 6 }))] }, { v: 15, c: stupci.map((s): Celija => ({ t: s[4](r), por: "c", vel: 6 })) }]),
    ] });
  }
  return papir.pdf();
}
