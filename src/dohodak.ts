import { DRZAVE } from "./drzave.ts";
import { omjer } from "./iznos.ts";
import { type Centi, Prekrsaj } from "./knjige.ts";
import { radniDan } from "./pdv.ts";
import { DJECA, INVALIDNOST, type Invalidnost } from "./place.ts";
import type { StopeOpcine } from "./stopeDohotka.ts";

export interface PropisDohotka {
  odbitak: Centi;
  granica: Centi;
  mirovina: { umanjenje: number; samoNiza: boolean };
}
const DO_2026: PropisDohotka = { odbitak: 60_000, granica: 6_000_000, mirovina: { umanjenje: 5000, samoNiza: false } };
export const PROPISI_DOHOTKA: Record<string, PropisDohotka> = { 2025: DO_2026, 2026: DO_2026, 2027: { ...DO_2026, mirovina: { umanjenje: 10_000, samoNiza: true } } };
export const GODINE_DOHOTKA = Object.keys(PROPISI_DOHOTKA).map(Number);
const UOBICAJENE_STOPE = { niza: 2000, visa: 3000 };

type Skupina = "placa" | "mirovina" | "drugi";
export const VRSTE_PRIMITAKA = {
  placa: { naziv: "Plaća", skupina: "placa", izdatak: 0, oznaka: "0001", clanak: "15" },
  mirovina: { naziv: "Mirovina", skupina: "mirovina", izdatak: 0, oznaka: "0335", clanak: "18" },
  honorar: { naziv: "Ugovor o djelu i drugi honorari", skupina: "drugi", izdatak: 0, oznaka: "4025", clanak: "" },
  autor: { naziv: "Autorski honorar", skupina: "drugi", izdatak: 3000, oznaka: "4001", clanak: "" },
  umjetnik: { naziv: "Umjetničko djelo", skupina: "drugi", izdatak: 3000, oznaka: "4002", clanak: "17" },
  nadzor: { naziv: "Nadzorni odbor ili skupština", skupina: "drugi", izdatak: 0, oznaka: "4014", clanak: "16" },
} as const satisfies Record<string, { naziv: string; skupina: Skupina; izdatak: number; oznaka: string; clanak: string }>;
export type VrstaPrimitka = keyof typeof VRSTE_PRIMITAKA;
export const METODE = { U: "Porez se uračunava", I: "Izuzima se od poreza u Hrvatskoj" } as const;
export type Metoda = keyof typeof METODE;
export const POTVRDE_POREZA = { ima: "Imam potvrdu", slijedi: "Dostavit ću je do 30. studenoga", nema: "Nemam potvrdu" } as const;
export type PotvrdaPoreza = keyof typeof POTVRDE_POREZA;
export const UZDRZAVANI = { dijete: "Dijete", clan: "Drugi uzdržavani član" } as const;

export interface Inozemno {
  drzava: string;
  valuta: string;
  tecaj: number;
  porezVani: number;
  potvrda: PotvrdaPoreza;
  metoda: Metoda;
}
export interface Primitak {
  vrsta: VrstaPrimitka;
  isplatitelj: string;
  primitak: number;
  doprinosi: number;
  porez: Centi;
  ino?: Inozemno;
}
export interface Uzdrzavani {
  tko: keyof typeof UZDRZAVANI;
  ime: string;
  srodstvo?: string;
  oib?: string;
  odMjeseca: number;
  doMjeseca: number;
  udio: number;
  oibDrugog?: string;
  invalidnost: Invalidnost;
}
export interface UnosDohotka {
  datumRodenja?: string;
  primici: Primitak[];
  uzdrzavani: Uzdrzavani[];
  invalidnost: Invalidnost;
  invalidnostOd?: number;
  invalidnostDo?: number;
  hrvi?: number;
  podrucje: boolean;
  podrucjeOd?: number;
  podrucjeDo?: number;
  povratnik?: { drzava: string; od: string; do: string };
  zdravstveno: Centi;
  darovano: Centi;
  napomena?: string;
}
export const PRAZAN_DOHODAK: UnosDohotka = { primici: [], uzdrzavani: [], invalidnost: "ne", podrucje: false, zdravstveno: 0, darovano: 0 };

export interface IzracunatPrimitak {
  vrsta: VrstaPrimitka;
  isplatitelj: string;
  drzava: string | null;
  metoda: Metoda | null;
  primitak: Centi;
  izdatak: Centi;
  doprinosi: Centi;
  dohodak: Centi;
  porez: Centi;
  porezVani: Centi;
  uracunato: Centi;
}
export interface IzDrzave { drzava: string; dohodak: Centi; porezVani: Centi; bezPotvrde: Centi; najviseUracunato: Centi; uracunato: Centi }
export const VRSTE_UMANJENJA = { hrvi: "Hrvatski ratni vojni invalid", povratnik: "Povratnik iz inozemstva", mladi: "Mladi do 30 godina", mirovina: "Umanjenje za umirovljenike", podrucje: "Potpomognuto područje ili Vukovar" } as const;
export type VrstaUmanjenja = keyof typeof VRSTE_UMANJENJA;
export const RAZLOZI_PRIJAVE = {
  uzdrzavani: "uzdržavani članovi", invalidnost: "invalidnost", podrucje: "potpomognuto područje", povratnik: "povratak iz inozemstva", doprinosi: "plaćeni zdravstveni doprinosi", darovanja: "darovanja", inozemniPorez: "porez plaćen u inozemstvu", inozemniDohodak: "dohodak iz inozemstva",
} as const;
export type RazlogPrijave = keyof typeof RAZLOZI_PRIJAVE;

export interface GodisnjiDohodak {
  godina: number;
  opcina: { sifra: string; naziv: string; racun: string } | null;
  nizaStopa: number;
  visaStopa: number;
  primici: IzracunatPrimitak[];
  dohodakPlace: Centi;
  dohodakMirovine: Centi;
  drugiDohodak: Centi;
  ukupniDohodak: Centi;
  izuzetiDohodak: Centi;
  odbitakOsnovni: Centi;
  odbitakUzdrzavani: Centi;
  odbitakInvalidnost: Centi;
  zdravstveno: Centi;
  darovano: Centi;
  odbitak: Centi;
  osnovica: Centi;
  osnovicaNize: Centi;
  osnovicaVise: Centi;
  obracunatiPorez: Centi;
  umanjenja: { vrsta: VrstaUmanjenja; iznos: Centi }[];
  godisnjiPorez: Centi;
  inozemni: IzDrzave[];
  uracunato: Centi;
  predujmovi: Centi;
  razlikaPoreza: Centi;
  upozorenja: string[];
  prijave: { obrazac: "INO-DOH" | "ZPP-DOH"; rok: string; razlozi: RazlogPrijave[] }[];
}

const odbij = (poruka: string): never => { throw new Prekrsaj("KN004", poruka); };
const zbroji = <T>(r: T[], f: (x: T) => number) => r.reduce((a, x) => a + f(x), 0);
const uEure = (iznos: number, i: Inozemno | undefined): Centi => (i ? omjer(iznos, 1_000_000, i.tecaj) : iznos);
export const najviseUzdrzavani = (godina: number): Centi => 6 * (PROPISI_DOHOTKA[godina]?.odbitak ?? DO_2026.odbitak);
const DAROVANJA = 200;

const METODA_PO_UGOVORU: Partial<Record<VrstaPrimitka, { I: string[]; U: string[] }>> = {
  placa: { I: ["DE", "SE", "NO"], U: ["SI", "NL", "FI"] },
  mirovina: { I: ["CA", "CN", "LU", "MK", "MA", "MU", "DE", "OM", "PL", "SM"], U: [] },
};
export const uobicajenaMetoda = (vrsta: VrstaPrimitka, drzava: string): Metoda | null => {
  const m = METODA_PO_UGOVORU[vrsta];
  return m?.I.includes(drzava) ? "I" : m?.U.includes(drzava) ? "U" : null;
};

const faktorDjeteta = (i: number): number => (i < DJECA.length ? DJECA[i]! : faktorDjeteta(i - 1) + 20 + 10 * i);
const mjeseci = (od = 1, doMjeseca = 12) => doMjeseca - od + 1;

export function provjeriDohodak(u: UnosDohotka, godina: number): void {
  if (!PROPISI_DOHOTKA[godina]) odbij(`Aldo nema propise za godišnji porez na dohodak za ${godina}.`);
  if (u.datumRodenja && u.datumRodenja > `${godina}-12-31`) odbij("Datum rođenja je nakon te godine");
  const razdoblje = (od = 1, doMjeseca = 12) => { if (od > doMjeseca) odbij("Zadnji mjesec ne može biti prije prvog"); };
  razdoblje(u.invalidnostOd, u.invalidnostDo); razdoblje(u.podrucjeOd, u.podrucjeDo);
  for (const x of u.uzdrzavani) {
    razdoblje(x.odMjeseca, x.doMjeseca);
    if (x.oib && u.uzdrzavani.some((y) => y !== x && y.oib === x.oib)) odbij(`Uzdržavani član ${x.ime} upisan je dvaput`);
  }
  for (const { ino, isplatitelj, ...p } of u.primici) {
    if (p.doprinosi > p.primitak) odbij(`${isplatitelj}: doprinosi su veći od primitka`);
    if (ino && !DRZAVE[ino.drzava]) odbij(`Država ${ino.drzava} nije na popisu`);
    if (ino && (ino.tecaj <= 0 || (ino.valuta === "EUR" && ino.tecaj !== 1_000_000))) odbij("Tečaj nije ispravan. Upišite koliko valute vrijedi 1 euro");
  }
  if (u.povratnik && !DRZAVE[u.povratnik.drzava]) odbij(`Država ${u.povratnik.drzava} nije na popisu`);
  if (u.povratnik && u.povratnik.od > u.povratnik.do) odbij("Povratak ne može biti prije odlaska");
}

export function izracunajDohodak(u: UnosDohotka, godina: number, opcina: StopeOpcine | null, danas?: string, propis: PropisDohotka = PROPISI_DOHOTKA[godina] ?? odbij(`Aldo nema propise za godišnji porez na dohodak za ${godina}.`)): GodisnjiDohodak {
  const { niza, visa } = opcina ?? UOBICAJENE_STOPE, upozorenja: string[] = [];
  const primici = u.primici.map((p): IzracunatPrimitak => {
    const primitak = uEure(p.primitak, p.ino), doprinosi = uEure(p.doprinosi, p.ino), izdatak = omjer(primitak, VRSTE_PRIMITAKA[p.vrsta].izdatak, 10_000);
    return { vrsta: p.vrsta, isplatitelj: p.isplatitelj, drzava: p.ino?.drzava ?? null, metoda: p.ino?.metoda ?? null, primitak, izdatak, doprinosi, dohodak: Math.max(0, primitak - izdatak - doprinosi), porez: p.porez, porezVani: uEure(p.ino?.porezVani ?? 0, p.ino), uracunato: 0 };
  });
  const oporezivi = primici.filter((p) => p.metoda !== "I"), u_ = (s: Skupina) => zbroji(oporezivi.filter((p) => VRSTE_PRIMITAKA[p.vrsta].skupina === s), (p) => p.dohodak);
  const placa = u_("placa"), mirovina = u_("mirovina"), drugi = u_("drugi"), ukupno = placa + mirovina + drugi;

  let faktori = 0;
  for (let m = 1; m <= 12; m++) {
    let dijete = 0;
    for (const x of u.uzdrzavani) if (x.odMjeseca <= m && m <= x.doMjeseca) faktori += ((x.tko === "dijete" ? faktorDjeteta(dijete++) : 50) + INVALIDNOST[x.invalidnost].faktor) * x.udio;
  }
  const odbitakOsnovni = 12 * propis.odbitak, odbitakUzdrzavani = omjer(propis.odbitak, faktori, 10_000);
  const odbitakInvalidnost = omjer(propis.odbitak, INVALIDNOST[u.invalidnost].faktor * mjeseci(u.invalidnostOd, u.invalidnostDo), 100);
  const darovano = Math.min(u.darovano, omjer(zbroji(oporezivi, (p) => p.primitak), DAROVANJA, 10_000));
  const odbitak = odbitakOsnovni + odbitakUzdrzavani + odbitakInvalidnost + u.zdravstveno + darovano;

  const osnovica = Math.max(0, ukupno - odbitak), osnovicaNize = Math.min(osnovica, propis.granica), osnovicaVise = osnovica - osnovicaNize;
  const porezNize = omjer(osnovicaNize, niza, 10_000), obracunatiPorez = porezNize + omjer(osnovicaVise, visa, 10_000);

  const umanjenja: GodisnjiDohodak["umanjenja"] = [], umanji = (vrsta: VrstaUmanjenja, iznos: Centi) => { if (iznos > 0) umanjenja.push({ vrsta, iznos }); return iznos; };
  if (ukupno) {
    const hrvi = u.hrvi ?? 0, ostaje = 100 - hrvi, dio = (porez: Centi, dohodak: Centi) => omjer(omjer(porez, dohodak, ukupno), ostaje, 100);
    umanji("hrvi", omjer(omjer(obracunatiPorez, placa + mirovina, ukupno), hrvi, 100));
    if (u.povratnik) umanji("povratnik", dio(obracunatiPorez, placa));
    else {
      const godine = u.datumRodenja ? godina - Number(u.datumRodenja.slice(0, 4)) : Infinity;
      const mladi = umanji("mladi", omjer(dio(porezNize, placa), godine <= 25 ? 100 : godine <= 30 ? 50 : 0, 100));
      umanji("mirovina", omjer(dio(propis.mirovina.samoNiza ? porezNize : obracunatiPorez, mirovina), propis.mirovina.umanjenje, 10_000));
      if (u.podrucje) umanji("podrucje", omjer(dio(obracunatiPorez, placa) - mladi, 50 * mjeseci(u.podrucjeOd, u.podrucjeDo), 1200));
    }
  }
  const godisnjiPorez = Math.max(0, obracunatiPorez - zbroji(umanjenja, (x) => x.iznos));

  const uracunljivi = primici.map((p, i) => ({ p, i: u.primici[i]!.ino })).filter((x) => x.i?.metoda === "U");
  const inozemni = [...new Set(uracunljivi.map((x) => x.i!.drzava))].map((drzava): IzDrzave => {
    const svi = uracunljivi.filter((x) => x.i!.drzava === drzava), dohodak = zbroji(svi, (x) => x.p.dohodak), porezVani = zbroji(svi, (x) => x.p.porezVani);
    const priznati = svi.filter((x) => x.i!.potvrda !== "nema"), saPotvrdom = zbroji(priznati, (x) => x.p.porezVani), najvise = ukupno ? omjer(godisnjiPorez, dohodak, ukupno) : 0, uracunato = Math.min(saPotvrdom, najvise);
    let ostatak = uracunato;
    for (const [j, x] of priznati.entries()) ostatak -= x.p.uracunato = j === priznati.length - 1 ? ostatak : omjer(uracunato, x.p.porezVani, saPotvrdom || 1);
    return { drzava, dohodak, porezVani, bezPotvrde: porezVani - saPotvrdom, najviseUracunato: najvise, uracunato };
  });
  const uracunato = zbroji(inozemni, (x) => x.uracunato), predujmovi = zbroji(primici, (p) => p.porez);

  const ino = u.primici.filter((p) => p.ino), slijedi = ino.some((p) => p.ino!.metoda === "U" && p.ino!.porezVani && p.ino!.potvrda === "slijedi");
  if (!opcina) upozorenja.push("Općina prebivališta nije upisana u osobnim podacima, pa se računa sa stopama 20 i 30 %.");
  if (!u.datumRodenja && placa && !u.povratnik) upozorenja.push("Datum rođenja nije upisan, pa se umanjenje za mlade do 30 godina ne provjerava.");
  if (u.darovano > darovano) upozorenja.push("Darovanja se priznaju do 2 % primitaka. Ostatak nije u izračunu.");
  if (danas && danas <= `${godina}-12-31`) upozorenja.push("Godina još traje, pa je ovo procjena prema dosad upisanom.");
  for (const x of inozemni) if (x.bezPotvrde) upozorenja.push(`${DRZAVE[x.drzava]!.naziv}: dio poreza nema potvrdu inozemnog poreznog tijela, pa se ne uračunava.`);
  if (slijedi) upozorenja.push(`Potvrdu o porezu plaćenom u inozemstvu dostavite do 30. studenoga ${godina + 1}. Bez nje se taj porez ne uračunava.`);
  const drukcije = new Map(ino.filter((p) => ![null, p.ino!.metoda].includes(uobicajenaMetoda(p.vrsta, p.ino!.drzava))).map((p) => [`${p.vrsta}${p.ino!.drzava}`, p]));
  for (const p of drukcije.values()) upozorenja.push(`${VRSTE_PRIMITAKA[p.vrsta].naziv}, ${DRZAVE[p.ino!.drzava]!.naziv}: u primjerima Porezne uprave metoda je drukčija. Provjerite ugovor o izbjegavanju dvostrukog oporezivanja.`);
  if (primici.some((p) => p.metoda === "I" && p.dohodak)) upozorenja.push("Izuzeti dohodak ne ulazi u izračun. Pojedini ugovori dopuštaju da se zbog njega na ostali dohodak primijeni viša stopa, a Aldo to ne računa.");
  if (ino.some((p) => VRSTE_PRIMITAKA[p.vrsta].skupina === "drugi")) upozorenja.push("Na honorar izravno iz inozemstva mogu se plaćati i doprinosi. Oni ovdje nisu izračunati.");
  if (ino.some((p) => p.ino!.metoda === "U" && !p.porez)) upozorenja.push("Za dohodak iz inozemstva predujam se plaća u roku od 30 dana od primitka, uz JOPPD. Tko preda INO-IZJAVU, predujam ne plaća dok ne dobije godišnje rješenje.");

  const zaIno = ino.some((p) => !(p.vrsta === "mirovina" && p.ino!.metoda === "I")), razlozi: RazlogPrijave[] = [];
  if (u.uzdrzavani.length) razlozi.push("uzdrzavani");
  if (u.invalidnost !== "ne" || u.hrvi) razlozi.push("invalidnost");
  if (u.podrucje) razlozi.push("podrucje");
  if (u.povratnik) razlozi.push("povratnik");
  if (u.zdravstveno) razlozi.push("doprinosi");
  if (u.darovano) razlozi.push("darovanja");
  if (ino.some((p) => p.ino!.metoda === "U" && p.ino!.porezVani)) razlozi.push("inozemniPorez");
  const zadnjiVeljace = new Date(Date.UTC(godina + 1, 2, 0)).toISOString().slice(0, 10);
  return {
    godina, opcina: opcina && { sifra: opcina.sifra, naziv: opcina.naziv, racun: opcina.racun }, nizaStopa: niza, visaStopa: visa, primici, dohodakPlace: placa, dohodakMirovine: mirovina, drugiDohodak: drugi, ukupniDohodak: ukupno,
    izuzetiDohodak: zbroji(primici.filter((p) => p.metoda === "I"), (p) => p.dohodak), odbitakOsnovni, odbitakUzdrzavani, odbitakInvalidnost, zdravstveno: u.zdravstveno, darovano, odbitak, osnovica, osnovicaNize, osnovicaVise,
    obracunatiPorez, umanjenja, godisnjiPorez, inozemni, uracunato, predujmovi, razlikaPoreza: godisnjiPorez - uracunato - predujmovi, upozorenja,
    prijave: [...(zaIno ? [{ obrazac: "INO-DOH" as const, rok: radniDan(`${godina + 1}-01-31`), razlozi: ["inozemniDohodak" as const] }] : []), ...(razlozi.length ? [{ obrazac: "ZPP-DOH" as const, rok: radniDan(zadnjiVeljace), razlozi }] : [])],
  };
}
