import { ispisiDatum } from "../datum.ts";
import type { PodaciSredstva } from "../imovina.ts";
import { ispisi } from "../iznos.ts";
import type { PozicijaKonta } from "../izvjestaji.ts";
import type { NovoPreneseno } from "../preneseno.ts";
import { odvojiZakljucna } from "./zakljucna.ts";
import { type Centi, type Knjige, type Konto, type NoviPartner, Prekrsaj, type Stavka } from "../knjige.ts";
import type { Modul } from "../moduli.ts";
import type { Ured, VrstaKlijenta } from "../ured.ts";

export interface PlanStavka {
  konto: string;
  strana: "duguje" | "potrazuje";
  iznos: Centi;
  partner?: string;
  veza?: string;
  datumRacuna?: string;
  dospijece?: string;
  razlog?: string;
}

export interface PlanTemeljnica {
  datum: string;
  datumDokumenta?: string;
  opis: string;
  isprava: string;
  vrstaIsprave?: string;
  broj?: string;
  stavke: PlanStavka[];
}

export interface Kontrola {
  naDan: string;
  salda: Map<string, { saldo: Centi; odstupanje: Centi }>;
  otvoreno: Map<string, Centi>;
}

export interface PlanUvoza {
  program: string;
  konta: Konto[];
  skupine?: Konto[];
  raspored?: PozicijaKonta[];
  partneri: ({ oznaka: string } & NoviPartner)[];
  temeljnice: PlanTemeljnica[];
  kontrole: Kontrola[];
  napomene: string[];
  preneseno?: NovoPreneseno[];
  sredstva?: PodaciSredstva[];
}

export interface GotoveKnjige {
  program: string;
  baza: string;
  dokumenti: string;
  klijent: { naziv: string; oib?: string; vrsta: VrstaKlijenta; iskljuceni: Modul[] };
  sazetak: Pick<SazetakPlana, "od" | "do" | "temeljnica" | "konta" | "partnera" | "racuna" | "dokumenata" | "sredstava">;
  kontrole: Kontrola[];
  napomene: string[];
}
export type Plan = PlanUvoza | GotoveKnjige;

export interface SazetakPlana {
  naziv?: string; oib?: string; od?: string; do?: string;
  temeljnica: number; konta: number; partnera: number; pdv: number; joppd: number; sredstava: number; racuna: number; dokumenata: number;
  provjera: string[]; napomene: string[];
}
export function sazmi(plan: Plan): SazetakPlana {
  const zajednicko = { provjera: plan.kontrole.map((k) => k.naDan), napomene: plan.napomene };
  if ("baza" in plan) return { naziv: plan.klijent.naziv, oib: plan.klijent.oib, pdv: 0, joppd: 0, ...plan.sazetak, ...zajednicko };
  const dani = plan.temeljnice.map((t) => t.datum), komada = (v: string) => plan.preneseno?.filter((x) => x.vrsta === v).length ?? 0, tvrtka = plan.preneseno?.find((x) => x.vrsta === "tvrtka")?.podaci;
  return {
    naziv: tvrtka?.naziv, oib: tvrtka?.oib, od: dani.reduce((a, b) => (b < a ? b : a)), do: dani.reduce((a, b) => (b > a ? b : a)),
    temeljnica: plan.temeljnice.length, konta: plan.konta.length, partnera: plan.partneri.length, pdv: komada("pdv"), joppd: komada("joppd"), sredstava: plan.sredstva?.length ?? 0, racuna: 0, dokumenata: 0, ...zajednicko,
  };
}

export async function uvezi(knjige: Knjige, plan: PlanUvoza, osobaId: string, napredak?: (udio: number) => void): Promise<string[]> {
  await knjige.dodajPlan(plan.konta, plan.skupine ?? [], plan.raspored ?? []);
  const partneri = new Map<string, string>();
  for (const { oznaka, ...p } of plan.partneri) partneri.set(oznaka, await knjige.dodajPartnera(p));
  const partnerId = (oznaka: string) => {
    const id = partneri.get(oznaka);
    if (!id) throw new Error(`Partnera ${oznaka} nema u popisu partnera`);
    return id;
  };
  const temeljnice = plan.temeljnice.map((x) => ({
    datum: x.datum, datumDokumenta: x.datumDokumenta, opis: x.opis, isprava: x.isprava, vrstaIsprave: x.vrstaIsprave, predlozioId: osobaId, odobrioId: osobaId,
    uvoz: { program: plan.program, broj: x.broj },
    stavke: x.stavke.map((s): Stavka => ({
      konto: s.konto, [s.strana]: s.iznos, partnerId: s.partner === undefined ? undefined : partnerId(s.partner), veza: s.veza,
      datumRacuna: s.datumRacuna, dospijece: s.dospijece, razlog: s.razlog,
    })),
  }));
  const sve = odvojiZakljucna(temeljnice);
  for (const [i, x] of sve.entries()) {
    await knjige.proknjizi(x);
    if (napredak && i % 10 === 9) { napredak((i + 1) / sve.length); await new Promise((r) => setImmediate(r)); }
  }
  const razlike = [...await knjige.provjeri(), ...await usporedi(knjige, plan, new Map([...partneri].map(([oznaka, id]) => [id, oznaka])))];
  if (!razlike.length) await spremiPopratno(knjige, plan, osobaId);
  return razlike;
}

export async function prenesi(ured: Ured, plan: Plan, osobaId: string, klijent: { naziv: string; oib?: string }, napredak?: (udio: number) => void): Promise<{ tvrtkaId: string } | { razlike: string[] }> {
  const gotove = "baza" in plan ? plan : null, stariOib = "baza" in plan ? plan.klijent.oib : plan.preneseno?.find((x) => x.vrsta === "tvrtka")?.podaci.oib;
  if (klijent.oib && stariOib && stariOib !== klijent.oib) throw new Prekrsaj("KN004", `U starom programu tvrtka ima OIB ${stariOib}, a upisan je ${klijent.oib}`);
  if (klijent.oib && (await ured.sveTvrtke()).some((x) => x.oib === klijent.oib)) throw new Prekrsaj("KN008", "Tvrtka s tim OIB-om već postoji u Aldu");
  const tvrtkaId = await ured.dodajTvrtku({ ...klijent, vrsta: gotove?.klijent.vrsta, uPrijenosu: true });
  let uspjelo = false;
  try {
    if (gotove) await ured.preuzmiKnjige(tvrtkaId, gotove);
    await ured.dajPristup(osobaId, tvrtkaId);
    const knjige = await ured.knjige(osobaId, tvrtkaId, "knjizi");
    const razlike = "baza" in plan ? [...await knjige.provjeri(), ...await usporedi(knjige, plan, new Map())] : await uvezi(knjige, plan, osobaId, napredak);
    if (razlike.length) return { razlike };
    if (gotove?.klijent.iskljuceni.length) await ured.izmijeniTvrtku(tvrtkaId, { ...klijent, iskljuceni: gotove.klijent.iskljuceni });
    await ured.zavrsiPrijenos(tvrtkaId);
    uspjelo = true;
    return { tvrtkaId };
  } finally {
    if (!uspjelo) await ured.odbaciUvoz(tvrtkaId).catch((e) => console.error("Neuspjeli prijenos nije obrisan:", (e as Error).message));
  }
}

async function spremiPopratno(knjige: Knjige, plan: PlanUvoza, osobaId: string): Promise<void> {
  const provjereno = plan.kontrole.map((k) => k.naDan), naDan = provjereno.at(-1);
  if (plan.sredstva?.length) {
    await knjige.spremiSredstva(plan.sredstva, osobaId);
    if (naDan) await usporediImovinu(knjige, plan.sredstva, naDan, plan.napomene);
  }
  await knjige.spremiPreneseno(plan.program, [...(plan.preneseno ?? []), { vrsta: "prijenos", godina: null, podaci: { napomene: plan.napomene, provjereno } }]);
}

async function usporediImovinu(knjige: Knjige, sredstva: PodaciSredstva[], naDan: string, napomene: string[]): Promise<void> {
  const popis = new Map<string, Centi>(), salda = new Map((await knjige.brutoBilanca({ od: naDan, do: naDan })).map((r) => [r.konto, r.saldo])), dodaj = (k: string, c: Centi) => popis.set(k, (popis.get(k) ?? 0) + c);
  for (const s of sredstva) {
    dodaj(s.konto, s.nabavna);
    if (s.kontoIspravka) dodaj(s.kontoIspravka, -(s.ranijeOtpisano ?? 0));
  }
  for (const [k, c] of popis) if (c !== (salda.get(k) ?? 0)) napomene.push(`Konto ${k}: u popisu imovine je ${ispisi(c)}, a u knjigama na dan ${ispisiDatum(naDan)} ${ispisi(salda.get(k) ?? 0)}.`);
}

async function usporedi(knjige: Knjige, plan: Plan, oznake: Map<string, string>): Promise<string[]> {
  const razlike: string[] = [];
  for (const k of plan.kontrole) {
    const salda = new Map((await knjige.brutoBilanca({ od: k.naDan, do: k.naDan })).map((r) => [r.konto, r.saldo]));
    for (const konto of new Set([...salda.keys(), ...k.salda.keys()])) {
      const staro = k.salda.get(konto) ?? { saldo: 0, odstupanje: 0 }, novo = salda.get(konto) ?? 0;
      if (Math.abs(novo - staro.saldo) > staro.odstupanje) razlike.push(`Konto ${konto} na dan ${ispisiDatum(k.naDan)}: saldo u starom programu je ${ispisi(staro.saldo)}, a u prenesenim knjigama ${ispisi(novo)}`);
    }
    const otvoreno = new Map<string, Centi>();
    for (const s of await knjige.otvoreneStavke(k.naDan)) {
      const id = `${oznake.get(s.partnerId)}|${s.veza}`;
      otvoreno.set(id, (otvoreno.get(id) ?? 0) + s.saldo);
    }
    for (const id of k.otvoreno.keys())
      if (Math.abs((otvoreno.get(id) ?? 0) - (k.otvoreno.get(id) ?? 0)) > 1)
        razlike.push(`Račun ${id.slice(id.indexOf("|") + 1)} partnera ${id.slice(0, id.indexOf("|"))} na dan ${ispisiDatum(k.naDan)}: otvoreno u starom programu je ${ispisi(k.otvoreno.get(id) ?? 0)}, a u prenesenim knjigama ${ispisi(otvoreno.get(id) ?? 0)}`);
  }
  return razlike;
}
