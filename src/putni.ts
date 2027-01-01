import { ZADANA_PUTNIH, zadanaKonta } from "./zadanaKonta.ts";
import { ispisi, omjer } from "./iznos.ts";
import type { Centi, Knjige, NovaTemeljnica } from "./knjige.ts";
import { Prekrsaj } from "./knjige.ts";
import type { PodaciRadnika } from "./place.ts";
import { Strane } from "./racuni.ts";

export const NAJVISA_DNEVNICA: Centi = 3_000;
export const NAJVISE_PO_KILOMETRU: Centi = 50;
const PRVA_GODINA = 2024;
const NAJDULJE_SATI = 30 * 24;

const eur = (iznos: number, ...d: string[]) => d.map((n) => [n, { iznos: iznos * 100, valuta: "EUR" }] as const);
const usd = (iznos: number, ...d: string[]) => d.map((n) => [n, { iznos: iznos * 100, valuta: "USD" }] as const);
export const DRUGA_DRZAVA = "Druga država";
export const INOZEMNE: Record<string, { iznos: Centi; valuta: "EUR" | "USD" }> = Object.fromEntries([
  ...eur(90, "Andora", "Austrija", "Belgija", "Danska", "Finska", "Francuska", "Irska", "Island", "Luksemburg", "Malta", "Nizozemska", "Norveška", "Njemačka", "San Marino", "Švedska", "Švicarska"),
  ...eur(80, "Cipar", "Češka", "Estonija", "Italija", "Lihtenštajn", "Litva", "Monako", "Slovenija", "Španjolska", "Ujedinjena Kraljevina", "Vatikan"),
  ...eur(70, "Bugarska", "Grčka", "Latvija", "Mađarska", "Poljska", "Portugal", "Rumunjska", "Slovačka", "Turska", "Ukrajina"),
  ...eur(50, "Albanija", "Armenija", "Bjelarus", "Bosna i Hercegovina", "Crna Gora", "Gruzija", "Moldova", "Sjeverna Makedonija", "Srbija"),
  ...eur(45, "Kosovo"),
  ...usd(100, "Australija", "Hong Kong", "Kanada", "Katar", "Saudijska Arabija", "Singapur", "Sjedinjene Američke Države", "Ujedinjeni Arapski Emirati"),
  ...usd(85, "Izrael", "Japan", "Koreja", "Kuvajt", "Novi Zeland"),
  ...usd(75, "Kazahstan", "Malezija", "Panama", "Rusija"),
  ...usd(60, "Irak", "Iran"),
  ...usd(55, "Argentina", "Azerbajdžan", "Brazil", "Čile", "Egipat", "Južna Afrika", "Kina", "Kolumbija", "Libija", "Meksiko", "Peru", "Tajland", "Turkmenistan"),
  ...usd(50, DRUGA_DRZAVA),
]);

export const VOZILA = { javni: "Javni prijevoz", sluzbeni: "Službeni automobil", privatni: "Privatni automobil", suputnik: "Suputnik u vozilu" } as const;
export type Vozilo = keyof typeof VOZILA;
export const TROSKOVI_PUTA = { prijevoz: "Prijevoz", nocenje: "Noćenje", ostalo: "Ostali troškovi puta" } as const;
export type VrstaTroska = keyof typeof TROSKOVI_PUTA;

export interface PodaciNaloga {
  datum: string;
  odrediste: string;
  svrha: string;
  od: string;
  do: string;
  vozilo: Vozilo;
  automobil?: string;
  predujam: Centi;
  napomena?: string;
}

export interface TrosakPuta {
  vrsta: VrstaTroska;
  opis: string;
  iznos: Centi;
  platio: "radnik" | "tvrtka";
}

export interface ObracunPuta {
  datum: string;
  datumIsplate: string;
  polazak: string;
  povratak: string;
  drzave: { drzava: string; od: string }[];
  granica?: string;
  tecajUsd?: number;
  udaljeno: boolean;
  obroci: number[];
  automobil?: { brojiloOd: number; brojiloDo: number; kilometara: number; relacija: string };
  troskovi: TrosakPuta[];
  predujam: Centi;
  izvjesce: string;
}

export interface KontaPutnih { dnevnice: string; kilometri: string; prijevoz: string; nocenje: string; ostalo: string; obveza: string; predujam: string }
export const NAZIVI_KONTA_PUTNIH: Record<keyof KontaPutnih, string> = {
  dnevnice: "Trošak dnevnica", kilometri: "Trošak privatnog automobila", prijevoz: "Trošak prijevoza na putu", nocenje: "Trošak noćenja", ostalo: "Drugi troškovi puta", obveza: "Obveza prema radniku za put", predujam: "Dani predujmovi za put",
};
export interface PostavkePutnih {
  konta: KontaPutnih;
  dnevnica: Centi;
  kilometar: Centi;
}
export const POCETNE = { dnevnica: NAJVISA_DNEVNICA, kilometar: NAJVISE_PO_KILOMETRU };

export interface RedDnevnice {
  drzava: string | null;
  pola: boolean;
  osnovica: Centi;
  obroka: number;
  iznos: Centi;
}
export interface IzracunPuta {
  sati: number;
  satiInozemstva: number;
  dnevnice: RedDnevnice[];
  ukupnoDnevnice: Centi;
  ukupnoKilometri: Centi;
  ukupnoTroskovi: Centi;
  ukupnoNeoporezivo: Centi;
  trosak: Centi;
  zaIsplatu: Centi;
  upozorenja: string[];
}

export interface PutniNalog {
  id: string;
  oznaka: string | null;
  verzija: number;
  radnikId: string;
  nalog: PodaciNaloga;
  obracun: ObracunPuta | null;
  predlozio: string;
  odAgenta: boolean;
  obracunOdAgenta: boolean;
  izdao: string | null;
  proknjizeno: { izracun: IzracunPuta; radnik: PodaciRadnika } | null;
  temeljnica: string | null;
  ponisten: string | null;
}

const odbij = (poruka: string): never => { throw new Prekrsaj("KN004", poruka); };
const zbroji = <T>(r: T[], f: (x: T) => number) => r.reduce((a, x) => a + f(x), 0);
const minuta = (t: string) => Date.parse(`${t}Z`) / 60_000;
const DAN = 24 * 60;

const polovica = (minuta: number) => 2 * Math.floor(minuta / DAN) + (minuta % DAN > 12 * 60 ? 2 : minuta % DAN > 8 * 60 ? 1 : 0);

function boravci(o: ObracunPuta): { drzava: string; od: number; do: number }[] {
  const svi = o.drzave.map((d, i) => ({ drzava: d.drzava, od: minuta(d.od), do: minuta(o.drzave[i + 1]?.od ?? o.granica!) })), dulji: typeof svi = [];
  let od: number | null = null;
  for (const b of svi) {
    od ??= b.od;
    if (b.do - b.od > 12 * 60) { dulji.push({ ...b, od }); od = null; }
  }
  const kraj = svi.at(-1)!.do;
  if (!dulji.length) return [{ drzava: svi.reduce((a, b) => (b.do - b.od > a.do - a.od ? b : a)).drzava, od: svi[0]!.od, do: kraj }];
  dulji.at(-1)!.do = kraj;
  return dulji;
}

export function izracunajPut(o: ObracunPuta, vozilo: Vozilo, p: Pick<PostavkePutnih, "dnevnica" | "kilometar"> = POCETNE): IzracunPuta {
  const [polazak, povratak] = [minuta(o.polazak), minuta(o.povratak)], upozorenja: string[] = [];
  if (Number(o.polazak.slice(0, 4)) < PRVA_GODINA) odbij(`Aldo nema iznose dnevnica za putovanja prije ${PRVA_GODINA}. godine`);
  if (povratak <= polazak) odbij("Povratak mora biti nakon polaska");
  if (o.datum < o.povratak.slice(0, 10)) odbij("Obračun ne može biti prije povratka");
  let satiInozemstva = 0;
  const dnevnice: RedDnevnice[] = [], dodaj = (drzava: string | null, pola: boolean, osnovica: Centi) => {
    const obroka = o.obroci[dnevnice.length] ?? 0;
    dnevnice.push({ drzava, pola, osnovica, obroka, iznos: omjer(osnovica, 10 - 3 * obroka, pola ? 20 : 10) });
  };
  if (o.drzave.length) {
    const granice = [o.polazak, ...o.drzave.map((d) => d.od), o.granica ?? odbij("Upišite kad je radnik prešao hrvatsku granicu u povratku"), o.povratak].map(minuta);
    if (granice.some((t, i) => i && t < granice[i - 1]!)) odbij("Prelasci granice moraju biti redom, između polaska i povratka");
    if (minuta(o.granica!) <= minuta(o.drzave.at(-1)!.od)) odbij("Prelasci granice moraju biti redom, između polaska i povratka");
  }
  if (o.udaljeno) {
    let inozemnih = 0;
    if (o.drzave.length) {
      const pocetak = minuta(o.drzave[0]!.od), kraj = minuta(o.granica!), b = boravci(o);
      satiInozemstva = (kraj - pocetak) / 60;
      inozemnih = polovica(kraj - pocetak);
      for (let i = 0; i < inozemnih; i += 2) {
        const od = pocetak + (i / 2) * DAN, d = Math.min(od + DAN, kraj), preklop = (x: { od: number; do: number }) => Math.min(d, x.do) - Math.max(od, x.od), drzava = b.reduce((a, x) => (preklop(x) > preklop(a) ? x : a)).drzava;
        const s = INOZEMNE[drzava] ?? odbij(`${drzava} nije na popisu inozemnih dnevnica`);
        if (s.valuta === "USD" && !o.tecajUsd) odbij("Dnevnica za tu državu propisana je u dolarima. Upišite tečaj");
        dodaj(drzava, inozemnih - i === 1, s.valuta === "USD" ? omjer(s.iznos, 10_000, o.tecajUsd!) : s.iznos);
      }
      if (b.length > 1) upozorenja.push("Put je kroz više država. Provjerite kojoj državi pripada koja dnevnica.");
    }
    const domacih = Math.max(0, polovica(povratak - polazak) - inozemnih);
    for (let i = 0; i < domacih; i += 2) dodaj(null, domacih - i === 1, p.dnevnica);
    if ((povratak - polazak) / 60 > NAJDULJE_SATI) upozorenja.push("Put traje dulje od 30 dana neprekidno. Dnevnice nakon toga nisu neoporezive.");
  }
  const a = o.automobil;
  if (a && vozilo !== "privatni") odbij("Kilometri se obračunavaju samo za privatni automobil naveden na nalogu");
  if (a && a.kilometara > a.brojiloDo - a.brojiloOd) odbij("Kilometara ne može biti više od razlike na brojilu");
  const ukupnoDnevnice = zbroji(dnevnice, (d) => d.iznos), ukupnoKilometri = a ? a.kilometara * p.kilometar : 0, ukupnoTroskovi = zbroji(o.troskovi.filter((t) => t.platio === "radnik"), (t) => t.iznos);
  const ukupnoNeoporezivo = ukupnoDnevnice + ukupnoKilometri, trosak = ukupnoNeoporezivo + ukupnoTroskovi;
  if (vozilo === "privatni" && !a) upozorenja.push("Na nalogu je privatni automobil, a kilometri nisu upisani.");
  if (!o.izvjesce) upozorenja.push("Nedostaje izvješće s puta.");
  return { sati: (povratak - polazak) / 60, satiInozemstva, dnevnice, ukupnoDnevnice, ukupnoKilometri, ukupnoTroskovi, ukupnoNeoporezivo, trosak, zaIsplatu: trosak - o.predujam, upozorenja };
}

export function provjeriNalog(n: PodaciNaloga, r: PodaciRadnika & { potvrden: boolean }): void {
  if (!r.potvrden) odbij(`Radnik ${r.sifra} još nije potvrđen`);
  if (n.do < n.od) odbij("Povratak ne može biti prije polaska");
  if (n.datum > n.od) odbij("Nalog se izdaje prije puta");
  if (n.od < r.zaposlenOd || (r.zaposlenDo && n.do > r.zaposlenDo)) odbij(`Radnik ${r.sifra} nije zaposlen u vrijeme puta`);
  if (n.vozilo === "privatni" && !n.automobil) odbij("Za privatni automobil upišite marku i registraciju");
}

export function stavkePuta(o: ObracunPuta, i: IzracunPuta, k: KontaPutnih) {
  const s = new Strane();
  s.duguje(k.dnevnice, i.ukupnoDnevnice);
  s.duguje(k.kilometri, i.ukupnoKilometri);
  for (const t of o.troskovi) if (t.platio === "radnik") s.duguje(k[t.vrsta], t.iznos);
  s.potrazuje(k.predujam, o.predujam);
  s.potrazuje(k.obveza, i.zaIsplatu);
  return s.stavke();
}

export async function postavkeZaPut(knjige: Knjige): Promise<PostavkePutnih | null> {
  const spremljene = await knjige.postavkePutnih();
  if (spremljene) return spremljene;
  const konta = zadanaKonta(await knjige.konta(), ZADANA_PUTNIH);
  return Object.keys(NAZIVI_KONTA_PUTNIH).every((k) => konta[k as keyof KontaPutnih]) ? { konta: konta as KontaPutnih, ...POCETNE } : null;
}

export async function proknjiziPut(knjige: Knjige, osobaId: string, id: string, vidjeno: { verzija: number; zaIsplatu: Centi }): Promise<void> {
  const p = (await knjige.putni()).find((x) => x.id === id), postavke = await postavkeZaPut(knjige);
  if (!p) throw new Prekrsaj("KN007", "Putni nalog ne postoji");
  if (p.temeljnica) throw new Prekrsaj("KN003", "Putni nalog je već proknjižen");
  if (!p.oznaka || p.ponisten) return odbij("Prvo izdajte putni nalog");
  if (!p.obracun) return odbij("Putni nalog još nema obračun");
  if (!p.obracun.izvjesce) return odbij("Bez izvješća s puta naknade nisu neoporezive. Upišite izvješće");
  if (!postavke) return odbij("Prvo odaberite konta za putne naloge");
  const r = (await knjige.radnici()).find((x) => x.id === p.radnikId)!, izracun = izracunajPut(p.obracun, p.nalog.vozilo, postavke), stavke = stavkePuta(p.obracun, izracun, postavke.konta);
  if (vidjeno.verzija !== p.verzija || vidjeno.zaIsplatu !== izracun.zaIsplatu) throw new Prekrsaj("KN009", "Obračun se u međuvremenu promijenio. Osvježite prikaz");
  if (!r.opcina || !r.opcinaRada) odbij(`Radnik ${r.sifra} nema podatke za plaću. Upišite ih na ekranu Osobe`);
  if (!stavke.length) odbij("Na nalogu nema iznosa za knjiženje");
  const { id: _, potvrden: __, predlozio: ___, ...radnik } = r;
  const t: NovaTemeljnica = { datum: p.obracun.datum, opis: `Putni nalog ${p.oznaka}, radnik ${r.sifra}, ${p.nalog.odrediste}`.slice(0, 500), isprava: `Putni nalog ${p.oznaka}`, vrstaIsprave: "putni", stavke, predlozioId: osobaId, odobrioId: osobaId };
  await knjige.proknjiziPutni(id, p.verzija, { izracun, radnik }, t);
}

export const ispisiSate = (h: number) => ispisi(Math.round(h * 100), 2, 0);
