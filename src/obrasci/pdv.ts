import type { Centi } from "../knjige.ts";
import type { PodaciPrijave, RazdobljePdv } from "../pdv.ts";
import type { Povrat } from "../pdvXml.ts";
import type { Postavke } from "../racuni.ts";
import { type Celija, dan, iznos, noviPapir, type Red, znamenke } from "./papir.ts";

const I = ["ISPORUKE U RH ZA KOJE PDV OBRAČUNAVA PRIMATELJ (tuzemni prijenos porezne obveze)", "ISPORUKE DOBARA OBAVLJENE U DRUGIM DRŽAVAMA ČLANICAMA", "ISPORUKE DOBARA UNUTAR EU", "OBAVLJENE USLUGE UNUTAR EU", "OBAVLJENE ISPORUKE OSOBAMA BEZ SJEDIŠTA U RH",
  "SASTAVLJANJE I POSTAVLJANJE DOBARA U DRUGOJ DRŽAVI ČLANICI EU", "ISPORUKE NOVIH PRIJEVOZNIH SREDSTAVA U EU", "TUZEMNE ISPORUKE", "IZVOZNE ISPORUKE", "OSTALA OSLOBOĐENJA", "ISPORUKE PO STOPI 0%"];
const poStopama = (t: string, stope = ["5%", "13%", "25%"]) => stope.map((s) => `${t} po stopi ${s}`);
const II = [...poStopama("ISPORUKE DOBARA I USLUGA U RH"), "PRIMLJENE ISPORUKE U RH ZA KOJE PDV OBRAČUNAVA PRIMATELJ (tuzemni prijenos porezne obveze)", ...poStopama("STJECANJE DOBARA UNUTAR EU"), ...poStopama("PRIMLJENE USLUGE IZ EU"),
  ...poStopama("PRIMLJENE ISPORUKE DOBARA I USLUGA OD POREZNIH OBVEZNIKA BEZ SJEDIŠTA U RH", ["0% i 5%", "13%", "25%"]), "NAKNADNO OSLOBOĐENJE IZVOZA U OKVIRU OSOBNOG PUTNIČKOG PROMETA", "OBRAČUNANI PDV PRI UVOZU"];
const III = [...poStopama("PRETPOREZ OD PRIMLJENIH ISPORUKA U TUZEMSTVU"), "PRETPOREZ OD PRIMLJENIH ISPORUKA U RH ZA KOJE PDV OBRAČUNAVA PRIMATELJ (tuzemni prijenos porezne obveze)", ...poStopama("PRETPOREZ OD STJECANJA DOBARA UNUTAR EU"), ...poStopama("PRETPOREZ OD PRIMLJENIH USLUGA IZ EU"),
  ...poStopama("PRETPOREZ OD PRIMLJENIH ISPORUKA DOBARA I USLUGA OD POREZNIH OBVEZNIKA BEZ SJEDIŠTA U RH"), "PRETPOREZ PRI UVOZU"];
const zbrojDo = (n: number) => `(${Array.from({ length: n }, (_, i) => `${i + 1}.`).join("+")})`;
const X = 49, SIRINE = [256, 114, 127], SIVO = "#7f7f7f";

export async function obrazacPdv(r: RazdobljePdv, d: Pick<PodaciPrijave, "obrazac" | "poNaplati">, p: Postavke, o: { povrat: Povrat; sastavio: string; nacrt: boolean }): Promise<Uint8Array> {
  const papir = await noviPapir({ naslov: `Obrazac PDV ${r.oznaka}`, pismo: "Tinos" }), { neto, ukupno, redci } = d.obrazac;
  const red = (redak: string) => redci.find((x) => x.redak === redak) ?? { vrijednost: 0, porez: 0 };
  const xx: Celija = { t: "X X  X X X", por: "c" }, broj = (c: Centi, nula = false): Celija => ({ t: iznos(c, nula), por: "d" });
  const zbroj = (t: string, a: Celija, b: Celija): Red => ({ v: 18, c: [{ t }, a, b] });
  const stavke = (skupina: string, nazivi: string[], prvi = 1): Red[] => nazivi.map((n, i) => {
    const x = red(`${skupina}.${prvi + i}`);
    return { v: 10.6, c: [{ t: `**${prvi + i}.** ${n}`, uvlaka: 8 }, broj(x.vrijednost), skupina === "I" ? xx : broj(x.porez)] };
  });
  const vrh = () => { papir.tekst("Obrazac", 470, 48, { vel: 9, b: true }).tekst("PDV", 506, 48, { vel: 11.5, b: true }); if (o.nacrt) papir.tekst("Nacrt. Prijava još nije zaključena.", X, 48, { vel: 8 }); };

  papir.nova(); vrh();
  const [g, , ] = r.od.split("-"), dm = (iso: string) => `${znamenke(iso.slice(8))} ${znamenke(iso.slice(5, 7))}`, sredina = { por: "c" as const };
  let y = papir.tablica({ x: X, y: 72, sirine: [143, 142, 212], vel: 7, okvir: 1.2, redovi: [
    { v: 26, c: [{ t: "POREZNI OBVEZNIK\n(naziv/ime i prezime i adresa: mjesto, ulica i broj)", ...sredina }, { t: "POREZNI ZASTUPNIK\n(naziv/ime i prezime i adresa: mjesto, ulica i broj)", ...sredina }, { t: "NADLEŽNA ISPOSTAVA POREZNE UPRAVE", ...sredina }] },
    { v: 25, c: [{ t: `${p.naziv}\n${p.postanskiBroj} ${p.mjesto}, ${p.adresa}`, vel: 8, r: 2 }, { r: 2 }, { t: p.ispostava ?? "", vel: 9, ...sredina }] },
    { v: 9, c: [{ t: "**PRIJAVA PDV-a ZA RAZDOBLJE**", ...sredina, r: 2, vel: 8 }] },
    { v: 17, c: [{ t: "PDV IDENTIFIKACIJSKI BROJ / OIB", ...sredina }, { t: "PDV IDENTIFIKACIJSKI BROJ POREZNOG ZASTUPNIKA / OIB", ...sredina }] },
    { v: 15, c: [{ t: `HR${p.oib}`, vel: 9, ...sredina }, {}, { t: `OD ${dm(r.od)}   DO ${dm(r.do)}   GOD. ${znamenke(g!)}`, vel: 7.5, ...sredina }] },
  ] });
  y = papir.tablica({ x: X, y, sirine: SIRINE, vel: 7, okvir: 1.2, rub: 2.5, redovi: [
    { v: 17, c: [{ t: "OPIS", por: "c" }, { t: "POREZNA OSNOVICA\n(iznos u eurima i centima)", por: "c" }, { t: "PDV PO STOPI 5%, 13% i 25%\n(iznos u eurima i centima)", por: "c" }] },
    zbroj("**OBRAČUN PDV-a U OBAVLJENIM TRANSAKCIJAMA DOBARA I USLUGA – UKUPNO (I. + II.)**", broj(ukupno, true), xx),
    zbroj(`**I. TRANSAKCIJE KOJE NE PODLIJEŽU OPOREZIVANJU, OSLOBOĐENE I OPOREZIVE PO STOPI 0% - UKUPNO\n${zbrojDo(11)}**`, broj(red("I").vrijednost, true), xx), ...stavke("I", I),
    zbroj(`**II. OPOREZIVE TRANSAKCIJE – UKUPNO\n${zbrojDo(15)}**`, broj(red("II").vrijednost, true), broj(red("II").porez, true)), ...stavke("II", II),
    zbroj(`**III. OBRAČUNANI PRETPOREZ - UKUPNO\n${zbrojDo(15)}**`, broj(red("III").vrijednost, true), broj(red("III").porez, true)), ...stavke("III", III),
  ] });

  papir.nova(); vrh();
  y = papir.tablica({ x: X, y: 72, sirine: SIRINE, vel: 7, okvir: 1.2, redovi: [
    { v: 17, c: [{ t: "**15.** ISPRAVCI PRETPOREZA", uvlaka: 8 }, xx, broj(red("III.15").porez)] },
    { v: 20, c: [{ t: "**IV. OBVEZA PDV-a U OBRAČUNSKOM RAZDOBLJU:\nZA UPLATU (II. - III.) ILI ZA POVRAT (III. - II.)**" }, xx, broj(neto, true)] },
    { v: 20, c: [{ t: "**V. IZNOS GODIŠNJEG RAZMJERNOG\nODBITKA PRETPOREZA (%)**" }, {}, { pod: SIVO }] },
  ] });
  const jedan = (t: string, redak: string, v = 19, uvlaka = 0): Red => ({ v, c: [{ t, uvlaka }, broj(red(redak).vrijednost), { pod: SIVO }] });
  y = papir.tablica({ x: X, y: y + 10, sirine: SIRINE, vel: 7, okvir: 1.2, redovi: [
    { v: 18, c: [{ t: "OPIS", por: "c" }, { t: "VRIJEDNOST ISPORUKE\nIZNOS U EURIMA I CENTIMA" }, {}] },
    { v: 15, c: [{ t: "**VI. OSTALI PODACI**" }, {}, { pod: SIVO }] },
    jedan("**1. ZA ISPRAVAK PRETPOREZA\n(UKUPNO 1.1.+1.2.+1.3.+1.4.+1.5.)**", "VI.1"), jedan("1.1. NABAVA NEKRETNINA", "VI.1.1", 12, 14), jedan("1.2. NABAVA OSOBNIH AUTOMOBILA I DRUGIH SREDSTAVA ZA OSOBNI PRIJEVOZ", "VI.1.2", 18, 14),
    jedan("1.3. PRODAJA OSOBNIH AUTOMOBILA I DRUGIH SREDSTAVA ZA OSOBNI PRIJEVOZ", "VI.1.3", 18, 14), jedan("1.4. NABAVA OSTALE DUGOTRAJNE IMOVINE", "VI.1.4", 15, 14), jedan("1.5. PRODAJA OSTALE DUGOTRAJNE IMOVINE", "VI.1.5", 15, 14),
    jedan("**2. OTUĐENJE/STJECANJE GOSPODARSKE CJELINE ILI POGONA**", "VI.2"), jedan("**3. UKUPNO PRIMLJENE USLUGE OD POREZNIH OBVEZNIKA BEZ SJEDIŠTA U RH (EU + TREĆE ZEMLJE)**", "VI.3"),
    jedan("**4. UKUPNO OBAVLJENE USLUGE POREZNIM OBVEZNICIMA BEZ SJEDIŠTA U RH (EU + TREĆE ZEMLJE)**", "VI.4"), jedan("**5. PRIMLJENA DOBRA IZ EU U OKVIRU TROSTRANOG POSLA**", "VI.5"),
    { v: 19, c: [{ t: "**6. POSTUPAK OPOREZIVANJA PREMA NAPLAĆENIM NAKNADAMA**", s: 2 }, { t: d.poNaplati ? "DA" : "NE", por: "c", vel: 8 }] },
  ] });
  const hrana = (t: string, redak: string): Red => ({ v: 20, c: [{ t }, broj(red(redak).vrijednost), broj(red(redak).porez)] });
  y = papir.tablica({ x: X, y: y + 12, sirine: SIRINE, vel: 7, okvir: 1.2, redovi: [
    { v: 20, c: [{ t: "**VII. PODACI O OBAVLJENIM DONACIJAMA HRANE**" }, { t: "**NABAVNA VRIJEDNOST BEZ PDV-A**" }, { t: "**VRIJEDNOST BEZ PDV-A KOJA BI BILA OBRAČUNANA PRI PRODAJI**" }] },
    hrana("1. DONACIJE HRANE PO STOPI 5%", "VII.1"), hrana("2. DONACIJE HRANE PO STOPI 13%", "VII.2"), hrana("3. DONACIJE HRANE PO STOPI 25%", "VII.3"), hrana("4. UKUPNO (1+2+3)", "VII"),
  ] }) + 50;
  const zaPovrat = Math.max(-neto, 0), racun = o.povrat === "racun" ? zaPovrat : 0, predujam = zaPovrat - racun;
  for (const [naziv, x, c] of [["POVRAT", 70, racun], ["PREDUJAM", 270, predujam], ["USTUP POVRATA", 410, 0]] as const) {
    papir.kvadratic(x, y, 12, c > 0).crta(x + 18, y + 12, x + 82, y + 12).tekst("eura", x + 86, y + 11, { vel: 10 }).tekst(naziv, x + 50, y + 24, { vel: 7, por: "c" });
    if (c) papir.tekst(iznos(c), x + 80, y + 10, { por: "d" });
  }
  papir.tekst("BROJ RAČUNA ZA POVRAT", 70, y + 66, { vel: 7 }).crta(162, y + 67, 340, y + 67);
  if (racun) papir.tekst(p.iban, 166, y + 65, { vel: 9 });
  papir.tekst("OBRAČUN", 70, y + 104, { vel: 7 }).tekst("SASTAVIO", 70, y + 112, { vel: 7 }).tekst("(ime, prezime i potpis)", 70, y + 120, { vel: 6.5 }).tekst(o.sastavio, 146, y + 111, { vel: 9 }).crta(142, y + 113, 300, y + 113).tekst("POTPIS", 400, y + 112, { vel: 7 }).crta(430, y + 113, 540, y + 113);
  return papir.pdf();
}
