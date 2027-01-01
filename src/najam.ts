import { ispisiDatum } from "./datum.ts";
import { ispisi, omjer } from "./iznos.ts";
import type { Centi } from "./knjige.ts";
import { Prekrsaj } from "./knjige.ts";
import { radniDan } from "./pdv.ts";
import { ispravanOib } from "./provjere.ts";

export const STOPE_NAJMA: Record<string, number> = { 2024: 1200, 2025: 1200, 2026: 1200, 2027: 1200 };
const IZDACI = 3000, STOPA_PAUSALA = 1200, PDV_NA_PROVIZIJU = 2500, SVE = 10_000;
export const PRAG_NAJMA: Centi = 6_000_000;
const NAJVISE = { krevet: 20, kamp: 10, robinzon: 10 };

export const VRSTE_NEKRETNINA = { stan: "Stan", kuca: "Kuća", soba: "Soba", poslovni: "Poslovni prostor", garaza: "Garaža ili parkirno mjesto", zemljiste: "Zemljište", druga: "Druga nekretnina" } as const;
export type VrstaNekretnine = keyof typeof VRSTE_NEKRETNINA;
export const JEDINICE = { krevet: "Kreveti u sobi, apartmanu ili kući", kamp: "Smještajne jedinice u kampu", robinzon: "Robinzonski smještaj" } as const;
export type Jedinica = keyof typeof JEDINICE;
export const VRSTE_PRIMITAKA_NAJMA = { najamnina: "Najamnina", gost: "Račun gostu", provizija: "Provizija platforme" } as const;
export type VrstaPrimitka = keyof typeof VRSTE_PRIMITAKA_NAJMA;

type Raspon = [najmanje: Centi, najvise: Centi, bezOdluke: Centi];
export const KATEGORIJE_TURIZMA = { I: "I. kategorija", II: "II. kategorija", III: "III. kategorija", IV: "IV. kategorija", "0": "0 kategorija" } as const;
export type KategorijaTurizma = keyof typeof KATEGORIJE_TURIZMA;
const cetvrta: Raspon = [2_000, 10_000, 6_000], treca: Raspon = [3_000, 15_000, 9_000];
const PAUSALI: { od: number; iznosi: Record<KategorijaTurizma, Raspon> }[] = [
  { od: 2027, iznosi: { I: [15_000, 30_000, 22_500], II: [10_000, 20_000, 15_000], III: treca, IV: cetvrta, "0": cetvrta } },
  { od: 2025, iznosi: { I: [10_000, 30_000, 20_000], II: [7_000, 20_000, 13_500], III: treca, IV: cetvrta, "0": cetvrta } },
];
export const rasponPausala = (godina: number, k: KategorijaTurizma): Raspon | undefined => PAUSALI.find((p) => p.od <= godina)?.iznosi[k];
export const CLANARINA: Record<Jedinica, Centi> = { krevet: 597, kamp: 1062, robinzon: 597 };

export interface GodinaTurizma {
  godina: number;
  kreveti: number;
  pomocni: number;
  pausal?: Centi;
  pristojba?: Centi;
  clanarina?: Centi;
}
export interface Turizam {
  odobreno: string;
  prestanak?: string;
  jedinica: Jedinica;
  kategorija: KategorijaTurizma;
  obroci: boolean;
  godine: GodinaTurizma[];
}
export interface NovaNekretnina {
  naziv: string;
  vrsta: VrstaNekretnine;
  adresa?: string;
  mjesto: string;
  mojUdio: number;
  turizam?: Turizam;
  napomena?: string;
}
export interface NoviUgovor {
  nekretninaId: string;
  najmoprimac: string;
  oib?: string;
  sklopljen: string;
  od: string;
  do?: string;
  najamnina: Centi;
  danPlacanja: number;
  polog?: Centi;
  ovjeren: boolean;
  promjene: { od: string; iznos: Centi }[];
  dokumentId?: string;
  napomena?: string;
}
export interface NoviPrimitak {
  vrsta: VrstaPrimitka;
  zaId: string;
  datum: string;
  iznos: Centi;
  oznaka?: string;
  opis?: string;
  referenca?: string;
}
interface Zapis { id: string; predlozio: string; potvrdeno: boolean }
export type VrstaZapisaNajma = "nekretnina" | "ugovor" | "primitak";
export type ZapisNajma = { id?: string } & ({ vrsta: "nekretnina"; podaci: NovaNekretnina } | { vrsta: "ugovor"; podaci: NoviUgovor } | { vrsta: "primitak"; podaci: NoviPrimitak });
export type Nekretnina = NovaNekretnina & Zapis;
export type Ugovor = NoviUgovor & Zapis;
export type Primitak = NoviPrimitak & Zapis;
export interface Najam { nekretnine: Nekretnina[]; ugovori: Ugovor[]; primici: Primitak[] }

const odbij = (poruka: string): never => { throw new Prekrsaj("KN004", poruka); };
const iso = (g: number, m: number, d: number) => new Date(Date.UTC(g, m, d)).toISOString().slice(0, 10);
const plusDana = (dan: string, n: number) => new Date(Date.parse(dan) + n * 86_400_000).toISOString().slice(0, 10);
const krajMjeseca = (m: string) => iso(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0);
const iduciMjesec = (m: string) => iso(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 1).slice(0, 7);
const manji = (a: string, b: string) => (a < b ? a : b), veci = (a: string, b: string) => (a > b ? a : b);
const zbroj = <T>(x: T[], f: (y: T) => number) => x.reduce((a, y) => a + f(y), 0);
const dana = (od: string, doDana: string) => Math.max(0, (Date.parse(doDana) - Date.parse(od)) / 86_400_000 + 1);

export function provjeriNekretninu(n: NovaNekretnina): void {
  if (n.mojUdio <= 0 || n.mojUdio > SVE) odbij("Udio je između 0 i 100 %");
  const t = n.turizam;
  if (!t) return;
  if (t.prestanak && t.prestanak < t.odobreno) odbij("Odobrenje ne može prestati prije nego što je izdano");
  if (!t.godine.length) odbij("Upišite broj kreveta ili jedinica iz rješenja");
  if (new Set(t.godine.map((g) => g.godina)).size < t.godine.length) odbij("Ista je godina upisana dvaput");
  if (t.godine.some((g) => g.kreveti + g.pomocni <= 0)) odbij("Upišite broj kreveta ili jedinica iz rješenja");
}
export function provjeriUgovor(u: NoviUgovor): void {
  if (u.do && u.do < u.od) odbij("Najam ne može završiti prije nego što počne");
  if (u.najamnina <= 0 || u.promjene.some((p) => p.iznos <= 0)) odbij("Upišite mjesečnu najamninu");
  if (u.oib && !ispravanOib(u.oib)) odbij("OIB nije ispravan");
  if (u.promjene.some((p) => p.od <= u.od || (u.do && p.od > u.do))) odbij("Nova najamnina mora vrijediti od dana unutar trajanja najma");
  if (new Set(u.promjene.map((p) => p.od)).size < u.promjene.length) odbij("Dvije promjene najamnine imaju isti dan");
}
export function provjeriPrimitak(p: NoviPrimitak, danas: string): void {
  if (p.datum > danas) odbij("Datum ne može biti u budućnosti");
  if (p.vrsta === "gost" ? p.iznos === 0 : p.iznos <= 0) odbij("Upišite iznos");
  if (p.vrsta === "gost" && !p.oznaka) odbij("Upišite broj računa");
}

export const najamninaNaDan = (u: Pick<NoviUgovor, "najamnina" | "promjene">, dan: string): Centi =>
  u.promjene.filter((p) => p.od <= dan).sort((a, b) => b.od.localeCompare(a.od))[0]?.iznos ?? u.najamnina;

export function najamninaZaMjesec(u: NoviUgovor, mjesec: string): Centi {
  const prvi = `${mjesec}-01`, zadnji = krajMjeseca(mjesec), od = veci(prvi, u.od), kraj = manji(zadnji, u.do ?? zadnji);
  if (od > kraj) return 0;
  const granice = [od, ...u.promjene.map((p) => p.od).filter((d) => d > od && d <= kraj).sort()];
  return zbroj(granice, (d) => { const i = granice.indexOf(d); return omjer(najamninaNaDan(u, d), dana(d, i + 1 < granice.length ? plusDana(granice[i + 1]!, -1) : kraj), Number(zadnji.slice(8))); });
}

export interface PorezNajma { primici: Centi; izdaci: Centi; dohodak: Centi; porez: Centi | null }
export function porezNaNajam(najamnina: Centi, udio: number, godina: number): PorezNajma {
  const primici = omjer(najamnina, udio, SVE), izdaci = omjer(primici, IZDACI, SVE), dohodak = primici - izdaci, stopa = STOPE_NAJMA[godina];
  return { primici, izdaci, dohodak, porez: stopa === undefined ? null : omjer(dohodak, stopa, SVE) };
}

export interface MjesecNajma { mjesec: string; dospijece: string; iznos: Centi; placeno: Centi }
export interface StanjeUgovora {
  mjeseci: MjesecNajma[];
  dug: Centi;
  kasniOd: string | null;
  preplaceno: Centi;
}
export function stanjeUgovora(u: Ugovor, primici: Primitak[], danas: string): StanjeUgovora {
  const mjeseci: MjesecNajma[] = [], zadnji = veci(danas.slice(0, 7), u.od.slice(0, 7));
  let ostalo = zbroj(primici.filter((p) => p.potvrdeno && p.vrsta === "najamnina" && p.zaId === u.id), (p) => p.iznos);
  for (let m = u.od.slice(0, 7); m <= zadnji && (!u.do || m <= u.do.slice(0, 7)); m = iduciMjesec(m)) {
    const iznos = najamninaZaMjesec(u, m), placeno = Math.min(ostalo, iznos);
    ostalo -= placeno;
    mjeseci.push({ mjesec: m, dospijece: veci(manji(`${m}-${String(u.danPlacanja).padStart(2, "0")}`, krajMjeseca(m)), u.od), iznos, placeno });
  }
  const kasne = mjeseci.filter((m) => m.dospijece < danas && m.placeno < m.iznos);
  return { mjeseci, dug: zbroj(kasne, (m) => m.iznos - m.placeno), kasniOd: kasne[0]?.dospijece ?? null, preplaceno: ostalo + zbroj(mjeseci.filter((m) => m.dospijece > danas), (m) => m.placeno) };
}

const POREZNA = "https://porezna-uprava.gov.hr/hr/", DOHODAK = "https://porezna-uprava.gov.hr/Propisi/Propis/zakon-o-porezu-na-dohodak-redakcijski-procisceni-tekst/3", IZNAJMLJIVAC = `${POREZNA}iznajmljivac-turistima/4446`;
export const OBVEZE_NAJMA = {
  "najam-prijava": { naziv: "Dostava ugovora o najmu Poreznoj upravi", izvor: "Zakon o porezu na dohodak, čl. 62. st. 7.", adresa: `${POREZNA}najmodavac-stambenog-prostora/4447` },
  "najam-porez": { naziv: "Porez na najam", izvor: "Zakon o porezu na dohodak, čl. 62. st. 1.", adresa: DOHODAK },
  "turizam-prijava": { naziv: "Prijava turističkog najma Poreznoj upravi, RPO", izvor: "Zakon o porezu na dohodak, čl. 87.", adresa: IZNAJMLJIVAC },
  "turizam-porez": { naziv: "Paušalni porez na turistički najam", izvor: "Zakon o porezu na dohodak, čl. 82. st. 5.", adresa: DOHODAK },
  "tz-pausal": { naziv: "Turistička pristojba i članarina", izvor: "Zakon o turističkoj pristojbi, čl. 17. i Zakon o članarinama u turističkim zajednicama, čl. 11.", adresa: "https://www.zakon.hr/z/2071/zakon-o-turistickoj-pristojbi" },
  "tz2": { naziv: "Obrazac TZ 2", izvor: "Zakon o članarinama u turističkim zajednicama, čl. 13.", adresa: IZNAJMLJIVAC },
  "provizija-pdv": { naziv: "PDV na proviziju platforme", izvor: "Porezna uprava, vodič za iznajmljivače turistima", adresa: IZNAJMLJIVAC },
} as const;
export type VrstaObveze = keyof typeof OBVEZE_NAJMA;
export interface Obveza {
  kljuc: string;
  vrsta: VrstaObveze;
  datum: string;
  propisan?: string;
  za: string;
  iznos: Centi | null;
  opis?: string;
}

const URED_PRIJAVLJUJE_OD = "2027-01-01";

const podaciGodine = (t: Turizam, godina: number): GodinaTurizma => {
  const redom = [...t.godine].sort((a, b) => a.godina - b.godina);
  return redom.filter((g) => g.godina <= godina).at(-1) ?? redom[0]!;
};
const vrijediU = (t: Turizam, godina: number) => t.odobreno <= `${godina}-12-31` && (t.prestanak ?? "9999") >= `${godina}-01-01`;
const tromjesecja = (t: Turizam, godina: number) => [1, 2, 3, 4].filter((q) => t.odobreno <= iso(godina, 3 * q - 3, 1) && (t.prestanak ?? "9999") >= iso(godina, 3 * q, 0));

export interface RedTurizma {
  nekretninaId: string;
  naziv: string;
  kreveti: number;
  pomocni: number;
  pausal: Centi | null;
  izOdluke: boolean;
  tromjesecja: number[];
  porez: Centi | null;
  dohodak: Centi | null;
  pristojba: Centi | null;
  clanarina: Centi;
  promet: Centi;
  provizije: Centi;
}
function redTurizma(n: Nekretnina, primici: Primitak[], godina: number): RedTurizma {
  const t = n.turizam!, g = podaciGodine(t, godina), prije = vrijediU(t, godina - 1) ? podaciGodine(t, godina - 1) : g, pausal = g.pausal ?? rasponPausala(godina, t.kategorija)?.[2] ?? null;
  const q = tromjesecja(t, godina), porez = pausal === null ? null : omjer(g.kreveti * pausal, q.length, 4), clanarina = g.clanarina ?? CLANARINA[t.jedinica];
  const svoji = (v: VrstaPrimitka) => zbroj(primici.filter((p) => p.zaId === n.id && p.vrsta === v), (p) => p.iznos);
  return {
    nekretninaId: n.id, naziv: n.naziv, kreveti: g.kreveti, pomocni: g.pomocni, pausal, izOdluke: g.pausal !== undefined, tromjesecja: q, porez, dohodak: porez === null ? null : omjer(porez, SVE, STOPA_PAUSALA),
    pristojba: g.pristojba === undefined ? null : (g.kreveti + g.pomocni) * g.pristojba,
    clanarina: prije.kreveti * clanarina + prije.pomocni * omjer(clanarina, 1, 2), promet: svoji("gost"), provizije: svoji("provizija"),
  };
}

export interface RedNajma extends PorezNajma { ugovorId: string; nekretnina: string; najmoprimac: string; ugovoreno: Centi; naplaceno: Centi }
export interface GodinaNajma {
  godina: number;
  najam: RedNajma[];
  turizam: RedTurizma[];
  ukupnoNajam: PorezNajma;
  ukupnoTurizam: Omit<PorezNajma, "izdaci">;
  obveze: Obveza[];
  upozorenja: string[];
}

const zajedno = (x: (Centi | null)[]): Centi | null => (x.includes(null) ? null : zbroj(x, (y) => y!));
const mjeseciGodine = (g: number) => Array.from({ length: 12 }, (_, i) => iso(g, i, 1).slice(0, 7));

export function obvezeNajma(svi: Najam, od: string, doDana: string): Obveza[] {
  const r: Obveza[] = [], potvrdeni = <T extends Zapis>(x: T[]) => x.filter((y) => y.potvrdeno), nekretnine = potvrdeni(svi.nekretnine), ugovori = potvrdeni(svi.ugovori), primici = potvrdeni(svi.primici);
  const poId = new Map(nekretnine.map((n) => [n.id, n])), turizam = nekretnine.filter((n) => n.turizam);
  const dodaj = (o: Omit<Obveza, "datum" | "kljuc">, oznaka: string, propisan: string, pomice: boolean) => {
    const datum = pomice ? radniDan(propisan) : propisan;
    if (datum >= od && datum <= doDana) r.push({ kljuc: `${o.vrsta}:${oznaka}`, ...o, datum, ...(datum === propisan ? {} : { propisan }) });
  };
  for (const u of ugovori) if (!u.ovjeren) {
    const id = u.id.replaceAll("-", ""), opis = `${poId.get(u.nekretninaId)?.naziv ?? ""}, ${u.najmoprimac}`;
    dodaj({ vrsta: "najam-prijava", za: u.sklopljen, iznos: null, opis }, id, plusDana(u.sklopljen, 8), false);
    for (const p of u.promjene) dodaj({ vrsta: "najam-prijava", za: p.od, iznos: null, opis }, `${id}-${p.od.slice(2).replaceAll("-", "")}`, plusDana(p.od, 8), false);
  }
  for (const n of turizam) if (n.turizam!.odobreno < URED_PRIJAVLJUJE_OD) dodaj({ vrsta: "turizam-prijava", za: n.turizam!.odobreno, iznos: null, opis: n.naziv }, n.id, plusDana(n.turizam!.odobreno, 8), false);
  for (let g = Number(od.slice(0, 4)) - 1; g <= Number(doDana.slice(0, 4)); g++) {
    for (const m of mjeseciGodine(g)) {
      const iznosi = ugovori.map((u) => [najamninaZaMjesec(u, m), poId.get(u.nekretninaId)?.mojUdio ?? SVE] as const).filter(([i]) => i);
      if (iznosi.length) dodaj({ vrsta: "najam-porez", za: m, iznos: zajedno(iznosi.map(([i, udio]) => porezNaNajam(i, udio, g).porez)) }, m, krajMjeseca(m), true);
      const provizije = primici.filter((p) => p.vrsta === "provizija" && p.datum.startsWith(m));
      if (provizije.length) dodaj({ vrsta: "provizija-pdv", za: m, iznos: omjer(zbroj(provizije, (p) => p.iznos), PDV_NA_PROVIZIJU, SVE) }, m, krajMjeseca(iduciMjesec(m)), true);
    }
    const ove = turizam.filter((n) => vrijediU(n.turizam!, g)).map((n) => ({ t: n.turizam!, red: redTurizma(n, [], g) }));
    for (const q of [1, 2, 3, 4]) {
      const x = ove.filter(({ red }) => red.tromjesecja.includes(q));
      if (x.length) dodaj({ vrsta: "turizam-porez", za: `${g}-T${q}`, iznos: zajedno(x.map(({ red: { porez, tromjesecja: t } }) => { if (porez === null) return null; const rata = omjer(porez, 1, t.length); return q === t.at(-1) ? porez - rata * (t.length - 1) : rata; })) }, `${g}-T${q}`, iso(g, 3 * q, 0), true);
    }
    const rate = new Map<string, (Centi | null)[]>(), uRatu = (dan: string, iznos: Centi | null) => rate.set(dan, [...(rate.get(dan) ?? []), iznos]);
    for (const { t, red } of ove) {
      const prva = t.odobreno.startsWith(`${g}-`), dani = [`${g}-07-31`, `${g}-08-31`, `${g}-09-30`].slice(0, t.obroci ? 3 : 1).filter((d) => d >= t.odobreno);
      if (prva) uRatu(`${g}-12-31`, red.clanarina);
      const iznos = red.pristojba === null ? null : red.pristojba + (prva ? 0 : red.clanarina);
      dani.forEach((dan, i) => uRatu(dan, iznos === null ? null : i === dani.length - 1 ? iznos - omjer(iznos, 1, dani.length) * i : omjer(iznos, 1, dani.length)));
    }
    for (const [dan, iznosi] of rate) dodaj({ vrsta: "tz-pausal", za: `${g}`, iznos: zajedno(iznosi) }, dan.slice(0, 7), dan, false);
    if (ove.length) dodaj({ vrsta: "tz2", za: `${g}`, iznos: null }, `${g}`, `${g + 1}-01-15`, false);
  }
  return r.sort((a, b) => a.datum.localeCompare(b.datum) || a.kljuc.localeCompare(b.kljuc));
}

export function izracunajNajam(svi: Najam, godina: number): GodinaNajma {
  const upozorenja: string[] = [], ova = (d: string) => d.startsWith(`${godina}-`), primici = svi.primici.filter((p) => p.potvrdeno && ova(p.datum)), poId = new Map(svi.nekretnine.map((n) => [n.id, n]));
  const najam = svi.ugovori.filter((u) => u.potvrdeno).flatMap((u): RedNajma[] => {
    const n = poId.get(u.nekretninaId), mjeseci = mjeseciGodine(godina).map((m) => najamninaZaMjesec(u, m)).filter(Boolean), ugovoreno = zbroj(mjeseci, (x) => x), naplaceno = zbroj(primici.filter((p) => p.zaId === u.id), (p) => p.iznos);
    const p = mjeseci.map((x) => porezNaNajam(x, n?.mojUdio ?? SVE, godina));
    return mjeseci.length || naplaceno ? [{ ugovorId: u.id, nekretnina: n?.naziv ?? "", najmoprimac: u.najmoprimac, ugovoreno, naplaceno, primici: zbroj(p, (x) => x.primici), izdaci: zbroj(p, (x) => x.izdaci), dohodak: zbroj(p, (x) => x.dohodak), porez: zajedno(p.map((x) => x.porez)) }] : [];
  });
  const turisticke = svi.nekretnine.filter((n) => n.potvrdeno && n.turizam && (vrijediU(n.turizam, godina) || primici.some((p) => p.zaId === n.id))), turizam = turisticke.map((n) => redTurizma(n, primici, godina));

  const ceka = [...svi.nekretnine, ...svi.ugovori, ...svi.primici].filter((x) => !x.potvrdeno).length;
  if (ceka) upozorenja.push(`Potvrdu čeka još zapisa: ${ceka}. Nisu u izračunu.`);
  if (najam.length && STOPE_NAJMA[godina] === undefined) upozorenja.push(`Stopa poreza na najam za ${godina}. nije upisana u Aldo.`);
  for (const n of turisticke) {
    const t = n.turizam!, g = podaciGodine(t, godina), raspon = rasponPausala(godina, t.kategorija);
    if (g.pausal === undefined && raspon) upozorenja.push(`${n.naziv}: porez je izračunan po zakonskom iznosu od ${ispisi(raspon[2])} eura. Upišite iznos iz odluke općine ili grada.`);
    if (g.pausal === undefined && !raspon) upozorenja.push(`${n.naziv}: upišite iznos paušala za ${godina}. iz odluke općine ili grada.`);
    if (g.pausal !== undefined && raspon && (g.pausal < raspon[0] || g.pausal > raspon[1])) upozorenja.push(`${n.naziv}: paušal od ${ispisi(g.pausal)} eura izvan je raspona za ${godina}., od ${ispisi(raspon[0])} do ${ispisi(raspon[1])}. Provjerite ima li općina ili grad novu odluku.`);
    if (g.pristojba === undefined) upozorenja.push(`${n.naziv}: upišite turističku pristojbu po krevetu iz odluke županije.`);
    if (ova(t.odobreno) || (t.prestanak && ova(t.prestanak))) upozorenja.push(`${n.naziv}: odobrenje nije vrijedilo cijelu godinu. Porez je izračunan za cijela tromjesečja, a točan iznos piše u rješenju.`);
    if (primici.some((p) => p.zaId === n.id && p.vrsta === "gost" && (p.datum < t.odobreno || p.datum > (t.prestanak ?? "9999")))) upozorenja.push(`${n.naziv}: ima računa gostima izdanih izvan trajanja odobrenja.`);
  }
  for (const j of Object.keys(NAJVISE) as Jedinica[]) if (zbroj(turisticke.filter((n) => n.turizam!.jedinica === j && vrijediU(n.turizam!, godina)), (n) => podaciGodine(n.turizam!, godina).kreveti) > NAJVISE[j]) {
    if (j === "krevet") upozorenja.push("Paušalno se oporezuje najviše 20 kreveta. Iznad toga dohodak se utvrđuje prema poslovnim knjigama.");
    else upozorenja.push("Paušalno se oporezuje najviše 10 smještajnih jedinica. Iznad toga dohodak se utvrđuje prema poslovnim knjigama.");
  }
  const promet = zbroj(turizam, (t) => t.promet), ukupnoPrimici = zbroj(najam, (x) => x.primici);
  if (promet > PRAG_NAJMA) upozorenja.push(`Računi gostima prelaze ${ispisi(PRAG_NAJMA)} eura u godini. Paušal i oslobođenje od PDV-a tada prestaju.`);
  if (ukupnoPrimici > PRAG_NAJMA) upozorenja.push(`Najamnine prelaze ${ispisi(PRAG_NAJMA)} eura u godini. Dohodak se tada utvrđuje prema poslovnim knjigama, što Aldo za pojedinca ne računa.`);
  return {
    godina, najam, turizam, upozorenja, obveze: obvezeNajma(svi, `${godina}-01-01`, `${godina}-12-31`),
    ukupnoNajam: { primici: ukupnoPrimici, izdaci: zbroj(najam, (x) => x.izdaci), dohodak: zbroj(najam, (x) => x.dohodak), porez: zajedno(najam.map((x) => x.porez)) },
    ukupnoTurizam: { primici: promet, dohodak: zajedno(turizam.map((x) => x.dohodak)) ?? 0, porez: zajedno(turizam.map((x) => x.porez)) },
  };
}

export const ISTEK_PRIJE = 45;
export const istjece = (u: Ugovor, danas: string) => !!u.do && u.do >= danas && u.do <= plusDana(danas, ISTEK_PRIJE);
export const opisUgovora = (u: NoviUgovor) => `${u.najmoprimac}, ${ispisiDatum(u.od)}`;
