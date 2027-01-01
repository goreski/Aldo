import { ispisi, omjer } from "./iznos.ts";
import type { Centi, Knjige, NovaTemeljnica, Stavka } from "./knjige.ts";
import { Prekrsaj } from "./knjige.ts";
import { type StavkaUlaznog, Strane, trosakStavke } from "./racuni.ts";

export const SKUPINE = {
  gradevine: { naziv: "Građevine i veliki brodovi", stopa: 500 },
  auto: { naziv: "Osobni automobili", stopa: 2000 },
  stado: { naziv: "Osnovno stado", stopa: 2000 },
  oprema: { naziv: "Oprema, vozila, strojevi i nematerijalna imovina", stopa: 2500 },
  racunala: { naziv: "Računala, programi, mobiteli i mrežna oprema", stopa: 5000 },
  ostalo: { naziv: "Ostala imovina", stopa: 1000 },
  "bez-amortizacije": { naziv: "Zemljište, umjetnine i drugo što se ne amortizira", stopa: 0 },
} as const;
export type Skupina = keyof typeof SKUPINE;

export const PRAG: Centi = 66_500;
export const NAJVISE_ZA_AUTO: Centi = 5_400_000;

export interface PodaciSredstva {
  inventarniBroj: string;
  naziv: string;
  skupina: Skupina;
  datumNabave: string;
  datumUporabe?: string;
  nabavna: Centi;
  godisnjaStopa: number;
  konto: string;
  kontoIspravka?: string;
  kontoAmortizacije?: string;
  ranijeOtpisano?: Centi;
  ranijeDo?: string;
  racunId?: string;
  stavkaRacuna?: number;
  mjesto?: string;
  napomena?: string;
}

export const RAZLOZI = { prodaja: "Prodaja", rashod: "Rashod", darovanje: "Darovanje", manjak: "Manjak" } as const;
export type RazlogIzlaza = keyof typeof RAZLOZI;

export interface KnjizenjeSredstva {
  vrsta: "amortizacija" | "izlaz";
  datum: string;
  temeljnica: string;
  od: string | null;
  do: string;
  iznos: Centi;
  nepriznato: Centi;
  razlog?: RazlogIzlaza;
  napomena?: string;
}

export interface Sredstvo extends PodaciSredstva {
  id: string;
  potvrdeno: boolean;
  predlozio: string;
  knjizenja: KnjizenjeSredstva[];
}

export interface ObracunSredstva {
  sredstvoId: string;
  od: string | null;
  do: string;
  iznos: Centi;
  nepriznato: Centi;
}

export interface NovoKnjizenjeImovine {
  vrsta: "amortizacija" | "izlaz";
  mjesec: string;
  razlog?: RazlogIzlaza;
  napomena?: string;
  stavke: ObracunSredstva[];
  temeljnica: NovaTemeljnica;
}

export interface RedObracuna {
  vrsta: "amortizacija" | "izlaz";
  mjesec: string;
  datum: string;
  temeljnica: string;
  sredstava: number;
  iznos: Centi;
  nepriznato: Centi;
  storniran: boolean;
}

export interface StavkaNabave {
  racunId: string;
  oznaka: string;
  datum: string;
  partner: string;
  rb: number;
  stavka: StavkaUlaznog;
}

const odbij = (poruka: string): never => { throw new Prekrsaj("KN004", poruka); };
const uBroj = (m: string) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1;
const uMjesec = (n: number) => `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}`;
export const zadnjiDan = (m: string) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).toISOString().slice(0, 10);

export const izlaz = (s: Sredstvo) => s.knjizenja.find((k) => k.vrsta === "izlaz");
const otpisano = (s: Sredstvo, naDan = "9999-12-31") => (s.ranijeOtpisano ?? 0) + s.knjizenja.reduce((a, k) => a + (k.datum <= naDan ? k.iznos : 0), 0);
const obracunatoDo = (s: Sredstvo) => s.knjizenja.reduce<string | undefined>((a, k) => (k.od && (!a || k.do > a) ? k.do : a), s.ranijeDo);

function nepriznato(s: PodaciSredstva, iznos: Centi): Centi {
  const najvisa = 2 * SKUPINE[s.skupina].stopa;
  let priznato = iznos;
  if (s.godisnjaStopa > najvisa) priznato = omjer(priznato, najvisa, s.godisnjaStopa);
  if (s.skupina === "auto" && s.nabavna > NAJVISE_ZA_AUTO) priznato = omjer(priznato, NAJVISE_ZA_AUTO, s.nabavna);
  return iznos - priznato;
}

export function obracunaj(s: Sredstvo, mjesec: string): ObracunSredstva | null {
  if (!s.datumUporabe || !s.godisnjaStopa || izlaz(s)) return null;
  const prvi = uBroj(s.datumUporabe) + 1, zadnji = obracunatoDo(s), od = Math.max(prvi, zadnji ? uBroj(zadnji) + 1 : 0), ostatak = s.nabavna - otpisano(s);
  if (od > uBroj(mjesec) || ostatak <= 0) return null;
  const nakon = (mjeseci: number) => omjer(s.nabavna, s.godisnjaStopa * mjeseci, 120_000);
  const iznos = Math.min(ostatak, nakon(uBroj(mjesec) - prvi + 1) - nakon(od - prvi));
  return iznos ? { sredstvoId: s.id, od: uMjesec(od), do: mjesec, iznos, nepriznato: nepriznato(s, iznos) } : null;
}

export function provjeriSredstvo(s: PodaciSredstva, konta: Set<string>): void {
  const ime = `Sredstvo ${s.inventarniBroj}`;
  if (s.nabavna <= 0) odbij(`${ime}: nabavna vrijednost mora biti veća od nule`);
  if (s.datumUporabe && s.datumUporabe < s.datumNabave) odbij(`${ime}: početak uporabe ne može biti prije nabave`);
  if (s.skupina === "bez-amortizacije" && s.godisnjaStopa) odbij(`${ime}: ta se imovina ne amortizira, pa je stopa 0`);
  if (s.godisnjaStopa && !(s.kontoIspravka && s.kontoAmortizacije)) odbij(`${ime}: odaberite konto ispravka vrijednosti i konto amortizacije`);
  if (s.kontoIspravka && s.kontoIspravka === s.konto) odbij(`${ime}: ispravak vrijednosti vodi se na zasebnom kontu`);
  if (!!s.ranijeOtpisano !== !!s.ranijeDo) odbij(`${ime}: uz ranije otpisani iznos treba i zadnji obračunati mjesec`);
  if (s.ranijeDo && (!s.datumUporabe || s.ranijeDo <= s.datumUporabe.slice(0, 7))) odbij(`${ime}: ranija amortizacija mora biti nakon mjeseca početka uporabe`);
  if ((s.ranijeOtpisano ?? 0) > s.nabavna) odbij(`${ime}: otpisano je više od nabavne vrijednosti`);
  const nema = [s.konto, s.kontoIspravka, s.kontoAmortizacije].find((k) => k && !konta.has(k));
  if (nema) throw new Prekrsaj("KN007", `Konto ${nema} ne postoji`);
}

export interface RedAmortizacije extends ObracunSredstva {
  inventarniBroj: string;
  naziv: string;
  ostaje: Centi;
}

export async function pripremiAmortizaciju(knjige: Knjige, mjesec: string): Promise<{ mjesec: string; datum: string; redovi: RedAmortizacije[]; ukupno: Centi; nepriznato: Centi; nepotvrdeno: number }> {
  const sva = await knjige.sredstva(), redovi = sva.filter((s) => s.potvrdeno).flatMap((s): RedAmortizacije[] => {
    const o = obracunaj(s, mjesec);
    return o ? [{ ...o, inventarniBroj: s.inventarniBroj, naziv: s.naziv, ostaje: s.nabavna - otpisano(s) - o.iznos }] : [];
  });
  return {
    mjesec, datum: zadnjiDan(mjesec), redovi, ukupno: redovi.reduce((a, r) => a + r.iznos, 0), nepriznato: redovi.reduce((a, r) => a + r.nepriznato, 0),
    nepotvrdeno: sva.filter((s) => !s.potvrdeno).length,
  };
}

export async function proknjiziAmortizaciju(knjige: Knjige, osobaId: string, mjesec: string, ukupno: Centi): Promise<void> {
  const p = await pripremiAmortizaciju(knjige, mjesec);
  if (!p.redovi.length) odbij("Za taj mjesec nema što obračunati");
  if (p.ukupno !== ukupno) throw new Prekrsaj("KN009", "Obračun se u međuvremenu promijenio. Osvježite prikaz");
  const sredstva = new Map((await knjige.sredstva()).map((s) => [s.id, s])), strane = new Strane();
  for (const r of p.redovi) {
    const s = sredstva.get(r.sredstvoId)!;
    strane.duguje(s.kontoAmortizacije!, r.iznos);
    strane.potrazuje(s.kontoIspravka!, r.iznos);
  }
  await knjige.proknjiziImovinu({
    vrsta: "amortizacija", mjesec, stavke: p.redovi.map(({ sredstvoId, od, do: d, iznos, nepriznato }) => ({ sredstvoId, od, do: d, iznos, nepriznato })),
    temeljnica: { datum: p.datum, opis: `Amortizacija do ${mjesec.slice(5)}/${mjesec.slice(0, 4)}`, isprava: `Amortizacija ${mjesec}`, vrstaIsprave: "imovina", stavke: strane.stavke(), predlozioId: osobaId, odobrioId: osobaId },
  });
}

export interface NoviIzlaz {
  sredstvoId: string;
  datum: string;
  razlog: RazlogIzlaza;
  konto?: string;
  napomena?: string;
}

export async function pripremiIzlaz(knjige: Knjige, n: NoviIzlaz): Promise<{ obracun: ObracunSredstva | null; neotpisano: Centi; stavke: Stavka[]; sredstvo: Sredstvo }> {
  const s = (await knjige.sredstva()).find((x) => x.id === n.sredstvoId);
  if (!s) throw new Prekrsaj("KN007", "Sredstvo ne postoji");
  if (!s.potvrdeno) odbij("Prvo potvrdite sredstvo");
  if (izlaz(s)) odbij("Sredstvo više nije u uporabi");
  if (n.datum < s.datumNabave) odbij("Izlaz ne može biti prije nabave");
  const mjesec = n.datum.slice(0, 7), zadnji = obracunatoDo(s);
  if (zadnji && zadnji > mjesec) odbij(`Amortizacija je obračunata do ${zadnji.slice(5)}/${zadnji.slice(0, 4)}. Odaberite kasniji datum ili stornirajte obračun`);
  const obracun = obracunaj(s, mjesec), ispravak = otpisano(s) + (obracun?.iznos ?? 0), neotpisano = s.nabavna - ispravak, naziv = `${s.inventarniBroj} ${s.naziv}`.slice(0, 200), stavke: Stavka[] = [];
  if (obracun) stavke.push({ konto: s.kontoAmortizacije!, duguje: obracun.iznos, razlog: `Amortizacija do kraja mjeseca, ${naziv}` }, { konto: s.kontoIspravka!, potrazuje: obracun.iznos });
  if (ispravak) stavke.push({ konto: s.kontoIspravka!, duguje: ispravak, razlog: `Isknjiženje ispravka vrijednosti, ${naziv}` });
  if (neotpisano) stavke.push({ konto: n.konto ?? "", duguje: neotpisano, razlog: `Neotpisana vrijednost, ${naziv}` });
  stavke.push({ konto: s.konto, potrazuje: s.nabavna, razlog: `Isknjiženje nabavne vrijednosti, ${naziv}` });
  return { obracun, neotpisano, stavke, sredstvo: s };
}

export async function proknjiziIzlaz(knjige: Knjige, osobaId: string, n: NoviIzlaz): Promise<void> {
  const { obracun, neotpisano, stavke, sredstvo } = await pripremiIzlaz(knjige, n), mjesec = n.datum.slice(0, 7);
  if (neotpisano && !n.konto) odbij(`Odaberite konto za neotpisanu vrijednost od ${ispisi(neotpisano)}`);
  await knjige.proknjiziImovinu({
    vrsta: "izlaz", mjesec, razlog: n.razlog, napomena: n.napomena, stavke: [obracun ?? { sredstvoId: n.sredstvoId, od: null, do: mjesec, iznos: 0, nepriznato: 0 }],
    temeljnica: { datum: n.datum, opis: `${RAZLOZI[n.razlog]}: ${sredstvo.naziv}`.slice(0, 500), isprava: `Izlaz ${sredstvo.inventarniBroj}`, vrstaIsprave: "imovina", stavke, predlozioId: osobaId, odobrioId: osobaId },
  });
}

export interface RedRegistra extends Sredstvo {
  ispravak: Centi;
  sadasnja: Centi;
  isknjizeno: string | null;
}

export async function registar(knjige: Knjige, naDan: string): Promise<{ sredstva: RedRegistra[]; upozorenja: string[] }> {
  const sredstva = (await knjige.sredstva()).filter((s) => s.datumNabave <= naDan).map((s): RedRegistra => {
    const x = izlaz(s), isknjizeno = x && x.datum <= naDan ? x.datum : null, ispravak = otpisano(s, naDan);
    return { ...s, isknjizeno, ispravak: isknjizeno ? 0 : ispravak, sadasnja: isknjizeno ? 0 : s.nabavna - ispravak };
  });
  const uRegistru = new Strane(), konta = new Set<string>();
  for (const s of sredstva) if (s.potvrdeno) {
    for (const k of [s.konto, s.kontoIspravka]) if (k) konta.add(k);
    if (s.isknjizeno) {
      if (s.kontoIspravka) uRegistru.potrazuje(s.kontoIspravka, otpisano(s, naDan) - otpisano(s));
      continue;
    }
    uRegistru.duguje(s.konto, s.nabavna);
    if (s.kontoIspravka) uRegistru.potrazuje(s.kontoIspravka, s.ispravak);
  }
  const popis = new Map(uRegistru.salda()), knjiga = new Map((await knjige.brutoBilanca({ od: naDan, do: naDan })).map((k) => [k.konto, k.saldo]));
  const upozorenja = [...konta].sort().filter((k) => (popis.get(k) ?? 0) !== (knjiga.get(k) ?? 0))
    .map((k) => `Konto ${k}: u glavnoj knjizi je ${ispisi(knjiga.get(k) ?? 0)}, a u popisu imovine ${ispisi(popis.get(k) ?? 0)}.`);
  return { sredstva, upozorenja };
}

export interface Nabava {
  racunId: string;
  stavkaRacuna: number;
  oznaka: string;
  datum: string;
  partner: string;
  opis: string;
  konto: string;
  iznos: Centi;
}

export async function nabaveBezSredstva(knjige: Knjige): Promise<Nabava[]> {
  const upisano = new Map<string, Centi>(), k = (racunId: string, rb: number) => `${racunId}/${rb}`;
  for (const s of await knjige.sredstva()) if (s.racunId && s.stavkaRacuna) upisano.set(k(s.racunId, s.stavkaRacuna), (upisano.get(k(s.racunId, s.stavkaRacuna)) ?? 0) + s.nabavna);
  return (await knjige.stavkeNabave()).map((n) => ({
    racunId: n.racunId, stavkaRacuna: n.rb, oznaka: n.oznaka, datum: n.datum, partner: n.partner, opis: n.stavka.opis, konto: n.stavka.konto, iznos: trosakStavke(n.stavka).trosak - (upisano.get(k(n.racunId, n.rb)) ?? 0),
  })).filter((n) => n.iznos > 0);
}
