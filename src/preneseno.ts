import type { Centi, Knjige, Konto, RedDnevnika } from "./knjige.ts";
import { ispisi } from "./iznos.ts";
import { prijavaPd } from "./pd.ts";
import { REDCI } from "./pdv.ts";

export interface StaraPrijavaPdv {
  od: string;
  do: string;
  redci: { redak: string; vrijednost: Centi; porez: Centi }[];
  prije: Centi;
  ostalo?: { oznaka: string; iznos: Centi }[];
}

export interface RedKnjigeRacuna {
  rb: number;
  broj: string;
  datum: string;
  partner: string;
  iznos: Centi;
  bezPdv: Centi;
  stope: { stopa: number; osnovica: Centi; porez: Centi; neodbitno?: Centi }[];
}

export interface RedStarogJoppda {
  rb: number;
  oib: string;
  imePrezime: string;
  stjecatelj: string;
  primitak: string;
  od: string;
  do: string;
  sati: number;
  bruto: Centi;
  mio1: Centi;
  mio2: Centi;
  zdravstveno: Centi;
  ostaliDoprinosi: Centi;
  dohodak: Centi;
  odbitak: Centi;
  porez: Centi;
  prirez: Centi;
  sifraNeoporezivog: string;
  neoporezivi: Centi;
  isplaceno: Centi;
}
export interface StariJoppd { oznaka: string; datum: string; vrsta: number; redovi: RedStarogJoppda[] }
export interface StaraTvrtka { naziv: string; oib?: string; adresa?: string; postanskiBroj?: string; mjesto?: string; iban?: string }
export interface ZapisPrijenosa { napomene: string[]; provjereno: string[] }

interface Sadrzaj { pdv: StaraPrijavaPdv; ira: RedKnjigeRacuna[]; ura: RedKnjigeRacuna[]; joppd: StariJoppd; tvrtka: StaraTvrtka; prijenos: ZapisPrijenosa }
export type VrstaPrenesenog = keyof Sadrzaj;
export type NovoPreneseno = { [V in VrstaPrenesenog]: { vrsta: V; godina: number | null; podaci: Sadrzaj[V] } }[VrstaPrenesenog];
export type Preneseno = NovoPreneseno & { program: string };
export interface IzvorKnjiga { program: string; od: string; do: string; temeljnica: number }

export const odabrano = <V extends VrstaPrenesenog>(sve: Preneseno[], vrsta: V, godina?: number): Sadrzaj[V][] =>
  sve.filter((x) => x.vrsta === vrsta && (godina === undefined || x.godina === godina)).map((x) => x.podaci as Sadrzaj[V]);

const zbroj = (x: Centi[]) => x.reduce((a, b) => a + b, 0);
export const porezDijela = (p: StaraPrijavaPdv, dio: "II" | "III"): Centi => zbroj(p.redci.filter((r) => r.redak.startsWith(`${dio}.`)).map((r) => r.porez));
export const zaUplatu = (p: StaraPrijavaPdv): Centi => porezDijela(p, "II") - porezDijela(p, "III") + p.prije;
const EU_REDCI = new Set(["I.3", "I.4", "II.5", "II.6", "II.7", "II.8", "II.9", "II.10"]);
export const euPromet = (p: StaraPrijavaPdv[]): Centi => zbroj(p.flatMap((x) => x.redci.filter((r) => EU_REDCI.has(r.redak)).map((r) => r.vrijednost)));
export const nazivRetka = (redak: string): string => REDCI[redak]?.naziv ?? redak;

export interface PdvMjeseca { mjesec: string; obveza: Centi; pretporez: Centi }
export interface PdvIzKnjiga { mjeseci: PdvMjeseca[]; konta: { konto: string; naziv: string; iznos: Centi }[] }

const RAZLIKA = /razlik|konačn|više plaćen|za uplatu/i;
export function pdvIzKnjiga(godina: number, dnevnik: RedDnevnika[], konta: Konto[]): PdvIzKnjiga {
  const nazivi = new Map(konta.map((k) => [k.broj, k.naziv])), poId = new Map<string, RedDnevnika[]>();
  for (const r of dnevnik) { const x = poId.get(r.id); if (x) x.push(r); else poId.set(r.id, [r]); }
  const mjeseci = Array.from({ length: 12 }, (_, i): PdvMjeseca => ({ mjesec: `${godina}-${String(i + 1).padStart(2, "0")}`, obveza: 0, pretporez: 0 })), poKontu = new Map<string, Centi>();
  for (const stavke of poId.values()) {
    const prva = stavke[0]!;
    if (/početno stanje/i.test(`${prva.opis} ${prva.isprava}`) || stavke.every((s) => /^(14|24)/.test(s.konto))) continue;
    const m = mjeseci[Number(prva.datum.slice(5, 7)) - 1]!;
    for (const s of stavke) if (/^(140|240)/.test(s.konto) && !RAZLIKA.test(nazivi.get(s.konto) ?? "")) {
      const obveza = s.konto.startsWith("2"), c = obveza ? s.potrazuje - s.duguje : s.duguje - s.potrazuje;
      m[obveza ? "obveza" : "pretporez"] += c;
      poKontu.set(s.konto, (poKontu.get(s.konto) ?? 0) + c);
    }
  }
  return { mjeseci, konta: [...poKontu].filter(([, c]) => c).sort(([a], [b]) => a.localeCompare(b)).map(([konto, iznos]) => ({ konto, naziv: nazivi.get(konto) ?? "", iznos })) };
}
export const imaPdv = (p: PdvIzKnjiga) => p.mjeseci.some((m) => m.obveza || m.pretporez);

export function razlikePdv(prijave: StaraPrijavaPdv[], knjige: PdvIzKnjiga): string[] {
  return prijave.flatMap((p) => {
    const m = knjige.mjeseci.filter((x) => x.mjesec >= p.od.slice(0, 7) && x.mjesec <= p.do.slice(0, 7));
    return ([["obveza", "II"], ["pretporez", "III"]] as const).flatMap(([sto, dio]) => {
      const uPrijavi = porezDijela(p, dio), uKnjigama = zbroj(m.map((x) => x[sto]));
      return Math.abs(uPrijavi - uKnjigama) > 5 ? [`${razdobljeOpis(p)}: ${sto} u prijavi ${ispisi(uPrijavi)}, u knjigama ${ispisi(uKnjigama)}`] : [];
    });
  });
}
export function razdobljeOpis({ od, do: kraj }: { od: string; do: string }): string {
  const a = Number(od.slice(5, 7)), b = Number(kraj.slice(5, 7)), g = kraj.slice(0, 4);
  return a === b ? `${a}/${g}` : `${a}.-${b}./${g}`;
}

export async function gubiciIzKnjiga(knjige: Knjige, godina: number, danas: string): Promise<{ godina: number; iznos: Centi }[]> {
  const { prviDatum } = await knjige.stanje();
  if (!prviDatum || Number(prviDatum.slice(0, 4)) >= godina) return [];
  return (await prijavaPd(knjige, godina - 1, danas)).gubici.filter((g) => g.zaPrijenos > 0 && g.godina >= godina - 5).map((g) => ({ godina: g.godina, iznos: g.zaPrijenos }));
}

export const STANJA_DOKUMENTA = { preneseno: "Iz starog programa", sastavljeno: "Sastavljeno iz knjiga", nacrt: "Treba dopuniti", nema: "Nije bilo prometa", nedostaje: "Nedostaju podaci" } as const;
export type StanjeDokumenta = keyof typeof STANJA_DOKUMENTA;
