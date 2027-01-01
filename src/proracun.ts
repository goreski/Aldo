import type { Centi, Knjige } from "./knjige.ts";
import { Prekrsaj } from "./knjige.ts";

export interface Oznaka {
  sifra: string;
  naziv: string;
}
export interface PraviloRasporeda {
  konto: string;
  izvor: string;
  aktivnost: string;
}
export interface PostavkeProracuna {
  izvori: Oznaka[];
  aktivnosti: Oznaka[];
  pravila: PraviloRasporeda[];
}

export interface DioRasporeda {
  izvor: string;
  aktivnost: string;
  iznos: Centi;
}
export interface NoviRaspored {
  temeljnicaId: string;
  rb: number;
  dijelovi: DioRasporeda[];
}

export interface StavkaProracuna {
  temeljnicaId: string;
  rb: number;
  temeljnica: string;
  datum: string;
  opis: string;
  partner: string | null;
  konto: string;
  naziv: string;
  iznos: Centi;
  storno: boolean;
  dijelovi: DioRasporeda[] | null;
  predlozio: string | null;
  potvrdeno: boolean;
}

export interface RedPlana {
  izvor: string;
  aktivnost: string;
  konto: string;
  iznos: Centi;
}
export interface NoviPlan {
  godina: number;
  naziv: string;
  redovi: RedPlana[];
}
export interface FinancijskiPlan extends NoviPlan {
  id: string;
  verzija: number | null;
  predlozio: string;
  odobrio: string | null;
  kada: string;
}

export interface RedIzvrsenja {
  izvor: string | null;
  aktivnost: string | null;
  konto: string;
  plan: Centi;
  izvrseno: Centi;
}
export interface Izvrsenje {
  godina: number;
  plan: string | null;
  redovi: RedIzvrsenja[];
  rezultat: { poslovanje: Centi; nefinancijska: Centi; financijska: Centi; ukupno: Centi };
  nerasporedeno: number;
  upozorenja: string[];
}

export const jePrihod = (konto: string) => "678".includes(konto[0]!);
const odbij = (poruka: string): never => { throw new Prekrsaj("KN004", poruka); };

export function pravilo(pravila: PraviloRasporeda[], konto: string): PraviloRasporeda | undefined {
  return pravila.filter((p) => konto.startsWith(p.konto)).sort((a, b) => b.konto.length - a.konto.length)[0];
}

export async function provjeriOznake(knjige: Knjige, x: { izvor: string; aktivnost: string }[]): Promise<void> {
  const p = await knjige.postavkeProracuna(), izvori = new Set(p.izvori.map((o) => o.sifra)), aktivnosti = new Set(p.aktivnosti.map((o) => o.sifra));
  for (const y of x) {
    if (!izvori.has(y.izvor)) odbij(`Izvor financiranja ${y.izvor} ne postoji`);
    if (!aktivnosti.has(y.aktivnost)) odbij(`Aktivnost ${y.aktivnost} ne postoji`);
  }
}

export function provjeriPostavke(p: PostavkeProracuna): void {
  for (const [popis, naziv] of [[p.izvori, "Izvor"], [p.aktivnosti, "Aktivnost"]] as const)
    if (new Set(popis.map((o) => o.sifra)).size !== popis.length) odbij(`${naziv} je upisan dvaput`);
  if (new Set(p.pravila.map((x) => x.konto)).size !== p.pravila.length) odbij("Za isti konto postoje dva pravila");
  for (const x of p.pravila) if (!p.izvori.some((o) => o.sifra === x.izvor) || !p.aktivnosti.some((o) => o.sifra === x.aktivnost)) odbij(`Pravilo za konto ${x.konto} ima oznaku koje nema na popisu`);
}

export async function spremiPlan(knjige: Knjige, n: NoviPlan, korisnikId: string): Promise<string> {
  await provjeriOznake(knjige, n.redovi);
  const kljucevi = n.redovi.map((r) => `${r.izvor}/${r.aktivnost}/${r.konto}`), dvostruk = kljucevi.find((k, i) => kljucevi.indexOf(k) !== i);
  if (dvostruk) odbij(`U planu se dvaput pojavljuje ${dvostruk}`);
  const krivi = n.redovi.find((r) => !/^[3-8]/.test(r.konto));
  if (krivi) odbij(`Konto ${krivi.konto} nije u razredima od 3 do 8`);
  return knjige.spremiPlan(n, korisnikId);
}

export async function rasporediPoPravilima(knjige: Knjige, godina: number, osobaId: string): Promise<number> {
  const { pravila } = await knjige.postavkeProracuna(), { zakljucenoDo } = await knjige.stanje(), novi: NoviRaspored[] = [];
  for (const s of await knjige.stavkeProracuna(godina)) {
    const p = !s.dijelovi && !s.storno && !(zakljucenoDo && s.datum <= zakljucenoDo) ? pravilo(pravila, s.konto) : undefined;
    if (p) novi.push({ temeljnicaId: s.temeljnicaId, rb: s.rb, dijelovi: [{ izvor: p.izvor, aktivnost: p.aktivnost, iznos: s.iznos }] });
  }
  if (novi.length) await knjige.rasporedi(novi, osobaId, osobaId);
  return novi.length;
}

export async function izvrsenje(knjige: Knjige, godina: number): Promise<Izvrsenje> {
  const planovi = (await knjige.planovi(godina)).filter((p) => p.verzija !== null).sort((a, b) => a.verzija! - b.verzija!), plan = planovi.at(-1), stavke = await knjige.stavkeProracuna(godina);
  const redovi = new Map<string, RedIzvrsenja>(), red = (izvor: string | null, aktivnost: string | null, konto: string) => {
    const k = `${izvor}/${aktivnost}/${konto}`;
    let r = redovi.get(k);
    if (!r) redovi.set(k, (r = { izvor, aktivnost, konto, plan: 0, izvrseno: 0 }));
    return r;
  };
  for (const r of plan?.redovi ?? []) red(r.izvor, r.aktivnost, r.konto).plan = r.iznos;
  const razred: Record<string, Centi> = {};
  let nerasporedeno = 0, bezPlana = 0;
  for (const s of stavke) {
    razred[s.konto[0]!] = (razred[s.konto[0]!] ?? 0) - s.iznos;
    const predznak = jePrihod(s.konto) ? -1 : 1, dijelovi = s.potvrdeno ? s.dijelovi! : null;
    if (!dijelovi && !s.storno) nerasporedeno++;
    for (const d of dijelovi ?? [{ izvor: null, aktivnost: null, iznos: s.iznos }]) {
      const p = d.izvor === null ? undefined : (plan?.redovi ?? []).filter((r) => r.izvor === d.izvor && r.aktivnost === d.aktivnost && s.konto.startsWith(r.konto)).sort((a, b) => b.konto.length - a.konto.length)[0];
      if (d.izvor !== null && plan && !p) bezPlana += predznak * d.iznos;
      red(d.izvor, d.aktivnost, p?.konto ?? s.konto.slice(0, 3)).izvrseno += predznak * d.iznos;
    }
  }
  const r = (x: string) => razred[x] ?? 0, poslovanje = r("6") + r("3"), nefinancijska = r("7") + r("4"), financijska = r("8") + r("5"), upozorenja: string[] = [];
  if (!plan) upozorenja.push(`Za ${godina}. nema donesenog financijskog plana.`);
  if (nerasporedeno) upozorenja.push(`Bez izvora i aktivnosti je još stavki: ${nerasporedeno}.`);
  if (bezPlana) upozorenja.push("Dio izvršenja nema odgovarajući red u planu.");
  return {
    godina, plan: plan?.naziv ?? null, nerasporedeno, upozorenja, rezultat: { poslovanje, nefinancijska, financijska, ukupno: poslovanje + nefinancijska + financijska },
    redovi: [...redovi.values()].filter((x) => x.plan || x.izvrseno).sort((a, b) => a.konto.localeCompare(b.konto) || (a.izvor ?? "~").localeCompare(b.izvor ?? "~") || (a.aktivnost ?? "~").localeCompare(b.aktivnost ?? "~")),
  };
}
