import { type GodisnjiDohodak, UZDRZAVANI, type UnosDohotka, VRSTE_PRIMITAKA } from "../dohodak.ts";
import { DRZAVE } from "../drzave.ts";
import { ispisi, omjer } from "../iznos.ts";
import type { Invalidnost } from "../place.ts";
import type { OsobniPodaci } from "../ulaganja.ts";
import { type Celija, dan, iznos, noviPapir, type Red } from "./papir.ts";

export async function obrazacZppDoh(u: UnosDohotka, g: GodisnjiDohodak, o: OsobniPodaci): Promise<Uint8Array> {
  const papir = await noviPapir({ naslov: `Obrazac ZPP-DOH ${g.godina}`, pismo: "Arimo", dno: 44 }), X = 50, W = 495, G = g.godina, sr = (t: string, x: Partial<Celija> = {}): Celija => ({ t, por: "c", ...x });
  const mjesec = (m: number, zadnji: boolean) => dan(`${G}-${String(m).padStart(2, "0")}-${String(zadnji ? new Date(Date.UTC(G, m, 0)).getUTCDate() : 1).padStart(2, "0")}`), oznaka = (i: Invalidnost) => ({ ne: "", djelomicna: "I", potpuna: "I*" })[i];
  const od = (m = 1) => `od ${mjesec(m, false)}`, doKraja = (m = 12) => `do ${mjesec(m, true)}`, dopuni = (r: Red[], n: number, prazan: (i: number) => Red): Red[] => [...r, ...Array.from({ length: Math.max(0, n - r.length) }, (_, i) => prazan(r.length + i))];
  const naslov = (t: string, y: number, visina = 90) => { if (y > papir.visina - visina) { papir.nova(); y = 50; } papir.tekst(t, X, y + 12, { vel: 9, b: true }); return y + 17; };
  const prazni = (sirine: number[], visina = 14) => (i: number): Red => ({ v: visina, c: sirine.map((_, j) => (j ? {} : sr(`${i + 1}.`))) });

  papir.nova().tekst("Obrazac ZPP-DOH", X + W, 50, { vel: 10, por: "d" });
  let y = papir.tablica({ x: X, y: 62, sirine: [150, 345], vel: 8.5, okvir: 1, redovi: [
    { v: 13, c: [{ t: "**I. Podaci o nadležnoj ispostavi Porezne uprave**", s: 2 }] }, { v: 13, c: [{ t: "1. Područni ured" }, {}] }, { v: 13, c: [{ t: "2. Ispostava" }, {}] },
    { v: 13, c: [{ t: "**II. Podaci o poreznom obvezniku/podnositelju zahtjeva**", s: 2 }] }, { v: 13, c: [{ t: "1. Ime i prezime" }, { t: `${o.ime} ${o.prezime}` }] }, { v: 13, c: [{ t: "2. OIB" }, { t: o.oib }] }, { v: 13, c: [{ t: "3. Adresa" }, { t: `${o.ulica} ${o.kucniBroj}, ${o.mjesto}` }] }, { v: 13, c: [{ t: "4. Broj telefona" }, {}] },
  ] });
  papir.tekst(`OBRAZAC ZA PRIZNAVANJEM PRAVA U POSEBNOM POSTUPKU ZA ${G}. GODINU`, X + W / 2, y + 22, { vel: 10.5, b: true, por: "c" }).tekst("III. PRIZNAVANJE PRAVA NA POREZNE OLAKŠICE U POSEBNOM POSTUPKU", X, y + 42, { vel: 10, b: true });
  y = papir.odlomak("**Molim da mi se prizna pravo na uvećani osobni odbitak/umanjenje porezne obveze u posebnom postupku po osnovi:**", X, y + 48, W, { vel: 8.5 }) + 4;

  const S1 = [26, 150, 80, 90, 90, 59];
  y = naslov("III.1. Prebivališta i boravka na potpomognutim područjima i području Grada Vukovara", y);
  y = papir.tablica({ x: X, y, sirine: S1, vel: 7.5, okvir: 1, redovi: [
    { v: 14, c: [{ t: `Potpomognuta područja i područje grada Vukovara:  **${u.podrucje ? "DA" : "NE"}**`, s: 6, vel: 8.5 }] }, { v: 13, c: [{ t: "promjena prebivališta/uobičajenog boravišta tijekom godine", s: 6 }] },
    { v: 24, c: [sr("R. br."), sr("RAZDOBLJE"), sr("DRŽAVA"), sr("MJESTO"), sr("ULICA I KUĆNI BROJ"), sr("POTPOMOGNUTA PODRUČJA I GRAD VUKOVAR", { vel: 5.5 })] },
    ...dopuni(u.podrucje ? [{ v: 14, c: [sr("1."), { t: `${od(u.podrucjeOd)} ${doKraja(u.podrucjeDo)}` }, sr("Hrvatska"), sr(o.mjesto), sr(`${o.ulica} ${o.kucniBroj}`), sr("P1")] }] : [], 3, prazni(S1)),
  ] });
  const S2 = [26, 160, 60, 130, 119], imaInvalidnost = u.invalidnost !== "ne" || !!u.hrvi;
  y = naslov("III.2. Vlastite invalidnosti/tjelesnog oštećenja", y + 4);
  y = papir.tablica({ x: X, y, sirine: S2, vel: 7.5, okvir: 1, redovi: [{ v: 24, c: [sr("R. br."), sr("RAZDOBLJE INVALIDNOSTI"), sr("HRVI DA/NE"), sr("OZNAKA INVALIDNOSTI"), sr("POSTOTAK INVALIDNOSTI (ispunjava HRVI)")] },
    ...dopuni(imaInvalidnost ? [{ v: 14, c: [sr("1."), { t: `${od(u.invalidnostOd)} ${doKraja(u.invalidnostDo)}` }, sr(u.hrvi ? "DA" : "NE"), sr(oznaka(u.invalidnost)), sr(u.hrvi ? `${u.hrvi} %` : "")] }] : [], 2, prazni(S2))] });
  const S3 = [26, 140, 74, 45, 90, 74, 46];
  y = naslov("III.3. Uzdržavanih članova uže obitelji i/ili djece i njihove invalidnosti/tjelesnog oštećenja", y + 4, 120);
  y = papir.tablica({ x: X, y, sirine: S3, vel: 7.5, okvir: 1, zaglavlje: [
    { v: 14, c: [sr("R. br.", { r: 2 }), sr("IME I PREZIME/SRODSTVO", { r: 2 }), sr("OIB", { r: 2 }), sr("INVALID (I ili I*)", { r: 2 }), sr("RAZDOBLJE KORIŠTENJA OD/DO", { r: 2 }), sr("OSOBNI ODBITAK DIJELI SE S OSOBOM", { s: 2, vel: 6 })] }, { v: 18, c: [sr("OIB"), sr("POSTOTAK OSOBNOG ODBITKA", { vel: 5 })] }],
  redovi: dopuni(u.uzdrzavani.map((x, i): Red => ({ v: 14, c: [sr(`${i + 1}.`), { t: `${x.ime}, ${x.srodstvo ?? UZDRZAVANI[x.tko].toLowerCase()}` }, sr(x.oib ?? ""), sr(oznaka(x.invalidnost)), { t: `${od(x.odMjeseca)} ${doKraja(x.doMjeseca)}`, vel: 6.5, por: "c" }, sr(x.oibDrugog ?? ""), sr(x.udio === 100 ? "" : `${String(x.udio).replace(".", ",")} %`)] })), 5, prazni(S3)) });
  y = naslov("III.4. Plaćenih doprinosa za obvezno zdravstveno osiguranje i danih darovanja (iznosi u eurima i centima)", y + 4);
  y = papir.tablica({ x: X, y, sirine: [345, 150], vel: 8, okvir: 1, redovi: ([["PLAĆENI DOPRINOSI ZA ZDRAVSTVENO OSIGURANJE U TUZEMSTVU", u.zdravstveno], ["DANA DAROVANJA", u.darovano], ["UKUPNO", u.zdravstveno + u.darovano]] as const).map(([t, c]): Red => ({ v: 14, c: [{ t }, { t: iznos(c), por: "d" }] })) });

  papir.nova();
  const S5 = [26, 220, 249], p = u.povratnik;
  y = papir.odlomak("**III.V. Neprekidnog boravka u inozemstvu - u prekomorskim i europskim državama najmanje dvije godine**", X, 48, W, { vel: 9 }) + 4;
  y = papir.tablica({ x: X, y, sirine: S5, vel: 8, okvir: 1, redovi: [{ v: 14, c: [{ t: "**Podatak o neprekidnom boravištu u inozemstvu**", s: 3 }] }, { v: 16, c: [sr("R. br."), sr("DRŽAVA"), sr("RAZDOBLJE")] }, ...dopuni(p ? [{ v: 14, c: [sr("1."), sr(DRZAVE[p.drzava]!.naziv), sr(`od ${dan(p.od)} do ${dan(p.do)}`)] }] : [], 4, prazni(S5))] });
  papir.tekst("V. URAČUNAVANJE POREZA PLAĆENOG U INOZEMSTVU U POSEBNOM POSTUPKU", X, y + 28, { vel: 10, b: true });
  y = papir.odlomak("**Molim da mi se porez plaćen u inozemstvu u posebnom postupku uračuna u tuzemni porez na dohodak**", X, y + 34, W, { vel: 8.5 });
  const S6 = [26, 95, 84, 75, 70, 75, 70], vani = u.primici.map((x, i) => ({ x, d: g.primici[i]! })).filter(({ x }) => x.ino?.metoda === "U" && x.ino.porezVani > 0), strano = (c: number, valuta: string) => (valuta === "EUR" ? "" : `${ispisi(c)} ${valuta}`);
  y = naslov("V.1. Podaci o inozemnom dohotku i porezu plaćenom u inozemstvu", y + 4);
  y = papir.tablica({ x: X, y, sirine: S6, vel: 7.5, okvir: 1, zaglavlje: [{ v: 24, c: [sr("R. br.", { r: 2 }), sr("IZVOR DOHOTKA", { r: 2 }), sr("DRŽAVA IZVORA", { r: 2 }), sr("IZNOS DOHOTKA", { s: 2 }), sr("IZNOS UPLAĆENOG POREZA U INOZEMSTVU", { s: 2 })] }, { v: 12, c: [sr("u stranoj valuti"), sr("u eurima i centima"), sr("u stranoj valuti"), sr("u eurima i centima")] }],
    redovi: dopuni(vani.map(({ x, d }, i): Red => ({ v: 14, c: [sr(`${i + 1}.`), { t: VRSTE_PRIMITAKA[x.vrsta].naziv }, { t: DRZAVE[x.ino!.drzava]!.naziv }, { t: strano(x.primitak - omjer(x.primitak, VRSTE_PRIMITAKA[x.vrsta].izdatak, 10_000) - x.doprinosi, x.ino!.valuta), por: "d" }, { t: iznos(d.dohodak, true), por: "d" }, { t: strano(x.ino!.porezVani, x.ino!.valuta), por: "d" }, { t: iznos(d.porezVani, true), por: "d" }] })), 4, prazni(S6)) });
  const isprave = [u.podrucje && "Potvrda o prebivalištu i boravku na potpomognutom području", imaInvalidnost && "Rješenje o invalidnosti", u.uzdrzavani.length && "Izvaci iz matice rođenih ili vjenčanih za uzdržavane članove", u.uzdrzavani.some((x) => x.udio < 100) && "Izjava o omjeru raspodjele osobnog odbitka", (u.zdravstveno || u.darovano) && "Nalozi o uplati doprinosa i darovanja", p && "Dokaz o boravku u inozemstvu", vani.length && "Potvrda inozemnog poreznog tijela o uplaćenom porezu"].filter((t): t is string => !!t);
  papir.tekst("VI. PRILOZI I NAPOMENE", X, y + 28, { vel: 10, b: true });
  y = papir.tablica({ x: X, y: y + 36, sirine: [W], vel: 8, okvir: 1, redovi: [{ v: 14, c: [{ t: "**VI.1. ZAHTJEVU PRILAŽEM SLJEDEĆE VJERODOSTOJNE ISPRAVE**" }] }, ...dopuni(isprave.map((t, i): Red => ({ v: 14, c: [{ t: `${i + 1}. ${t}` }] })), 6, (i) => ({ v: 14, c: [{ t: `${i + 1}.` }] })), { v: 14, c: [{ t: "**VI.2. NAPOMENE**" }] }, { v: 28, c: [{ t: u.napomena ?? "" }] }] });
  if (y > papir.visina - 90) { papir.nova(); y = 40; }
  papir.tekst("__________________, ____________ god.", X, y + 34, { vel: 9 }).tekst("____________________________________", X + W, y + 34, { vel: 9, por: "d" }).tekst("(potpis poreznog obveznika/podnositelj zahtjeva)", X + W - 10, y + 45, { vel: 7.5, por: "d" }).tekst("Popunio Aldo za prijepis u ePoreznu. Dio IV., za ostavitelja, nije uključen.", X, y + 64, { vel: 7 });
  return papir.pdf();
}
