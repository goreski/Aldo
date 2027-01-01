import { readFileSync } from "node:fs";
import { type PozicijaKonta, pozicijaKonta } from "./izvjestaji.ts";
import type { Knjige, Konto } from "./knjige.ts";
import type { VrstaKlijenta } from "./ured.ts";
import { type Celija, type List, Necitljivo } from "./uvoz/tablica.ts";

export interface KontniPlan { konta: Konto[]; skupine: Konto[]; pozicije: PozicijaKonta[]; upozorenja: string[] }

export const GOTOVI_PLANOVI = {
  poduzetnici: { naziv: "Aldov kontni plan za poduzetnike", vrste: ["tvrtka"] as VrstaKlijenta[] },
} as const;
export type GotoviPlan = keyof typeof GOTOVI_PLANOVI;

export function gotoviPlan(id: GotoviPlan): KontniPlan {
  const pozicije: PozicijaKonta[] = [];
  const redovi = readFileSync(new URL(`./planovi/${id}.txt`, import.meta.url), "utf8").split(/\r?\n/).filter(Boolean).map((r) => {
    const [, broj, naziv, oznaka] = /^(\d+) (.+?)(?: @(\S+))?$/.exec(r)!;
    if (oznaka) {
      const [pozicija, suprotno] = oznaka.split("=");
      pozicije.push({ konto: broj!, pozicija: pozicija!, ...(suprotno && { suprotno }) });
    }
    return { broj: broj!, naziv: naziv! };
  });
  return { ...razdvoji(redovi), pozicije, upozorenja: [] };
}

function razdvoji(redovi: Konto[]): Pick<KontniPlan, "konta" | "skupine"> {
  const slozeni = [...redovi].sort((a, b) => (a.broj < b.broj ? -1 : 1)), konta: Konto[] = [], skupine: Konto[] = [];
  slozeni.forEach((k, i) => (k.broj.length < 3 || slozeni[i + 1]?.broj.startsWith(k.broj) ? skupine : konta).push(k));
  return { konta, skupine };
}

export function planIzTablice(listovi: List[]): KontniPlan {
  const [najbolji] = listovi.map((l) => procitajRedove(l.redovi)).sort((a, b) => b.redovi.length - a.redovi.length);
  if (!najbolji?.redovi.length) throw new Necitljivo("U datoteci nema konta. Prvi stupac treba biti broj konta, a drugi naziv");
  const nazivi = new Map<string, string>();
  for (const { broj, naziv } of najbolji.redovi) {
    if (najbolji.brojevi && nazivi.has(broj) && nazivi.get(broj) !== naziv) throw new Necitljivo("Excel je izbrisao početne nule iz brojeva konta. Stupac s brojevima oblikujte kao tekst ili učitajte plan kao .csv");
    if (nazivi.has(broj) && nazivi.get(broj) !== naziv) throw new Necitljivo(`Konto ${broj} u datoteci je dvaput, s različitim nazivima`);
    nazivi.set(broj, naziv);
  }
  const plan = razdvoji([...nazivi].map(([broj, naziv]) => ({ broj, naziv })));
  if (!plan.konta.length) throw new Necitljivo("U datoteci nema konta. Prvi stupac treba biti broj konta, a drugi naziv");
  const upozorenja: string[] = [];
  if (najbolji.brojevi && !plan.konta.some((k) => k.broj.startsWith("0"))) upozorenja.push("U datoteci nema konta razreda 0. Ako ih plan ima, Excel je izbrisao početne nule pa brojevi nisu točni.");
  return { ...plan, pozicije: [], upozorenja };
}

function procitajRedove(redovi: Celija[][]): { redovi: Konto[]; brojevi: boolean } {
  const r: Konto[] = [];
  let brojevi = false;
  for (const red of redovi) {
    const i = red.findIndex((c) => c !== null && String(c).trim() !== "");
    if (i < 0) continue;
    const prva = String(red[i]).trim(), spojeno = /^(\d{1,8})[.\s]+(\D.*)$/.exec(prva);
    const broj = spojeno?.[1] ?? /^(\d{1,8})\.?$/.exec(prva)?.[1];
    const naziv = spojeno ? [spojeno[2], ...red.slice(i + 1).filter((c) => c !== null)].join(", ") : red.slice(i + 1).find((c) => typeof c === "string" && /\p{L}/u.test(c));
    if (!broj || !naziv) continue;
    if (typeof red[i] === "number") brojevi = true;
    r.push({ broj, naziv: String(naziv).replace(/\s+/g, " ").trim().slice(0, 200) });
  }
  return { redovi: r, brojevi };
}

export interface IshodPlana {
  novih: number;
  postojecih: number;
  razliciti: { broj: string; naziv: string; uPlanu: string }[];
  upozorenja: string[];
  redovi: (Konto & { skupina: boolean; postoji: boolean })[];
}

export async function ucitajPlan(knjige: Knjige, plan: KontniPlan, samoPregled: boolean): Promise<IshodPlana> {
  const ima = new Map((await knjige.konta()).map((k) => [k.broj, k.naziv])), nova = plan.konta.filter((k) => !ima.has(k.broj));
  if (!samoPregled) await knjige.dodajPlan(nova, plan.skupine, await dopuniRaspored(knjige, plan, [...ima.keys()], nova));
  return {
    novih: nova.length, postojecih: plan.konta.length - nova.length, upozorenja: plan.upozorenja,
    razliciti: plan.konta.filter((k) => ima.has(k.broj) && ima.get(k.broj)!.toLowerCase() !== k.naziv.toLowerCase()).map((k) => ({ broj: k.broj, naziv: ima.get(k.broj)!, uPlanu: k.naziv })),
    redovi: [...plan.skupine.map((k) => ({ ...k, skupina: true, postoji: false })), ...plan.konta.map((k) => ({ ...k, skupina: false, postoji: ima.has(k.broj) }))].sort((a, b) => (a.broj < b.broj ? -1 : 1)),
  };
}

async function dopuniRaspored(knjige: Knjige, plan: KontniPlan, postojeca: string[], nova: Konto[]): Promise<PozicijaKonta[]> {
  const klijentov = await knjige.rasporedIzvjestaja(), dodano = new Map<string, PozicijaKonta>();
  for (const { broj } of nova) {
    if (klijentov.some((r) => broj.startsWith(r.konto))) continue;
    const p = pozicijaKonta(broj, plan.pozicije), sada = pozicijaKonta(broj, []);
    if (!p || (p.pozicija === sada?.pozicija && p.suprotno === sada.suprotno)) continue;
    const konto = postojeca.some((k) => k.startsWith(p.konto)) ? broj : p.konto;
    dodano.set(konto, { ...p, konto });
  }
  return dodano.size ? [...klijentov, ...dodano.values()] : klijentov;
}
