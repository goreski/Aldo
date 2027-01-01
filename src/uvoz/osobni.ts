import { dodajIzvodBudzeta, type ProcitanIzvod } from "../budzet.ts";
import type { NovaStavkaIzvoda } from "../izvodi.ts";
import { type Centi, type Knjige, Prekrsaj, type VrstaDokumenta } from "../knjige.ts";
import { ispravanIban } from "../provjere.ts";
import { procitajCamt } from "./izvod.ts";
import { type Celija, type List, Necitljivo, procitajTablicu } from "./tablica.ts";

export interface UlaznaDatoteka { naziv: string; vrsta: VrstaDokumenta; sadrzaj: Uint8Array }
export interface CitacIzvoda { naziv: string; prepoznaje: (d: UlaznaDatoteka) => boolean; procitaj: (d: UlaznaDatoteka) => Promise<ProcitanIzvod[]> }

export const CITACI: CitacIzvoda[] = [
  { naziv: "camt.053", prepoznaje: (d) => d.vrsta === "izvod", procitaj: async (d) => procitajCamt(d.sadrzaj).map(({ broj: _, ...i }) => i) },
  { naziv: "Tablica prometa", prepoznaje: (d) => d.vrsta === "tablica", procitaj: async (d) => [izTablice(await procitajTablicu(d.naziv, d.sadrzaj))] },
];

export async function procitajOsobniIzvod(d: UlaznaDatoteka): Promise<ProcitanIzvod[]> {
  const c = CITACI.find((x) => x.prepoznaje(d));
  if (!c) throw new Necitljivo("Čitaju se izvodi u formatu camt.053 (XML) i promet izvezen u .csv ili .xlsx. Izvod u PDF-u dajte Claudeu ili drugom spojenom agentu");
  return c.procitaj(d);
}

type Podatak = "datum" | "iznos" | "uplata" | "isplata" | "naknada" | "valuta" | "saldo" | "stanje" | "partner" | "iban" | "opis" | "poziv" | "referenca";
const STUPCI: Record<Podatak, RegExp[]> = {
  datum: [/^completed date/, /^datum (izvrsenja|knjizenja|transakcije|prometa)/, /^booking date/, /^datum$/, /^date$/, /^datum valute/, /^datum/],
  iznos: [/^amount/, /^iznos( transakcije| prometa)?( u eur| \(?eur\)?)?$/, /^iznos/],
  uplata: [/^(uplata|uplate|priljev|potrazuje|potrazni promet|u korist)/, /^credit/], isplata: [/^(isplata|isplate|odljev|duguje|dugovni promet|na teret)/, /^debit/],
  naknada: [/^fee$/], valuta: [/^(valuta|currency)( racuna)?$/, /^oznaka valute/], saldo: [/^balance/, /^(stanje|saldo)/], stanje: [/^state$/],
  partner: [/^(naziv )?(primatelj|platitelj|partner)/, /^(primatelj|platitelj)/, /^naziv/], iban: [/^(iban|racun) (primatelja|platitelja|partnera)/, /^(broj racuna|protu)/],
  opis: [/^(opis|description|svrha)/], poziv: [/^poziv na broj/], referenca: [/^(referenca|broj transakcije|reference)/],
};
const cisto = (c: Celija) => String(c ?? "").toLowerCase().replace(/đ/g, "d").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();

function nadjiStupce(red: Celija[]): Partial<Record<Podatak, number>> | null {
  const nazivi = red.map(cisto), s: Partial<Record<Podatak, number>> = {};
  for (const [p, uzorci] of Object.entries(STUPCI) as [Podatak, RegExp[]][]) for (const u of uzorci) {
    const i = nazivi.findIndex((n, j) => u.test(n) && !Object.values(s).includes(j));
    if (i >= 0) { s[p] = i; break; }
  }
  return s.datum !== undefined && (s.iznos !== undefined || (s.uplata !== undefined && s.isplata !== undefined)) ? s : null;
}

export function procitajDatumBanke(c: Celija): string | null {
  const t = String(c ?? "").trim(), iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(t), hr = /^(\d{1,2})[./-]\s?(\d{1,2})[./-]\s?(\d{4})/.exec(t);
  const d = iso ? `${iso[1]}-${iso[2]}-${iso[3]}` : hr ? `${hr[3]}-${hr[2]!.padStart(2, "0")}-${hr[1]!.padStart(2, "0")}` : null;
  return d && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d) ? d : null;
}
export function procitajIznosBanke(c: Celija): Centi | null {
  if (typeof c === "number") return Math.round(c * 100);
  const t = String(c ?? "").replace(/eur|€|\s|\u00a0/gi, "").replace(/[−–]/, "-");
  if (!t) return 0;
  const m = /^([+-]?)(\d[\d.,']*)$/.exec(t);
  if (!m) return null;
  const x = m[2]!.replaceAll("'", ""), i = Math.max(x.lastIndexOf("."), x.lastIndexOf(",")), iza = i < 0 ? 0 : x.length - i - 1, decimalni = i >= 0 && iza !== 3;
  if (decimalni && iza > 2 && !/^\d{2}0*$/.test(x.slice(i + 1))) return null;
  const cijeli = (decimalni ? x.slice(0, i) : x).replace(/[.,]/g, "") || "0", n = Number(cijeli) * 100 + (decimalni ? Number(x.slice(i + 1, i + 3).padEnd(2, "0")) : 0);
  return Number.isSafeInteger(n) ? (m[1] === "-" && n ? -n : n) : null;
}

const nadjiIban = (redovi: Celija[][]) => redovi.flat().flatMap((c) => String(c ?? "").replace(/\s/g, "").toUpperCase().match(/HR\d{19}/g) ?? []).find((i) => ispravanIban(i));

function izTablice(listovi: List[]): ProcitanIzvod {
  for (const { redovi } of listovi) for (let z = 0; z < Math.min(redovi.length, 40); z++) {
    const s = nadjiStupce(redovi[z]!);
    if (s) return procitajRedove(redovi.slice(z + 1), s, nadjiIban(redovi.slice(0, z)));
  }
  throw new Necitljivo("U tablici nisu prepoznati stupci s datumom i iznosom. Datoteku dajte Claudeu ili drugom spojenom agentu, koji je može pročitati");
}

function procitajRedove(redovi: Celija[][], s: Partial<Record<Podatak, number>>, iban?: string): ProcitanIzvod {
  const c = (r: Celija[], p: Podatak) => (s[p] === undefined ? null : r[s[p]] ?? null), tekst = (r: Celija[], p: Podatak, n: number) => String(c(r, p) ?? "").replace(/\s+/g, " ").trim().slice(0, n) || undefined;
  const stavke: (NovaStavkaIzvoda & { saldo: Centi | null })[] = [];
  for (const [i, r] of redovi.entries()) {
    if (s.stanje !== undefined && !/^(completed|izvrseno|zavrseno)$/.test(cisto(c(r, "stanje")))) continue;
    const datum = procitajDatumBanke(c(r, "datum"));
    if (!datum) continue;
    const valuta = cisto(c(r, "valuta")).toUpperCase();
    if (valuta && valuta !== "EUR" && valuta !== "978") throw new Necitljivo(`Izvod je u valuti ${valuta}. Zasad se čitaju samo izvodi u eurima`);
    const [a, u, v, n] = [procitajIznosBanke(c(r, "iznos")), procitajIznosBanke(c(r, "uplata")), procitajIznosBanke(c(r, "isplata")), procitajIznosBanke(c(r, "naknada"))];
    if (a === null || u === null || v === null || n === null) throw new Necitljivo(`Iznos u ${i + 1}. retku prometa nije čitljiv`);
    const iznos = (s.iznos !== undefined ? a : Math.abs(u) - Math.abs(v)) - Math.abs(n);
    if (iznos) stavke.push({ datum, iznos, partner: tekst(r, "partner", 200), iban: tekst(r, "iban", 40)?.replace(/\s/g, ""), poziv: tekst(r, "poziv", 50), opis: tekst(r, "opis", 500), referenca: tekst(r, "referenca", 100), saldo: s.saldo === undefined || c(r, "saldo") === null ? null : procitajIznosBanke(c(r, "saldo")) });
  }
  if (!stavke.length) throw new Necitljivo("U tablici nema nijedne izvršene transakcije");
  const dani = stavke.map((x) => x.datum).sort(), stanje = stanjeIzSalda(stavke) ?? stanjeIzSalda(stavke.toReversed());
  return { iban, od: dani[0]!, do: dani.at(-1)!, pocetno: stanje?.pocetno ?? null, zavrsno: stanje?.zavrsno ?? null, stavke: stavke.map(({ saldo: _, ...x }) => x) };
}

function stanjeIzSalda(x: { iznos: Centi; saldo: Centi | null }[]): { pocetno: Centi; zavrsno: Centi } | null {
  if (x.some((s, i) => s.saldo === null || (i > 0 && x[i - 1]!.saldo! + s.iznos !== s.saldo))) return null;
  return { pocetno: x[0]!.saldo! - x[0]!.iznos, zavrsno: x.at(-1)!.saldo! };
}

export interface IshodDatoteke { trebaRacun: boolean; dodano: number; vecPostoji: number; bezKategorije: number; mjesec: string }

export async function ucitajIzvodBudzeta(knjige: Knjige, korisnikId: string, dokumentId: string, uz: { racunId?: string; noviRacun?: string }): Promise<IshodDatoteke> {
  const d = (await knjige.dokumenti()).find((x) => x.id === dokumentId), s = d && await knjige.dokument(dokumentId);
  if (!d || !s) throw new Prekrsaj("KN007", "Dokument ne postoji");
  const izvodi = (await procitajOsobniIzvod({ naziv: d.naziv, vrsta: d.vrsta, sadrzaj: s.sadrzaj })).sort((a, b) => a.do.localeCompare(b.do));
  if (!izvodi.length) throw new Necitljivo("U datoteci nema izvoda");
  const ishod: IshodDatoteke = { trebaRacun: false, dodano: 0, vecPostoji: 0, bezKategorije: 0, mjesec: izvodi.at(-1)!.do.slice(0, 7) };
  const jedan = new Set(izvodi.map((i) => i.iban)).size === 1;
  let racunId = uz.racunId;
  for (const i of izvodi) {
    const x = await dodajIzvodBudzeta(knjige, korisnikId, i, { racunId: i.iban && !jedan ? undefined : racunId, noviRacun: uz.noviRacun, dokumentId });
    if (x.trebaRacun) return { ...ishod, trebaRacun: true };
    if (!i.iban) racunId = x.racunId!;
    ishod.dodano += x.dodano;
    ishod.vecPostoji += x.vecPostoji;
    ishod.bezKategorije += x.bezKategorije;
  }
  await knjige.oznaciDokument(dokumentId, { stanje: "spremljen", biljeska: "Izvod je u kućnom proračunu" });
  return ishod;
}
