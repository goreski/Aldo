import type { Istek } from "./arhiv.ts";
import type { Centi, Knjige } from "./knjige.ts";
import type { Modul } from "./moduli.ts";
import { OBVEZE_NAJMA, type VrstaObveze, obvezeNajma } from "./najam.ts";
import { radniDan, razdobljaGodine, type RazdobljePdv } from "./pdv.ts";
import type { Postavke } from "./racuni.ts";
import { nacinPrijave, rokZaIzjavu, rokZaJoppd } from "./primici.ts";
import type { VrstaKlijenta } from "./ured.ts";

export const PROVJERENO_DO = 2027;

export const OBLICI = { dobit: "Porez na dobit", dohodak: "Porez na dohodak" } as const;
export type Oblik = keyof typeof OBLICI;

export const DODATNE = {
  eu: "Poslovanje s EU: ZP i PDV-S",
  predujam: "Mjesečni predujam poreza",
  turisticka: "Turistička članarina",
  hgk: "Članarina HGK",
  hok: "Komorski doprinos HOK",
  inozemni: "Dohodak iz inozemstva",
  olaksice: "Olakšice uz godišnji obračun poreza",
} as const;
export type Dodatna = keyof typeof DODATNE;

export interface PostavkeKalendara { oblik: Oblik; dodatne: Dodatna[] }

type Za = "mjesec" | "prosliMjesec" | "prosloTromjesecje" | "godina" | "proslaGodina";

interface Pravilo {
  naziv: string;
  izvor: string;
  adresa: string;
  vrste: VrstaKlijenta[];
  modul: Modul;
  oblik?: Oblik;
  dodatna?: Dodatna;
  samoPdv?: true;
  samoPotrosnja?: true;
  mjeseci?: number[];
  dan?: number;
  za: Za;
  pomice: boolean;
  ekran?: string;
}

const TVRTKA: VrstaKlijenta[] = ["tvrtka"], PRORACUNSKI: VrstaKlijenta[] = ["proracunski"], POJEDINAC: VrstaKlijenta[] = ["pojedinac"], SVI_S_KNJIGAMA: VrstaKlijenta[] = ["tvrtka", "proracunski"];
const NN = "https://narodne-novine.nn.hr/clanci/sluzbeni/", RRIF = "https://www.rrif.hr/", POREZNA = "https://porezna-uprava.gov.hr/hr/";
const PDV = { izvor: "Zakon o PDV-u, čl. 85. i 88. (NN 151/25)", adresa: `${NN}2025_12_151_2262.html` };
const POTROSNJA = { izvor: "Zakon o lokalnim porezima, čl. 23. (NN 115/16)", adresa: `${NN}2016_12_115_2524.html` };
const RACUNOVODSTVO = { izvor: "Zakon o računovodstvu (NN 85/24)", adresa: "https://www.zakon.hr/z/118/zakon-o-racunovodstvu" };
const FINA = { izvor: "Zakon o računovodstvu, čl. 47. i obavijest Fine", adresa: "https://www.fina.hr/novosti/fina-podsjeca-poduzetnike-na-obvezu-predaje-gfi-ja-do-30.-travnja-2026.-godine" };
const PRORACUN = { izvor: "Pravilnik o financijskom izvještavanju u proračunskom računovodstvu, čl. 24. (NN 37/22, 156/25)", adresa: `${NN}2025_12_156_2350.html` };
const DAVANJA = `${RRIF}XIII_ZAKONSKA_PLACANJA_-24453C.pdf`, OBRTNICI = `${RRIF}III_OBRTNICI_I_SLOBODNA_ZANIMANJA_-24443C.pdf`, JOPPD = `${RRIF}VI_IZVJESCIVANJE_O_ISPLACENIM_PRIMITCIMA_NA_OBRASC-24446C.pdf`;
const ZAKON_DOHODAK = "https://porezna-uprava.gov.hr/Propisi/Propis/zakon-o-porezu-na-dohodak-redakcijski-procisceni-tekst/3";
const CLANARINE = { izvor: "Zakon o članarinama u turističkim zajednicama, čl. 10.", adresa: "https://www.zakon.hr/z/341/Zakon-o-članarinama-u-turističkim-zajednicama" };
const DOH = { izvor: "Porezna uprava, rok za godišnju prijavu", adresa: `${POREZNA}rok-za-podnosenje-godisnje-prijave-poreza-na-dohodak-2-ozujka-2026/8369` };

export const PRAVILA = {
  "zp": { naziv: "ZP i PDV-S, ako je bilo prometa s EU", ...PDV, vrste: SVI_S_KNJIGAMA, modul: "porezi", samoPdv: true, dodatna: "eu", za: "prosliMjesec", pomice: true, ekran: "pdv" },
  "naplate": { naziv: "Prijava naplaćenih i odbijenih eRačuna", izvor: "Zakon o fiskalizaciji, čl. 52. i 53. (NN 89/25)", adresa: `${NN}full/2025_06_89_1233.html`, vrste: SVI_S_KNJIGAMA, modul: "fakturiranje", samoPdv: true, dan: 20, za: "prosliMjesec", pomice: false, ekran: "izlazni" },
  "potrosnja": { naziv: "Obrazac PP-MI-PO za porez na potrošnju", ...POTROSNJA, vrste: SVI_S_KNJIGAMA, modul: "fakturiranje", samoPotrosnja: true, dan: 20, za: "prosliMjesec", pomice: false, ekran: "potrosnja" },
  "potrosnja-uplata": { naziv: "Uplata poreza na potrošnju", ...POTROSNJA, vrste: SVI_S_KNJIGAMA, modul: "fakturiranje", samoPotrosnja: true, za: "prosliMjesec", pomice: false, ekran: "potrosnja" },
  "joppd-15": { naziv: "JOPPD za primitke koji se prijavljuju do 15.", izvor: "Pravilnik o porezu na dohodak, rokovi za JOPPD", adresa: JOPPD, vrste: SVI_S_KNJIGAMA, modul: "place", dan: 15, za: "prosliMjesec", pomice: true, ekran: "place" },

  "predujam-dobit": { naziv: "Predujam poreza na dobit", izvor: "Zakon o porezu na dobit, čl. 34.", adresa: DAVANJA, vrste: TVRTKA, modul: "financijsko", oblik: "dobit", dodatna: "predujam", za: "prosliMjesec", pomice: true, ekran: "porez-na-dobit" },
  "pd": { naziv: "Prijava poreza na dobit i uplata razlike", izvor: "Porezna uprava, rok za prijavu poreza na dobit", adresa: `${POREZNA}rok-za-predaju-prijave-poreza-na-dobit-30-travnja/8491`, vrste: TVRTKA, modul: "financijsko", oblik: "dobit", mjeseci: [4], za: "proslaGodina", pomice: true, ekran: "porez-na-dobit" },
  "gfi-statistika": { naziv: "Godišnji financijski izvještaj Fini, za statistiku", ...FINA, vrste: TVRTKA, modul: "financijsko", oblik: "dobit", mjeseci: [4], za: "proslaGodina", pomice: false, ekran: "rgfi" },
  "gfi-objava": { naziv: "Godišnji financijski izvještaj Fini, za javnu objavu", ...FINA, vrste: TVRTKA, modul: "financijsko", oblik: "dobit", mjeseci: [6], za: "proslaGodina", pomice: false, ekran: "rgfi" },
  "popis": { naziv: "Popis imovine i obveza", ...RACUNOVODSTVO, izvor: `${RACUNOVODSTVO.izvor}, čl. 14.`, vrste: TVRTKA, modul: "financijsko", oblik: "dobit", mjeseci: [12], za: "godina", pomice: false, ekran: "zakljucak" },
  "zakljucenje": { naziv: "Zaključenje poslovnih knjiga", ...RACUNOVODSTVO, izvor: `${RACUNOVODSTVO.izvor}, čl. 12.`, vrste: TVRTKA, modul: "financijsko", oblik: "dobit", mjeseci: [4], za: "proslaGodina", pomice: false, ekran: "zakljucak" },

  "predujam-dohodak": { naziv: "Predujam poreza na dohodak", izvor: "Zakon o porezu na dohodak, čl. 37.", adresa: OBRTNICI, vrste: TVRTKA, modul: "financijsko", oblik: "dohodak", dodatna: "predujam", za: "prosliMjesec", pomice: true },
  "doprinosi": { naziv: "Doprinosi obrtnika za vlastito osiguranje", izvor: "Zakon o doprinosima", adresa: OBRTNICI, vrste: TVRTKA, modul: "financijsko", oblik: "dohodak", dan: 15, za: "prosliMjesec", pomice: false },
  "doh": { naziv: "Godišnja prijava poreza na dohodak, DOH", ...DOH, vrste: TVRTKA, modul: "financijsko", oblik: "dohodak", mjeseci: [2], za: "proslaGodina", pomice: true },
  "hok": { naziv: "Komorski doprinos HOK", izvor: "Odluka o komorskom doprinosu, čl. 8. (NN 154/22)", adresa: `${NN}2022_12_154_2442.html`, vrste: TVRTKA, modul: "financijsko", dodatna: "hok", mjeseci: [2, 5, 8, 11], za: "godina", pomice: false },

  "tz": { naziv: "Predujam turističke članarine", ...CLANARINE, vrste: TVRTKA, modul: "financijsko", dodatna: "turisticka", za: "mjesec", pomice: false },
  "tz-dobit": { naziv: "Konačni obračun turističke članarine", ...CLANARINE, vrste: TVRTKA, modul: "financijsko", oblik: "dobit", dodatna: "turisticka", mjeseci: [4], za: "proslaGodina", pomice: false },
  "tz-dohodak": { naziv: "Konačni obračun turističke članarine", ...CLANARINE, vrste: TVRTKA, modul: "financijsko", oblik: "dohodak", dodatna: "turisticka", mjeseci: [2], za: "proslaGodina", pomice: false },
  "hgk": { naziv: "Članarina HGK", izvor: "Odluka o financiranju HGK, čl. 6. (NN 148/25)", adresa: `${NN}full/2025_12_148_2201.html`, vrste: TVRTKA, modul: "financijsko", dodatna: "hgk", za: "mjesec", pomice: false },

  "proracun-godisnji": { naziv: "Godišnji financijski izvještaj Ministarstvu financija", ...PRORACUN, vrste: PRORACUNSKI, modul: "financijsko", mjeseci: [1], za: "proslaGodina", pomice: true, ekran: "bilanca" },
  "proracun-tromjesecni": { naziv: "Financijski izvještaj Ministarstvu financija", ...PRORACUN, vrste: PRORACUNSKI, modul: "financijsko", mjeseci: [4, 7, 10], dan: 15, za: "prosloTromjesecje", pomice: false, ekran: "bilanca" },
  "proracun-objava": { naziv: "Objava godišnjeg izvještaja na svojoj stranici", izvor: "Pravilnik o financijskom izvještavanju u proračunskom računovodstvu, čl. 28. (NN 37/22)", adresa: `${NN}full/2022_03_37_443.html`, vrste: PRORACUNSKI, modul: "financijsko", mjeseci: [2], dan: 8, za: "proslaGodina", pomice: false, ekran: "bilanca" },
  "fiskalna": { naziv: "Izjava o fiskalnoj odgovornosti", izvor: "Uredba o Izjavi o fiskalnoj odgovornosti (NN 95/19)", adresa: "https://seminar.hr/izjava-o-fiskalnoj-odgovornosti-obveznici/", vrste: PRORACUNSKI, modul: "financijsko", mjeseci: [2], za: "proslaGodina", pomice: false },

  "joppd-kapitalni": { naziv: "JOPPD za kapitalne dobitke i uplata poreza", izvor: "Pravilnik o porezu na dohodak, rokovi za JOPPD", adresa: JOPPD, vrste: POJEDINAC, modul: "ulaganja", mjeseci: [2], za: "proslaGodina", pomice: true, ekran: "dobici" },
  "ino-doh": { naziv: "INO-DOH za dohodak iz inozemstva", izvor: "Porezna uprava, Obrazac INO-DOH", adresa: `${POREZNA}obrazac-ino-doh/4524`, vrste: POJEDINAC, modul: "dohodak", dodatna: "inozemni", mjeseci: [1], za: "proslaGodina", pomice: true, ekran: "godisnji-porez" },
  "ino-izjava": { naziv: "INO-IZJAVA za dohodak na koji je porez plaćen vani", izvor: "Zakon o porezu na dohodak, čl. 81. st. 3.", adresa: ZAKON_DOHODAK, vrste: POJEDINAC, modul: "ulaganja", mjeseci: [], za: "godina", pomice: false, ekran: "dividende" },
  "zpp-doh": { naziv: "ZPP-DOH za porezne olakšice", ...DOH, vrste: POJEDINAC, modul: "dohodak", dodatna: "olaksice", mjeseci: [2], za: "proslaGodina", pomice: true, ekran: "godisnji-porez" },
  "potvrda-poreza": { naziv: "Potvrda o porezu plaćenom u inozemstvu", izvor: "Pravilnik o porezu na dohodak, napomene uz Obrazac INO-DOH", adresa: `${POREZNA}obrazac-ino-doh/4524`, vrste: POJEDINAC, modul: "dohodak", dodatna: "inozemni", mjeseci: [11], za: "proslaGodina", pomice: false, ekran: "godisnji-porez" },
} satisfies Record<string, Pravilo>;
export type VrstaRoka = keyof typeof PRAVILA | VrstaObveze | "pdv" | "joppd" | "joppd-primici";
const SVA = Object.entries(PRAVILA) as [keyof typeof PRAVILA, Pravilo][];

export const OPISI = { ...PRAVILA, ...OBVEZE_NAJMA, pdv: { naziv: "Prijava i uplata PDV-a", ...PDV }, joppd: { naziv: "JOPPD za isplatu plaće", izvor: "Pravilnik o porezu na dohodak, rokovi za JOPPD", adresa: JOPPD }, "joppd-primici": { naziv: "JOPPD za dividende i kamate i uplata poreza", izvor: "Zakon o porezu na dohodak, čl. 81. st. 1.", adresa: ZAKON_DOHODAK } } as Record<VrstaRoka, Pick<Pravilo, "naziv" | "izvor" | "adresa">>;

export interface Rok {
  kljuc: string;
  vrsta: VrstaRoka;
  datum: string;
  propisan?: string;
  za: string;
  iznos?: Centi;
  opis?: string;
  put?: string;
  zakljucen?: true;
}

const iso = (g: number, m: number, d: number) => new Date(Date.UTC(g, m, d)).toISOString().slice(0, 10);
export const plusDana = (dan: string, n: number) => new Date(Date.parse(dan) + n * 86_400_000).toISOString().slice(0, 10);

export const moguceDodatne = (vrsta: VrstaKlijenta, oblik: Oblik): Dodatna[] =>
  (Object.keys(DODATNE) as Dodatna[]).filter((d) => SVA.some(([, p]) => p.dodatna === d && p.vrste.includes(vrsta) && (!p.oblik || p.oblik === oblik)));

export interface OKlijentu { vrsta: VrstaKlijenta; uSustavuPdv: boolean; potrosnja?: boolean; nedostupni: Modul[]; kalendar: PostavkeKalendara }

export function rokoviPravila(k: OKlijentu, od: string, doDatuma: string): Rok[] {
  const r: Rok[] = [];
  for (const [vrsta, p] of SVA) {
    if (!p.vrste.includes(k.vrsta) || k.nedostupni.includes(p.modul) || (p.samoPdv && !k.uSustavuPdv) || (p.samoPotrosnja && !k.potrosnja) || (p.oblik && p.oblik !== k.kalendar.oblik && k.vrsta === "tvrtka") || (p.dodatna && !k.kalendar.dodatne.includes(p.dodatna))) continue;
    for (let g = Number(od.slice(0, 4)), m = Number(od.slice(5, 7)) - 2; iso(g, m, 1) <= doDatuma; m++) {
      const [gg, mm] = iso(g, m, 1).split("-").map(Number) as [number, number];
      if (p.mjeseci && !p.mjeseci.includes(mm)) continue;
      const propisan = iso(gg, p.dan ? mm - 1 : mm, p.dan ?? 0), datum = p.pomice ? radniDan(propisan) : propisan;
      if (datum < od || datum > doDatuma) continue;
      const za = { mjesec: iso(gg, mm - 1, 1).slice(0, 7), prosliMjesec: iso(gg, mm - 2, 1).slice(0, 7), prosloTromjesecje: `${gg}-T${Math.floor((mm - 1) / 3)}`, godina: `${gg}`, proslaGodina: `${gg - 1}` }[p.za];
      r.push({ kljuc: `${vrsta}:${p.za === "godina" && p.mjeseci!.length > 1 ? propisan.slice(0, 7) : za}`, vrsta, datum, ...(datum === propisan ? {} : { propisan }), za, ...(p.ekran ? { put: p.ekran } : {}) });
    }
  }
  return r;
}

export async function rokoviPdv(knjige: Knjige, p: Pick<Postavke, "uSustavuPdv" | "razdobljePdv"> | null, prviDatum: string | null, od: string, doDatuma: string): Promise<(RazdobljePdv & { zakljucen: boolean })[]> {
  if (!p?.uSustavuPdv) return [];
  const godine = Array.from({ length: Number(doDatuma.slice(0, 4)) - Number(od.slice(0, 4)) + 2 }, (_, i) => Number(od.slice(0, 4)) - 1 + i);
  const razdoblja = godine.flatMap((g) => razdobljaGodine(g, p)).filter((r) => r.rok >= od && r.rok <= doDatuma && (!prviDatum || r.do >= prviDatum));
  return Promise.all(razdoblja.map(async (r) => ({ ...r, zakljucen: (await knjige.pdvPrijave(r.oznaka)).length > 0 })));
}

const rokJoppdNapojnice = (dan: string) => (/-12-(?!31)/.test(dan) ? `${dan.slice(0, 4)}-12-31` : radniDan(iso(Number(dan.slice(0, 4)), Number(dan.slice(5, 7)), 15)));

export async function rokoviJoppd(knjige: Knjige): Promise<{ isplata: string; rok: string }[]> {
  const place = (await knjige.place()).filter((x) => x.redovi && !x.storniran).map((x) => x.datumIsplate), isplate = (await knjige.isplate()).filter((x) => x.proknjizeno && !x.storniran).map((x) => x.podaci), odmah = new Set([...place, ...isplate.filter((p) => p.vrsta !== "napojnica").map((p) => p.datumIsplate)]);
  return [...new Set([...odmah, ...isplate.map((p) => p.datumIsplate)])].map((isplata) => ({ isplata, rok: odmah.has(isplata) ? radniDan(plusDana(isplata, 1)) : rokJoppdNapojnice(isplata) }));
}

async function rokoviPrimitaka(knjige: Knjige, od: string, doDatuma: string, vec: Rok[]): Promise<Rok[]> {
  const svi = (await knjige.primiciKapitala()).filter((p) => p.potvrdeno), u = (d: string) => d >= od && d <= doDatuma, r: Rok[] = [];
  for (const dan of new Set(svi.filter((p) => nacinPrijave(p) === "joppd").map((p) => p.datum))) if (u(rokZaJoppd(dan)))
    r.push({ kljuc: `joppd-primici:${dan}`, vrsta: "joppd-primici", datum: rokZaJoppd(dan), za: dan, put: `dividende/joppd:${dan}`, ...(svi.every((p) => p.datum !== dan || nacinPrijave(p) !== "joppd" || p.prijavljeno) ? { zakljucen: true as const } : {}) });
  const van = svi.filter((p) => nacinPrijave(p) === "inodoh").map((p) => p.datum);
  for (const g of new Set(van.map((d) => d.slice(0, 4)))) {
    const izjava = rokZaIzjavu(van.find((d) => d.startsWith(g))!), propisan = `${Number(g) + 1}-01-31`, rok = radniDan(propisan);
    if (u(izjava)) r.push({ kljuc: `ino-izjava:${g}`, vrsta: "ino-izjava", datum: izjava, za: g, put: "dividende" });
    if (u(rok) && !vec.some((x) => x.kljuc === `ino-doh:${g}`)) r.push({ kljuc: `ino-doh:${g}`, vrsta: "ino-doh", datum: rok, ...(rok === propisan ? {} : { propisan }), za: g, put: "dividende" });
  }
  return r;
}

const zapisPdv = (oznaka: string) => `pdv:${oznaka}`, zapisJoppd = (isplata: string) => `joppd:${isplata}`;
export const kljucRoka = { pdv: zapisPdv, joppd: zapisJoppd };

export async function rokovi(knjige: Knjige, k: Omit<OKlijentu, "uSustavuPdv" | "potrosnja">, od: string, doDatuma: string): Promise<Rok[]> {
  const ima = (m: Modul) => !k.nedostupni.includes(m), p = k.vrsta === "pojedinac" ? null : await knjige.postavke();
  const r = rokoviPravila({ ...k, uSustavuPdv: !!p?.uSustavuPdv, potrosnja: !!p?.porezNaPotrosnju }, od, doDatuma);
  if (ima("porezi")) for (const x of await rokoviPdv(knjige, p, (await knjige.stanje()).prviDatum, od, doDatuma)) {
    const propisan = iso(Number(x.do.slice(0, 4)), Number(x.do.slice(5, 7)) + 1, 0);
    r.push({ kljuc: zapisPdv(x.oznaka), vrsta: "pdv", datum: x.rok, ...(x.rok === propisan ? {} : { propisan }), za: x.oznaka, put: `pdv/${x.oznaka}`, ...(x.zakljucen ? { zakljucen: true as const } : {}) });
  }
  if (k.vrsta !== "pojedinac" && ima("place")) for (const x of await rokoviJoppd(knjige)) if (x.rok >= od && x.rok <= doDatuma) r.push({ kljuc: zapisJoppd(x.isplata), vrsta: "joppd", datum: x.rok, za: x.isplata, put: `place/joppd:${x.isplata}` });
  if (k.vrsta === "pojedinac" && ima("ulaganja")) r.push(...await rokoviPrimitaka(knjige, od, doDatuma, r));
  if (k.vrsta === "pojedinac" && ima("najam")) for (const { iznos, ...o } of obvezeNajma(await knjige.najam(), od, doDatuma)) r.push({ ...o, ...(iznos === null ? {} : { iznos }), put: "najam" });
  return r.sort((a, b) => a.datum.localeCompare(b.datum));
}

export interface Podsjetnik { id: string; datum: string; tekst: string; upisao: string }
export interface Obavljeno { kljuc: string; ime: string; kada: string }
export interface Kalendar { rokovi: Rok[]; podsjetnici: Podsjetnik[]; obavljeno: Obavljeno[]; postavke: PostavkeKalendara; isteci: Istek[]; zadane: boolean }

const EU = new Set("AT BE BG CY CZ DE DK EE EL ES FI FR GR HU IE IT LT LU LV MT NL PL PT RO SE SI SK".split(" "));
export async function postavkeKalendara(knjige: Knjige): Promise<{ postavke: PostavkeKalendara; zadane: boolean }> {
  const p = await knjige.postavkeKalendara();
  if (p) return { postavke: p, zadane: false };
  const eu = (await knjige.partneri()).some((x) => x.straniPorezniBroj && EU.has(x.straniPorezniBroj.slice(0, 2).toUpperCase()));
  return { postavke: { oblik: "dobit", dodatne: [...(eu ? ["eu" as const] : []), "predujam"] }, zadane: true };
}
