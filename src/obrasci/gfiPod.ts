import { readFileSync } from "node:fs";
import { AOP, imaMaticu, maticaIzvana, mjeseci, NEPLACENI, poslovao, type SifrePod, telefonPod, type UnosPod, vrstaSubjekta, znamenke } from "../gfiPod.ts";
import { type GodisnjiIzvjestaji, POZICIJE } from "../izvjestaji.ts";
import { Prekrsaj } from "../knjige.ts";
import type { Postavke } from "../racuni.ts";
import type { PregledRgfi, Svrha } from "../rgfi.ts";
import { NeispravanXls, procitajXls, upisiXls, type Vrijednost } from "../xls.ts";

type Listovi = ReturnType<typeof procitajXls>;
const LISTOVI = [["Bilanca", "G"], ["RDG", "G"], ["Dodatni", "H"]] as const;
let izvorna: { datoteka: Uint8Array; listovi: Listovi } | undefined;
const obrazac = () => (izvorna ??= (() => { const datoteka = new Uint8Array(readFileSync(new URL("./gfi-pod.xls", import.meta.url))); return { datoteka, listovi: procitajXls(datoteka) }; })());

let sifre: SifrePod | undefined;
export function sifrePod(): SifrePod {
  const c = obrazac().listovi.RefStr!, raspon = (od: number, do_: number) => Array.from({ length: do_ - od + 1 }, (_, i) => ({ id: String(c[`A${od + i}`] ?? ""), naziv: String(c[`B${od + i}`] ?? "").trim() })).filter((x) => x.id && x.naziv);
  return (sifre ??= { gradovi: raspon(179, 734), nkd: raspon(738, 1425).filter((x) => x.id !== "00000"), zemlje: raspon(1428, 1676) });
}

const cist = (x: unknown) => String(x ?? "").replace(/\s+/g, " ").trim();
function redci(l: Listovi): Map<number, { list: string; redak: number }> {
  return new Map(LISTOVI.flatMap(([list, stupac]) => Object.entries(l[list] ?? {}).flatMap(([o, x]) => { const [, s, r] = /^([A-Z]+)(\d+)$/.exec(o)!; return s === stupac && Number(r) >= 8 && typeof x === "number" ? [[x, { list, redak: Number(r) }] as const] : []; })));
}
function provjeriRaspored(l: Listovi): void {
  const nase = obrazac().listovi, isto = (list: string, o: string) => cist(l[list]?.[o]) === cist(nase[list]![o]);
  const polja = [...LISTOVI.flatMap(([list, s]) => Object.keys(nase[list]!).filter((o) => /^A\d+$/.test(o) || o.startsWith(s)).map((o) => [list, o] as const)), ...Object.keys(nase.RefStr!).filter((o) => Number(/\d+$/.exec(o)![0]) <= 176 && /^[A-O]\d/.test(o)).map((o) => ["RefStr", o] as const)];
  if (!polja.every(([list, o]) => isto(list, o))) throw new Prekrsaj("KN004", "Raspored u tom obrascu razlikuje se od onoga koji Aldo poznaje, pa ga ne može popuniti. Provjerite ima li nova verzija Alda");
}

const sifra = (x: string | null) => (x ? Number(x) : null);
const excelDatum = (d: string) => Math.round(Date.parse(d) / 86_400_000) + 25_569;
const VELICINA = { mikro: 1, mali: 2, srednji: 3, veliki: 4 } as const, VRSTA = { redovno: 10, skraceni: 10, stecaj: 20, likvidacija: 30 } as const, SVRHA = { statistika: 1, objava: 2, oboje: 3 } as const;

export function popuniGfiPod(g: GodisnjiIzvjestaji, t: Postavke, p: PregledRgfi, u: UnosPod, svrha: Svrha, noviji?: Uint8Array): Uint8Array {
  const nas = obrazac(), r = p.unos, statistika = svrha !== "objava", objava = svrha !== "statistika", da = (x: boolean) => (x ? "DA" : "NE");
  const ref: Record<string, Vrijednost> = {}, upisi = (o: string, x: Vrijednost | null | undefined) => { if (x !== null && x !== undefined && x !== "") ref[o] = x; };
  const prije = u.mjeseciPrije ?? 0, revidiran = objava && p.revizija, zivi = poslovao(g), odluke = objava && p.potrebno.includes("odluka-gfi"), kontakt = u.kontakt;
  upisi("C4", excelDatum(u.pocetak ?? `${p.godina}-01-01`)); upisi("F4", excelDatum(`${p.godina}-12-31`)); upisi("F12", p.godina);
  upisi("N6", da(zivi.tekuca)); upisi("N7", da(zivi.prethodna || !prije));
  upisi("C7", vrstaSubjekta(r.drustvo.pravniOblik)); upisi("C17", VRSTA[r.drustvo.stanje]); upisi("C19", SVRHA[svrha]); upisi("N19", u.standard);
  upisi("C21", "NE"); upisi("I21", da(revidiran)); upisi("C23", revidiran ? sifra(u.misljenje) : 1); if (revidiran) upisi("L21", znamenke(u.oibRevizora, 11));
  upisi("C27", t.oib); upisi("H27", znamenke(r.drustvo.mb, 8)); upisi("M27", znamenke(r.drustvo.mbs, 9));
  upisi("C29", t.naziv); upisi("C31", Number(t.postanskiBroj) || null); upisi("F31", t.mjesto); upisi("C33", t.adresa); upisi("C35", t.email); upisi("L35", telefonPod(t.telefon)); upisi("C37", u.web);
  upisi("C39", u.grad); upisi("C42", u.nkd); upisi("C44", sifra(u.autonomnost));
  if (imaMaticu(u)) upisi("M46", u.matica);
  if (maticaIzvana(u)) upisi("C46", u.zemljaMatice);
  upisi("C50", VELICINA[p.kategorija]); upisi("C52", sifra(u.vlasnistvo)); if (u.domaci !== null) { upisi("C54", u.domaci); upisi("F54", 100 - u.domaci); }
  upisi("C56", prije ? r.zaposlenihPrije : 0); upisi("F56", r.zaposlenih); upisi("C58", prije ? u.satiPrije : 0); upisi("F58", u.sati); upisi("C60", prije); upisi("F60", u.pocetak ? mjeseci(u.pocetak) : 12);
  upisi("I56", da(objava)); upisi("I62", da(revidiran)); upisi("I64", da(objava && p.potrebno.includes("godisnji"))); upisi("I66", da(odluke)); upisi("I68", da(odluke));
  upisi("B64", znamenke(u.servis.mb, 8)); upisi("B66", u.servis.naziv); upisi("C68", kontakt.osoba); upisi("C70", telefonPod(kontakt.telefon || t.telefon)); upisi("C72", kontakt.email || t.email); upisi("A75", r.zastupnik);

  const upis: Record<string, Record<string, Vrijednost>> = { RefStr: ref, Bilanca: {}, RDG: {}, Dodatni: {} }, mjesto = redci(nas.listovi);
  const broj = (aop: number, stupac: "I" | "J", x: number) => { const m = mjesto.get(aop)!; upis[m.list]![`${stupac}${m.redak}`] = x; };
  for (const z of POZICIJE) if (z.oznaka && !z.zbroj) {
    if (g.tekuca[z.id]) broj(AOP.get(z.id)!, "J", g.tekuca[z.id]! / 100);
    if (prije && g.prethodna[z.id]) broj(AOP.get(z.id)!, "I", g.prethodna[z.id]! / 100);
  }
  if (u.standard === "MSFI") { const x = "rdg:XIII"; if (g.tekuca[x]) broj(205, "J", g.tekuca[x]! / 100); if (prije && g.prethodna[x]) broj(205, "I", g.prethodna[x]! / 100); }
  if (statistika) for (const [stupac, d] of [["J", u.dodatni], ["I", prije ? u.dodatniPrije : {}]] as const) for (const [aop, x] of Object.entries(d)) if (x) broj(Number(aop), stupac, x / 100);
  if (statistika) { if (u.neplacenih) broj(NEPLACENI, "J", u.neplacenih); if (prije && u.neplacenihPrije) broj(NEPLACENI, "I", u.neplacenihPrije); }

  try {
    if (noviji) provjeriRaspored(procitajXls(noviji));
    return upisiXls(noviji ?? nas.datoteka, upis);
  } catch (e) {
    if (e instanceof NeispravanXls) throw new Prekrsaj("KN004", noviji ? "Datoteka nije Finin obrazac GFI-POD u obliku .xls" : e.message);
    throw e;
  }
}
