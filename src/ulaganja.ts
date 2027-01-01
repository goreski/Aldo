import { ispisiDatum } from "./datum.ts";
import { omjer } from "./iznos.ts";
import type { Joppd, RedJoppd } from "./joppd.ts";
import { naNovom, oznakaIzvjesca } from "./joppd.ts";
import type { Centi } from "./knjige.ts";
import { Prekrsaj } from "./knjige.ts";
import { ispravanOib } from "./provjere.ts";

export const STOPE_KAPITALNIH: Record<string, number> = { 2024: 1200, 2025: 1200, 2026: 1200, 2027: 1200 };
export const OPOREZIVO_OD = "2016-01-01";
export const NAJMANJI_DOBITAK: Centi = 1670;

export const VRSTE_ULAGANJA = { kupnja: "Kupnja", prodaja: "Prodaja", podjela: "Podjela dionica", zamjena: "Zamjena", dobiveno: "Dobiveno" } as const;
export type VrstaUlaganja = keyof typeof VRSTE_ULAGANJA;

export interface NovoUlaganje {
  datum: string;
  vrsta: VrstaUlaganja;
  oznaka: string;
  naziv?: string;
  komada: number;
  valuta: string;
  uOznaka?: string;
  uKomada?: number;
  simbol?: string;
  kripto?: boolean;
  vrijeme?: string;
  iznos: number;
  trosak: number;
  tecaj: number;
  stecenoDana?: string;
  izuzeto?: boolean;
  referenca?: string;
  napomena?: string;
}
export interface Ulaganje extends NovoUlaganje {
  id: string;
  predlozio: string;
  potvrdeno: boolean;
}

export interface OsobniPodaci {
  ime: string;
  prezime: string;
  oib: string;
  opcina: string;
  ulica: string;
  kucniBroj: string;
  mjesto: string;
  email: string;
}

export const RAZLOZI_IZUZECA = { rok: "Držano dulje od dvije godine", prije: "Nabavljeno prije 2016.", izuzeto: "Izuzeto od poreza" } as const;

export interface DioProdaje {
  ulaganjeId: string;
  datum: string;
  oznaka: string;
  komada: number;
  stecenoDana: string;
  prihod: Centi;
  nabavna: Centi;
  dobitak: Centi;
  neoporezivo: keyof typeof RAZLOZI_IZUZECA | null;
}

export interface Polozaj {
  oznaka: string;
  naziv: string | null;
  komada: number;
  nabavna: Centi;
  oporezivoKomada: number;
  slobodnoOd: string | null;
  kripto: boolean;
  paketi: Paket[];
}
export interface Paket { stecenoDana: string; komada: number; nabavna: Centi; izuzeto: boolean }

export interface GodinaUlaganja {
  godina: number;
  prodaje: DioProdaje[];
  dobici: Centi;
  gubici: Centi;
  priznatiGubici: Centi;
  osnovica: Centi;
  porez: Centi | null;
  neoporezivo: Centi;
  polozaji: Polozaj[];
  upozorenja: string[];
}

const odbij = (poruka: string): never => { throw new Prekrsaj("KN004", poruka); };

export function provjeriUlaganje(u: NovoUlaganje, danas: string): void {
  if (u.vrsta === "podjela" ? !u.komada : u.komada <= 0) odbij("Upišite broj komada");
  if (u.datum > danas) odbij("Datum ne može biti u budućnosti");
  if (u.iznos < 0 || u.trosak < 0) odbij("Iznosi ne mogu biti negativni");
  const bezIznosa = u.vrsta === "podjela" || u.vrsta === "zamjena", nabava = u.vrsta === "kupnja" || u.vrsta === "dobiveno";
  if ((bezIznosa && (u.iznos || u.trosak)) || (!nabava && u.stecenoDana)) odbij("Taj podatak ide samo uz nabavu");
  if (u.vrsta === "zamjena" ? !u.uOznaka || !u.uKomada || u.uKomada < 0 || u.uOznaka === u.oznaka : u.uOznaka || u.uKomada) odbij("Za zamjenu upišite što je dobiveno i koliko");
  if (u.stecenoDana && u.stecenoDana > u.datum) odbij("Dan nabave ne može biti nakon dana stjecanja");
  if (u.tecaj <= 0 || (u.valuta === "EUR" && u.tecaj !== 1_000_000)) odbij("Tečaj nije ispravan. Upišite koliko valute vrijedi 1 euro");
}

export function dvijeGodine(datum: string): string {
  const g = `${Number(datum.slice(0, 4)) + 2}`;
  return datum.endsWith("-02-29") ? `${g}-02-28` : g + datum.slice(4);
}

const uEure = (iznos: number, tecaj: number): Centi => omjer(iznos, 1_000_000, tecaj);
const REDOSLIJED: Record<VrstaUlaganja, number> = { kupnja: 0, dobiveno: 0, podjela: 1, zamjena: 2, prodaja: 3 };

export function izracunajGodinu(sva: Ulaganje[], godina: number, naDan = `${godina}-12-31`): GodinaUlaganja {
  const kraj = `${godina}-12-31`, upozorenja: string[] = [], prodaje: DioProdaje[] = [];
  const paketi = new Map<string, Paket[]>(), nazivi = new Map<string, string>(), kripto = new Set<string>();
  const paketa = (oznaka: string) => paketi.get(oznaka) ?? paketi.set(oznaka, []).get(oznaka)!, poDanu = (a: Paket, b: Paket) => a.stecenoDana.localeCompare(b.stecenoDana);
  const redom = sva.filter((u) => u.potvrdeno && u.datum <= kraj).sort((a, b) => a.datum.localeCompare(b.datum) || REDOSLIJED[a.vrsta] - REDOSLIJED[b.vrsta] || (a.vrijeme ?? "").localeCompare(b.vrijeme ?? ""));
  for (const u of redom) {
    const p = paketa(u.oznaka);
    if (u.naziv) nazivi.set(u.oznaka, u.naziv);
    if (u.kripto) for (const o of [u.oznaka, u.uOznaka]) if (o) kripto.add(o);
    if (u.vrsta === "kupnja" || u.vrsta === "dobiveno") {
      p.push({ stecenoDana: u.stecenoDana ?? u.datum, komada: u.komada, nabavna: uEure(u.iznos + u.trosak, u.tecaj), izuzeto: !!u.izuzeto });
      p.sort(poDanu);
      continue;
    }
    const ima = p.reduce((a, x) => a + x.komada, 0);
    if (u.vrsta === "podjela") {
      if (!ima) { upozorenja.push(`${u.oznaka}: podjela dionica ${ispisiDatum(u.datum)}, a prije toga nema nabave.`); continue; }
      if (ima + u.komada <= 0) { upozorenja.push(`${u.oznaka}: spajanjem ${ispisiDatum(u.datum)} ne bi ostala nijedna dionica. Provjerite broj komada.`); continue; }
      let dosad = 0, dodano = 0;
      for (const x of p) {
        dosad += x.komada;
        const dio = omjer(u.komada, dosad, ima) - dodano;
        dodano += dio;
        x.komada += dio;
      }
      continue;
    }
    if (u.vrsta === "zamjena") {
      if (ima < u.komada) { upozorenja.push(`${u.oznaka}: zamijenjeno je više nego što je nabavljeno, ${ispisiDatum(u.datum)}. Zamjena nije u izračunu, pa dopišite nabavu.`); continue; }
      const novi = paketa(u.uOznaka!);
      let dano = 0, primljeno = 0;
      while (dano < u.komada) {
        const x = p[0]!, komada = Math.min(u.komada - dano, x.komada), nabavna = omjer(x.nabavna, komada, x.komada);
        dano += komada;
        const dio = omjer(u.uKomada!, dano, u.komada) - primljeno;
        primljeno += dio;
        x.komada -= komada;
        x.nabavna -= nabavna;
        if (!x.komada) p.shift();
        if (dio) novi.push({ stecenoDana: x.stecenoDana, komada: dio, nabavna, izuzeto: x.izuzeto });
        else if (novi.length) novi.at(-1)!.nabavna += nabavna;
      }
      novi.sort(poDanu);
      continue;
    }
    const prihod = uEure(u.iznos, u.tecaj) - uEure(u.trosak, u.tecaj);
    if (ima < u.komada) upozorenja.push(`${u.oznaka}: prodano je više nego što je nabavljeno, ${ispisiDatum(u.datum)}. Višak nije u izračunu, pa dopišite nabavu.`);
    let ostalo = Math.min(u.komada, ima), obradeno = 0, rasporedeno = 0;
    while (ostalo > 0) {
      const x = p[0]!, komada = Math.min(ostalo, x.komada), nabavna = omjer(x.nabavna, komada, x.komada);
      obradeno += komada;
      const dio = omjer(prihod, obradeno, u.komada) - rasporedeno;
      rasporedeno += dio;
      x.komada -= komada;
      x.nabavna -= nabavna;
      if (!x.komada) p.shift();
      ostalo -= komada;
      const neoporezivo = x.izuzeto || u.izuzeto ? "izuzeto" : x.stecenoDana < OPOREZIVO_OD ? "prije" : u.datum > dvijeGodine(x.stecenoDana) ? "rok" : null;
      if (u.datum.startsWith(`${godina}-`)) prodaje.push({ ulaganjeId: u.id, datum: u.datum, oznaka: u.oznaka, komada, stecenoDana: x.stecenoDana, prihod: dio, nabavna, dobitak: dio - nabavna, neoporezivo });
    }
  }
  const ceka = sva.filter((u) => !u.potvrdeno && u.datum <= kraj).length;
  if (ceka) upozorenja.push(`Potvrdu čeka još zapisa: ${ceka}. Nisu u izračunu.`);
  const zbroj = (f: (p: DioProdaje) => boolean) => prodaje.filter(f).reduce((a, p) => a + p.dobitak, 0);
  const dobici = zbroj((p) => !p.neoporezivo && p.dobitak > 0), gubici = -zbroj((p) => !p.neoporezivo && p.dobitak < 0) || 0, priznatiGubici = Math.min(dobici, gubici), osnovica = dobici - priznatiGubici, stopa = STOPE_KAPITALNIH[godina];
  return {
    godina, prodaje, dobici, gubici, priznatiGubici, osnovica, porez: stopa === undefined ? null : omjer(osnovica, stopa, 10_000), neoporezivo: Math.max(0, zbroj((p) => !!p.neoporezivo)), upozorenja,
    polozaji: [...paketi].filter(([, p]) => p.length).map(([oznaka, p]) => {
      const rok = p.filter((x) => !x.izuzeto && x.stecenoDana >= OPOREZIVO_OD && dvijeGodine(x.stecenoDana) >= naDan);
      return { oznaka, naziv: nazivi.get(oznaka) ?? null, komada: p.reduce((a, x) => a + x.komada, 0), nabavna: p.reduce((a, x) => a + x.nabavna, 0), oporezivoKomada: rok.reduce((a, x) => a + x.komada, 0), slobodnoOd: rok[0] ? dvijeGodine(rok[0].stecenoDana) : null, kripto: kripto.has(oznaka), paketi: p };
    }).sort((a, b) => a.oznaka.localeCompare(b.oznaka)),
  };
}

export function provjeriOsobu(o: OsobniPodaci): void {
  if (!ispravanOib(o.oib)) odbij("OIB nije ispravan");
}

export const redakOsobe = (o: OsobniPodaci, godina: number) => ({
  nacinUmanjenja: 0, mjesecOsiguranja: 0, radnoVrijeme: 0, sati: 0, neodradeni: 0, mio1: 0, mio2: 0, zdravstveno: 0, umanjenje: 0, odbitak: 0,
  opcina: o.opcina, opcinaRada: "00000", oib: o.oib, imePrezime: `${o.ime} ${o.prezime}`, od: `${godina}-01-01`, do: `${godina}-12-31`, nacinIsplate: 1,
});

export function joppdKapitalnih(g: GodinaUlaganja, o: OsobniPodaci, danas: string): Joppd {
  if (g.porez === null) return odbij(`Stopa poreza za ${g.godina}. nije upisana u Aldo`);
  if (`${g.godina}` >= danas.slice(0, 4)) odbij("Izvješće se sastavlja kad godina završi");
  if (g.upozorenja.length) odbij("Prvo riješite upozorenja u izračunu");
  if (!g.osnovica && !g.neoporezivo) odbij("Nema dobitka za prijavu");
  const datum = `${g.godina}-12-31`, osoba = redakOsobe(o, g.godina);
  const redovi: Omit<RedJoppd, "rb">[] = [];
  if (g.osnovica) redovi.push({ ...osoba, stjecatelj: "1001", primitak: "1006", bruto: g.dobici, izvanPlace: { izdatak: g.priznatiGubici, osnovica: 0 }, dohodak: g.osnovica, osnovicaPoreza: g.osnovica, porez: g.porez, sifraNeoporezivog: "0", neoporezivi: 0, isplaceno: g.osnovica - g.porez });
  if (g.neoporezivo) redovi.push({ ...osoba, stjecatelj: "0000", primitak: "0000", bruto: 0, dohodak: 0, osnovicaPoreza: 0, porez: 0, sifraNeoporezivog: "02", neoporezivi: g.neoporezivo, isplaceno: g.neoporezivo });
  return { novi: naNovom(datum, danas), oznaka: oznakaIzvjesca(datum), datum, vrsta: 11, osoba: 1, redovi: redovi.map((r, i) => ({ rb: i + 1, ...r })), ukupno: { porez: g.porez, mio1: 0, mio2: 0, zdravstveno: 0, neoporezivi: g.neoporezivo } };
}
