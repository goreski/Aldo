import type { Centi } from "./knjige.ts";
import { Prekrsaj } from "./knjige.ts";
import { el, eura, imeIPrezime, metapodaci, niz } from "./eporezna.ts";
import { type Placa, type PostavkePlaca, PROPISI, type RedPlace, uMjesecu } from "./place.ts";
import { type Isplata, jeDobit, VRSTE_ISPLATA } from "./isplate.ts";
import type { PutniNalog } from "./putni.ts";
import type { Postavke } from "./racuni.ts";
import { zadnjiDan } from "./imovina.ts";
import { ispravanOib } from "./provjere.ts";
import { jePrebivaliste } from "./drzave.ts";
import { jeOpcina } from "./stopeDohotka.ts";

export const VRSTE_IZVJESCA = { 1: "Izvorno", 2: "Ispravak", 3: "Dopuna", 8: "Fizička osoba, primici bez isplatitelja u Hrvatskoj", 11: "Fizička osoba, kapitalni dobici" } as const;
export type VrstaIzvjesca = keyof typeof VRSTE_IZVJESCA;

export interface RedJoppd {
  rb: number;
  opcina: string;
  opcinaRada: string;
  oib: string;
  imePrezime: string;
  stjecatelj: string;
  primitak: string;
  nacinUmanjenja: number;
  mjesecOsiguranja: number;
  radnoVrijeme: number;
  sati: number;
  neodradeni: number;
  od: string;
  do: string;
  bruto: Centi;
  izvanPlace?: { izdatak: Centi; osnovica: Centi };
  mio1: Centi;
  mio2: Centi;
  zdravstveno: Centi;
  umanjenje: Centi;
  dohodak: Centi;
  odbitak: Centi;
  osnovicaPoreza: Centi;
  porez: Centi;
  sifraNeoporezivog: string;
  neoporezivi: Centi;
  nacinIsplate: number;
  isplaceno: Centi;
  osnovna?: Centi;
  prekovremeni?: number;
  bolovanje?: number;
}

const NOVI_OD = "2027-02-01";
export const naNovom = (datum: string, danas: string) => datum >= NOVI_OD || danas >= NOVI_OD;
export const polje17 = (j: Pick<Joppd, "novi">, r: RedJoppd): Centi => (r.izvanPlace ? 0 : j.novi ? r.osnovna ?? 0 : r.bruto);

export const polje12 = (r: RedJoppd): Centi => (r.izvanPlace ? r.izvanPlace.osnovica : r.bruto);

export interface Joppd {
  novi: boolean;
  oznaka: string;
  datum: string;
  vrsta: VrstaIzvjesca;
  osoba: number;
  redovi: RedJoppd[];
  ukupno: Record<"porez" | "mio1" | "mio2" | "zdravstveno" | "neoporezivi", Centi>;
}

export const oznakaIzvjesca = (datum: string) =>
  datum.slice(2, 4) + String((Date.parse(datum) - Date.parse(`${datum.slice(0, 4)}-01-01`)) / 86_400_000 + 1).padStart(3, "0");

function redovi(p: Placa, r: RedPlace): Omit<RedJoppd, "rb">[] {
  const x = r.radnik, d = uMjesecu(x, p.mjesec)!, pocinje = x.zaposlenOd >= `${p.mjesec}-01`, prestaje = !!x.zaposlenDo && x.zaposlenDo <= zadnjiDan(p.mjesec);
  if (r.bruto > PROPISI[p.mjesec.slice(0, 4)]!.najvisaOsnovica) throw new Prekrsaj("KN004", `Radnik ${x.sifra} ima plaću iznad najviše osnovice. JOPPD za tu isplatu izradite u ePoreznoj`);
  const osoba = { opcina: x.opcina, opcinaRada: x.opcinaRada, oib: x.oib, imePrezime: `${x.ime} ${x.prezime}`, nacinIsplate: x.iban ? 1 : 4 };
  const nista = { bruto: 0, mio1: 0, mio2: 0, zdravstveno: 0, umanjenje: 0, dohodak: 0, odbitak: 0, osnovicaPoreza: 0, porez: 0, sati: 0, neodradeni: 0 };
  const m = p.datumIsplate.slice(0, 7), poSifri = new Map<string, Centi>();
  for (const n of r.neoporezivo) poSifri.set(n.sifra, (poSifri.get(n.sifra) ?? 0) + n.iznos);
  return [
    {
      ...osoba, stjecatelj: r.bezZdravstvenog ? "0010" : "0001", primitak: "0001", nacinUmanjenja: !r.umanjenje ? 0 : x.kodDrugih ? 3 : 1, mjesecOsiguranja: pocinje && prestaje ? 4 : pocinje ? 1 : prestaje ? 2 : 3,
      radnoVrijeme: x.tjedniSati < 40 ? 2 : 1, od: d.od, do: d.do, sati: r.sati, neodradeni: r.neodradeni, bruto: r.bruto, mio1: r.mio1, mio2: r.mio2, zdravstveno: r.zdravstveno, umanjenje: r.umanjenje,
      dohodak: r.dohodak, odbitak: r.odbitak, osnovicaPoreza: r.osnovicaPoreza, porez: r.porez, sifraNeoporezivog: "0", neoporezivi: 0, isplaceno: r.neto,
      osnovna: r.osnovna ?? x.osnovna ?? x.bruto, prekovremeni: r.prekovremeni ?? 0, bolovanje: r.bolovanje ?? 0,
    },
    ...[...poSifri].map(([sifra, iznos]) => ({ ...osoba, ...nista, stjecatelj: "0000", primitak: "0000", nacinUmanjenja: 0, mjesecOsiguranja: 0, radnoVrijeme: 0, od: `${m}-01`, do: zadnjiDan(m), sifraNeoporezivog: sifra, neoporezivi: iznos, isplaceno: iznos })),
  ];
}

function putniRedovi(putni: PutniNalog[], datum: string): Omit<RedJoppd, "rb">[] {
  const m = datum.slice(0, 7), poRadniku = new Map<string, Omit<RedJoppd, "rb">>();
  for (const { proknjizeno: p, obracun, radnikId } of putni) if (p && obracun!.datumIsplate === datum && p.izracun.ukupnoNeoporezivo) {
    const x = p.radnik, iznos = p.izracun.ukupnoNeoporezivo + (poRadniku.get(radnikId)?.neoporezivi ?? 0);
    poRadniku.set(radnikId, {
      opcina: x.opcina, opcinaRada: x.opcinaRada, oib: x.oib, imePrezime: `${x.ime} ${x.prezime}`, stjecatelj: "0000", primitak: "0000", nacinUmanjenja: 0, mjesecOsiguranja: 0, radnoVrijeme: 0, sati: 0, neodradeni: 0, od: `${m}-01`, do: zadnjiDan(m),
      bruto: 0, mio1: 0, mio2: 0, zdravstveno: 0, umanjenje: 0, dohodak: 0, odbitak: 0, osnovicaPoreza: 0, porez: 0, sifraNeoporezivog: "17", neoporezivi: iznos, nacinIsplate: x.iban ? 1 : 4, isplaceno: iznos,
    });
  }
  return [...poRadniku.values()];
}

function redoviNapojnica(isplate: Isplata[], datum: string): Omit<RedJoppd, "rb">[] {
  const g = datum.slice(0, 4), m = datum.slice(0, 7), { stjecatelj, primitak } = VRSTE_ISPLATA.napojnica;
  const nista = { nacinUmanjenja: 0, mjesecOsiguranja: 0, radnoVrijeme: 0, sati: 0, neodradeni: 0, bruto: 0, mio1: 0, mio2: 0, zdravstveno: 0, umanjenje: 0, dohodak: 0, odbitak: 0, osnovicaPoreza: 0, porez: 0, sifraNeoporezivog: "0", neoporezivi: 0 };
  return isplate.filter((i) => i.proknjizeno && !i.storniran && i.podaci.vrsta === "napojnica" && i.podaci.datumIsplate === datum).flatMap(({ podaci: p, proknjizeno }) => proknjizeno!.flatMap(({ osoba: x, neoporezivo = 0, ...r }) => {
    const osoba = { ...nista, opcina: x.opcina, oib: x.oib, imePrezime: `${x.ime} ${x.prezime}` };
    return [
      ...(neoporezivo ? [{ ...osoba, opcinaRada: x.opcinaRada ?? "00000", stjecatelj: "0000", primitak: "0000", od: `${m}-01`, do: zadnjiDan(m), sifraNeoporezivog: "74", neoporezivi: neoporezivo, nacinIsplate: x.iban && !p.gotovina ? 1 : 4, isplaceno: neoporezivo }] : []),
      ...(r.dohodak ? [{ ...osoba, opcinaRada: "00000", stjecatelj, primitak, od: `${g}-01-01`, do: `${g}-12-31`, bruto: r.dohodak, izvanPlace: { izdatak: 0, osnovica: 0 }, dohodak: r.dohodak, osnovicaPoreza: r.dohodak, porez: r.porez, nacinIsplate: x.iban ? 1 : 4, isplaceno: r.dohodak - r.porez }] : []),
    ];
  }));
}

function redoviIsplata(isplate: Isplata[], datum: string): Omit<RedJoppd, "rb">[] {
  const g = datum.slice(0, 4);
  return isplate.filter((i) => i.proknjizeno && i.podaci.vrsta !== "napojnica" && !i.storniran && i.podaci.datumIsplate === datum).flatMap(({ podaci: p, proknjizeno }) => proknjizeno!.map(({ osoba: x, ...r }) => ({
    opcina: x.opcina, opcinaRada: "00000", oib: x.oib, imePrezime: `${x.ime} ${x.prezime}`, stjecatelj: VRSTE_ISPLATA[p.vrsta].stjecatelj, primitak: p.oznaka ?? VRSTE_ISPLATA[p.vrsta].primitak,
    nacinUmanjenja: 0, mjesecOsiguranja: 0, radnoVrijeme: 0, sati: 0, neodradeni: 0, od: `${g}-01-01`, do: `${g}-12-31`, bruto: r.bruto, izvanPlace: { izdatak: r.izdatak, osnovica: jeDobit(p.vrsta) ? 0 : r.osnovica },
    mio1: r.mio1, mio2: r.mio2, zdravstveno: r.zdravstveno, umanjenje: 0, dohodak: r.dohodak, odbitak: 0, osnovicaPoreza: r.dohodak, porez: r.porez, sifraNeoporezivog: "0", neoporezivi: 0, nacinIsplate: x.iban ? 1 : 4, isplaceno: r.neto,
  })));
}

export function sastaviJoppd(place: Placa[], putni: PutniNalog[], isplate: Isplata[], datum: string, vrsta: VrstaIzvjesca, danas = datum): Joppd {
  const r = [...place.filter((p) => p.redovi && !p.storniran && p.datumIsplate === datum).flatMap((p) => p.redovi!.flatMap((x) => redovi(p, x))), ...putniRedovi(putni, datum), ...redoviIsplata(isplate, datum), ...redoviNapojnica(isplate, datum)].map((x, i) => ({ rb: i + 1, ...x }));
  if (!r.length) throw new Prekrsaj("KN004", "Na taj dan nema proknjižene plaće, putnog naloga ni druge isplate");
  const u = (k: keyof Joppd["ukupno"]) => r.reduce((a, x) => a + x[k], 0);
  return { novi: naNovom(datum, danas), oznaka: oznakaIzvjesca(datum), datum, vrsta, osoba: new Set(r.map((x) => x.oib)).size, redovi: r, ukupno: { porez: u("porez"), mio1: u("mio1"), mio2: u("mio2"), zdravstveno: u("zdravstveno"), neoporezivi: u("neoporezivi") } };
}

export function upozorenjaJoppd(j: Joppd): string[] {
  const kod = (uvjet: (r: RedJoppd) => boolean) => j.redovi.filter(uvjet).map((r) => r.rb).join(", "), u: string[] = [];
  const dodaj = (redci: string, poruka: string) => { if (redci) u.push(`Redak ${redci}: ${poruka}`); };
  dodaj(kod((r) => !ispravanOib(r.oib)), "OIB nije ispravan");
  dodaj(kod((r) => !/^\d{5}$/.test(r.opcina)), "nema šifre općine prebivališta");
  dodaj(kod((r) => /^\d{5}$/.test(r.opcina) && !jePrebivaliste(r.opcina)), "šifre općine prebivališta nema u šifrarniku Porezne uprave");
  dodaj(kod((r) => r.opcinaRada !== "00000" && !jeOpcina(r.opcinaRada)), "šifre općine rada nema u šifrarniku Porezne uprave");
  dodaj(kod((r) => r.nacinIsplate === 4), "osoba nema IBAN, pa isplata ide pod oznakom gotovine");
  dodaj(kod((r) => j.novi && !r.izvanPlace && r.bruto > 0 && !r.osnovna), "na novom obrascu treba osnovna plaća, a nije upisana");
  return u;
}

const DULJINA = 1200;
const tekst = (t: string, n: number) => t.replace(/\s+/g, " ").trim().slice(0, n).padEnd(n);
const broj = (x: number | string, n: number) => {
  const t = String(x).replace("-", "");
  if (t.length > n) throw new Prekrsaj("KN004", `Podatak ${x} predug je za JOPPD`);
  return Number(x) < 0 ? `-${t.padStart(n - 1, "0")}` : t.padStart(n, "0");
};
const iznosi = (...c: Centi[]) => c.map((x) => broj(x, 15)).join("");
const nule = (n: number): Centi[] => Array(n).fill(0);
const slog = (polja: string, vrsta: number) => {
  if (polja.length > DULJINA - 1) throw new Error("Slog je predug");
  return `${polja.padEnd(DULJINA - 1)}${vrsta}\r\n`;
};

export interface Podnositelj { naziv: string; oib: string; oznaka: number; mjesto: string; ulica: string; kucniBroj: string; email: string }
export interface Izdanje { id: string; vrijeme: string; autor: string }

export function zbrojevi(j: Joppd) {
  const u = j.ukupno, od = (skupina: "10" | "11" | "4", k: "porez" | "mio1" | "mio2" | "zdravstveno") => j.redovi.reduce((a, r) => a + (r.stjecatelj.startsWith(skupina) ? r[k] : 0), 0);
  const kapital = od("10", "porez"), kamate = od("11", "porez"), drugi = od("4", "porez"), placa = u.porez - kapital - kamate - drugi, dijelom = (k: "mio1" | "mio2" | "zdravstveno") => ({ rad: u[k] - od("4", k), drugi: od("4", k) });
  const mio1 = dijelom("mio1"), mio2 = dijelom("mio2"), zdravstveno = dijelom("zdravstveno");
  return {
    predujam: [placa, placa, 0, kapital, 0, 0, drugi, kamate],
    mio1: [mio1.rad, mio1.drugi, ...nule(5)], mio2: [mio2.rad, mio2.drugi, ...nule(4)], zdravstveno: [zdravstveno.rad, 0, 0, 0, zdravstveno.drugi, ...nule(7)], zaposljavanje: nule(4), neoporezivi: u.neoporezivi,
  };
}

export function joppdXml(j: Joppd, p: Podnositelj, izdanje: Izdanje): string {
  const u = zbrojevi(j), [ime, prezime] = imeIPrezime(izdanje.autor), polja = (nazivi: string[], c: Centi[]) => nazivi.map((n, i) => el(n, eura(c[i]!))), redom = (c: Centi[]) => polja(c.map((_, i) => `P${i + 1}`), c);
  return `<?xml version="1.0" encoding="UTF-8"?>\n${el("ObrazacJOPPD", [
    metapodaci("Izvješće o primicima, porezu na dohodak i prirezu te doprinosima za obvezna osiguranja", "ObrazacJOPPD-v1-1", izdanje),
    el("StranaA", [
      el("DatumIzvjesca", j.datum), el("OznakaIzvjesca", j.oznaka), el("VrstaIzvjesca", String(j.vrsta)),
      el("PodnositeljIzvjesca", [el("Naziv", niz(p.naziv, "Naziv podnositelja")), el("Adresa", [el("Mjesto", niz(p.mjesto, "Mjesto")), el("Ulica", niz(p.ulica, "Ulica")), el("Broj", p.kucniBroj)]), el("Email", p.email), el("OIB", p.oib), el("Oznaka", String(p.oznaka))]),
      el("BrojOsoba", String(j.osoba)), el("BrojRedaka", String(j.redovi.length)), el("PredujamPoreza", polja(["P1", "P11", "P12", "P2", "P3", "P4", "P5", "P6"], u.predujam)),
      el("Doprinosi", [el("GeneracijskaSolidarnost", redom(u.mio1)), el("KapitaliziranaStednja", redom(u.mio2)), el("ZdravstvenoOsiguranje", redom(u.zdravstveno)), el("Zaposljavanje", redom(u.zaposljavanje))]),
      el("IsplaceniNeoporeziviPrimici", eura(u.neoporezivi)), el("KamataMO2", "0.00"), el("UkupniNeoporeziviPrimici", "0.00"), el("NaknadaZaposljavanjeInvalida", [el("P1", "0"), el("P2", "0.00")]),
      el("IzvjesceSastavio", [el("Ime", ime), el("Prezime", prezime)]),
    ]),
    el("StranaB", [el("Primatelji", j.redovi.map((r) => el("P", [
      ...([["1", r.rb], ["2", r.opcina], ["3", r.opcinaRada], ["4", r.oib], ["5", niz(r.imePrezime, "Ime i prezime")], ["61", r.stjecatelj], ["62", r.primitak], ["71", 0], ["72", r.nacinUmanjenja], ["8", r.mjesecOsiguranja], ["9", r.radnoVrijeme], ["10", r.sati], ["100", r.neodradeni], ["101", r.od], ["102", r.do]] as const).map(([n, v]) => el(`P${n}`, String(v))),
      ...polja(["P11", "P12", "P121", "P122", "P123", "P124", "P125", "P126", "P127", "P128", "P129"], [r.bruto, polje12(r), r.mio1, r.mio2, r.zdravstveno, ...nule(5), r.umanjenje]),
      ...polja(["P131", "P132", "P133", "P134", "P135", "P141", "P142"], [r.izvanPlace?.izdatak ?? 0, r.mio1 + r.mio2, r.dohodak, r.odbitak, r.osnovicaPoreza, r.porez, 0]),
      el("P151", r.sifraNeoporezivog), el("P152", eura(r.neoporezivi)), el("P161", String(r.nacinIsplate)), el("P162", eura(r.isplaceno)), el("P17", eura(polje17(j, r))), ...(j.novi ? [el("P18", String(r.prekovremeni ?? 0)), el("P19", String(r.bolovanje ?? 0))] : []),
    ])))]),
  ], ' verzijaSheme="1.1" xmlns="http://e-porezna.porezna-uprava.hr/sheme/zahtjevi/ObrazacJOPPD/v1-1"')}\n`;
}

export function joppdTekst(j: Joppd, tvrtka: Pick<Postavke, "naziv" | "oib">, p: Pick<PostavkePlaca, "podnositelj">, izdanje: Izdanje): string {
  if (j.novi) throw new Prekrsaj("KN004", "Za novi JOPPD još nema opisa tekstualnog zapisa. Preuzmite XML");
  const s = p.podnositelj, u = zbrojevi(j);
  if (u.predujam[7]) throw new Prekrsaj("KN004", "Tekstualni zapis nema polje za porez na kamate. Preuzmite XML");
  const obveznik = tekst(tvrtka.naziv, 100) + tekst(s.mjesto, 45) + tekst(s.ulica, 45) + tekst(s.kucniBroj, 10) + tekst(s.email, 50) + broj(tvrtka.oib, 11);
  return [
    slog(tekst("JOPPD", 10) + tekst(izdanje.autor, 50) + tekst(izdanje.vrijeme, 19) + "TXT" + "hr-HR" + tekst(izdanje.id, 36) + "ObrazacJOPPD-v1-1" + "1" + tekst("Ministarstvo Financija, Porezna uprava, Zagreb", 100), 0),
    slog(
      j.datum + j.oznaka + broj(j.vrsta, 2) + obveznik + broj(s.oznaka, 2) + obveznik + broj(j.osoba, 7) + broj(j.redovi.length, 10)
      + iznosi(...u.predujam.slice(0, 7))
      + iznosi(...u.mio1.slice(0, 6), ...u.mio2.slice(0, 5), ...u.zdravstveno.slice(0, 10), ...u.zaposljavanje.slice(0, 2))
      + iznosi(u.neoporezivi, ...nule(9))
      + broj(0, 7) + iznosi(0), 1),
    ...j.redovi.map((r) => slog(
      broj(r.rb, 10) + broj(r.opcina, 5) + broj(r.opcinaRada, 5) + broj(r.oib, 11) + tekst(r.imePrezime, 100) + r.stjecatelj + r.primitak
      + `0${r.nacinUmanjenja}${r.mjesecOsiguranja}${r.radnoVrijeme}` + broj(r.sati, 3) + r.od + r.do
      + iznosi(r.bruto, polje12(r), r.mio1, r.mio2, r.zdravstveno, ...nule(5), r.umanjenje)
      + iznosi(r.izvanPlace?.izdatak ?? 0, r.mio1 + r.mio2, r.dohodak, r.odbitak, r.osnovicaPoreza, r.porez, 0)
      + broj(r.sifraNeoporezivog, 3) + iznosi(r.neoporezivi) + broj(r.nacinIsplate, 1) + iznosi(r.isplaceno, polje17(j, r)) + broj(r.neodradeni, 3), 2)),
    slog(tekst(izdanje.id, 36) + broj(tvrtka.oib, 11), 9),
  ].join("");
}
