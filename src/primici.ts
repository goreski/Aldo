import { ispisiDatum } from "./datum.ts";
import { omjer } from "./iznos.ts";
import { type Joppd, naNovom, oznakaIzvjesca, type RedJoppd } from "./joppd.ts";
import { type Centi, Prekrsaj } from "./knjige.ts";
import { type OsobniPodaci, redakOsobe, STOPE_KAPITALNIH } from "./ulaganja.ts";

export const VRSTE_PRIMITAKA = {
  dividenda: { naziv: "Dividenda", stjecatelj: "1003", primitak: "1001" },
  kamata: { naziv: "Kamata na novac", stjecatelj: "1103", primitak: "1004" },
  pozajmica: { naziv: "Kamata od pozajmljivanja", stjecatelj: "1103", primitak: "1005" },
} as const;
export type VrstaPrimitka = keyof typeof VRSTE_PRIMITAKA;

export interface NoviPrimitak {
  datum: string;
  vrsta: VrstaPrimitka;
  oznaka?: string;
  naziv?: string;
  drzava?: string;
  valuta: string;
  primljeno: number;
  porezVan: number | null;
  tecaj: number;
  izuzeto?: boolean;
  referenca?: string;
  napomena?: string;
}
export interface Primitak extends NoviPrimitak {
  id: string;
  predlozio: string;
  potvrdeno: boolean;
  prijavljeno: string | null;
}

export const NACINI_PRIJAVE = { joppd: "JOPPD", inodoh: "INO-DOH", nepoznato: "Upišite porez plaćen vani", domaci: "Porez je obračunao isplatitelj", izuzeto: "Ne oporezuje se" } as const;
export type NacinPrijave = keyof typeof NACINI_PRIJAVE;

export const nacinPrijave = (p: NoviPrimitak): NacinPrijave => (p.izuzeto ? "izuzeto" : p.drzava === "HR" ? "domaci" : p.porezVan === null ? "nepoznato" : p.porezVan > 0 ? "inodoh" : "joppd");

const DANA_ZA_JOPPD = 30, DANA_ZA_IZJAVU = 8;
const plusDana = (dan: string, n: number) => new Date(Date.parse(dan) + n * 86_400_000).toISOString().slice(0, 10);
export const rokZaJoppd = (dan: string) => plusDana(dan, DANA_ZA_JOPPD);
export const rokZaIzjavu = (dan: string) => plusDana(dan, DANA_ZA_IZJAVU);

const odbij = (poruka: string): never => { throw new Prekrsaj("KN004", poruka); };
const uEure = (iznos: number, tecaj: number): Centi => omjer(iznos, 1_000_000, tecaj);
const zbroj = <T>(x: T[], f: (y: T) => number) => x.reduce((a, y) => a + f(y), 0);

export function provjeriPrimitak(p: NoviPrimitak, danas: string): void {
  if (p.datum > danas) odbij("Datum ne može biti u budućnosti");
  if (p.primljeno < 0 || (p.porezVan ?? 0) < 0) odbij("Iznosi ne mogu biti negativni");
  if (!(p.primljeno + (p.porezVan ?? 0))) odbij("Upišite iznos primitka");
  if (p.tecaj <= 0 || (p.valuta === "EUR" && p.tecaj !== 1_000_000)) odbij("Tečaj nije ispravan. Upišite koliko valute vrijedi 1 euro");
}

export interface RedakPrimitka extends Primitak {
  nacin: NacinPrijave;
  bruto: Centi;
  porezVanEur: Centi;
}
export interface DanPrimitaka { dan: string; bruto: Centi; porez: Centi | null; rok: string; prijavljeno: string | null }
export interface InoDohRedak { id: string; datum: string; vrsta: VrstaPrimitka; naziv: string; drzava: string | null; bruto: Centi; porezVan: Centi; priznato: Centi; razlika: Centi }
export interface GodinaPrimitaka {
  godina: number;
  primici: RedakPrimitka[];
  dani: DanPrimitaka[];
  inoDoh: { redci: InoDohRedak[]; bruto: Centi; porezVan: Centi; priznato: Centi; razlika: Centi; rokIzjave: string; rok: string } | null;
  dividende: Centi;
  kamate: Centi;
  porez: Centi | null;
  upozorenja: string[];
}

export const uRedak = (p: Primitak): RedakPrimitka => {
  const bruto = uEure(p.primljeno + (p.porezVan ?? 0), p.tecaj);
  return { ...p, nacin: nacinPrijave(p), bruto, porezVanEur: bruto - uEure(p.primljeno, p.tecaj) };
};

const porezNa = (osnovica: Centi, godina: number | string): Centi | null => { const s = STOPE_KAPITALNIH[godina]; return s === undefined ? null : omjer(osnovica, s, 10_000); };
function redciDana(dana: RedakPrimitka[], dan: string) {
  const poOznaci = new Map<string, Centi>();
  for (const p of dana) poOznaci.set(p.vrsta, (poOznaci.get(p.vrsta) ?? 0) + p.bruto);
  return [...poOznaci].map(([v, bruto]) => ({ ...VRSTE_PRIMITAKA[v as VrstaPrimitka], bruto, porez: porezNa(bruto, dan.slice(0, 4)) }));
}

export function primiciGodine(svi: Primitak[], godina: number): GodinaPrimitaka {
  const primici = svi.filter((p) => p.datum.startsWith(`${godina}-`)).sort((a, b) => a.datum.localeCompare(b.datum)).map(uRedak), vazi = primici.filter((p) => p.potvrdeno), upozorenja: string[] = [];
  const zaJoppd = vazi.filter((p) => p.nacin === "joppd"), van = vazi.filter((p) => p.nacin === "inodoh");
  const dani = [...new Set(zaJoppd.map((p) => p.datum))].map((dan): DanPrimitaka => {
    const d = zaJoppd.filter((p) => p.datum === dan), r = redciDana(d, dan);
    return { dan, bruto: zbroj(d, (p) => p.bruto), porez: r.some((x) => x.porez === null) ? null : zbroj(r, (x) => x.porez!), rok: rokZaJoppd(dan), prijavljeno: d.every((p) => p.prijavljeno) ? d[0]!.prijavljeno : null };
  });
  const redci = van.map((p): InoDohRedak => {
    const nas = porezNa(p.bruto, godina) ?? 0, priznato = Math.min(nas, p.porezVanEur);
    return { id: p.id, datum: p.datum, vrsta: p.vrsta, naziv: p.naziv ?? p.oznaka ?? VRSTE_PRIMITAKA[p.vrsta].naziv, drzava: p.drzava ?? null, bruto: p.bruto, porezVan: p.porezVanEur, priznato, razlika: nas - priznato };
  });
  const ceka = primici.length - vazi.length, nepoznato = vazi.filter((p) => p.nacin === "nepoznato").length, bezDrzave = redci.filter((r) => !r.drzava).length;
  if (ceka) upozorenja.push(`Potvrdu čeka još zapisa: ${ceka}. Nisu u izračunu.`);
  if (nepoznato) upozorenja.push(`Primitaka za koje se ne zna koliko je poreza plaćeno vani: ${nepoznato}. Upišite taj porez, ili nulu ako ga nije bilo.`);
  if (bezDrzave) upozorenja.push(`Za INO-DOH nedostaje država izvora. Primitaka bez nje: ${bezDrzave}.`);
  if (STOPE_KAPITALNIH[godina] === undefined && vazi.length) upozorenja.push(`Stopa poreza za ${godina}. nije upisana u Aldo`);
  const razlika = zbroj(redci, (r) => r.razlika);
  return {
    godina, primici, dani, upozorenja,
    inoDoh: redci.length ? { redci, bruto: zbroj(redci, (r) => r.bruto), porezVan: zbroj(redci, (r) => r.porezVan), priznato: zbroj(redci, (r) => r.priznato), razlika, rokIzjave: rokZaIzjavu(redci[0]!.datum), rok: `${godina + 1}-01-31` } : null,
    dividende: zbroj(vazi.filter((p) => p.vrsta === "dividenda"), (p) => p.bruto), kamate: zbroj(vazi.filter((p) => p.vrsta !== "dividenda"), (p) => p.bruto),
    porez: STOPE_KAPITALNIH[godina] === undefined ? null : zbroj(dani, (d) => d.porez ?? 0) + razlika,
  };
}

export function joppdPrimitaka(svi: Primitak[], dan: string, o: OsobniPodaci, danas: string): Joppd {
  const dana = svi.filter((p) => p.datum === dan).map(uRedak);
  if (dana.some((p) => !p.potvrdeno)) odbij("Prvo potvrdite sve primitke toga dana");
  if (dana.some((p) => p.nacin === "nepoznato")) odbij("Za neki primitak toga dana ne zna se koliko je poreza plaćeno vani. Upišite taj porez, ili nulu ako ga nije bilo");
  const za = dana.filter((p) => p.nacin === "joppd"), godina = Number(dan.slice(0, 4));
  if (!za.length) odbij(`Za ${ispisiDatum(dan)} nema primitaka za JOPPD`);
  const redovi = redciDana(za, dan).map((r, i): RedJoppd => {
    const porez = r.porez ?? odbij(`Stopa poreza za ${godina}. nije upisana u Aldo`);
    return { rb: i + 1, ...redakOsobe(o, godina), stjecatelj: r.stjecatelj, primitak: r.primitak, bruto: r.bruto, izvanPlace: { izdatak: 0, osnovica: 0 }, dohodak: r.bruto, osnovicaPoreza: r.bruto, porez, sifraNeoporezivog: "0", neoporezivi: 0, isplaceno: r.bruto - porez };
  });
  return { novi: naNovom(dan, danas), oznaka: oznakaIzvjesca(dan), datum: dan, vrsta: 8, osoba: 1, redovi, ukupno: { porez: zbroj(redovi, (r) => r.porez), mio1: 0, mio2: 0, zdravstveno: 0, neoporezivi: 0 } };
}
