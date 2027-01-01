import { el, eura, type Izdanje, metapodaci, niz, odbij, razdvojiAdresu, SHEME } from "./eporezna.ts";
import { ispisi, omjer } from "./iznos.ts";
import type { Centi, Knjige, Razdoblje } from "./knjige.ts";
import { type Postavke, postavkeZaRacune } from "./racuni.ts";
import { stopeOpcine, ZADNJA_GODINA } from "./stopeDohotka.ts";

export interface MjesecPotrosnje extends Razdoblje {
  oznaka: string;
  rok: string;
  rokUplate: string;
}
export interface RacunPotrosnje {
  id: string;
  oznaka: string;
  datum: string;
  prostor: string;
  opcina: string | null;
  postotak: number;
  osnovica: Centi;
  porez: Centi;
}
export interface RedPotrosnje { opcina: string | null; naziv: string; objekata: number; osnovica: Centi; postotak: number; porez: Centi }
export interface Izvjesce {
  mjesec: MjesecPotrosnje;
  redci: RedPotrosnje[];
  objekata: number;
  osnovica: Centi;
  porez: Centi;
  naplaceno: Centi;
  racuni: RacunPotrosnje[];
  upozorenja: string[];
}

const iso = (g: number, m: number, d: number) => new Date(Date.UTC(g, m, d)).toISOString().slice(0, 10);
export function mjesecPotrosnje(oznaka: string): MjesecPotrosnje {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(oznaka) ?? odbij("Mjesec pišite kao 2026-11"), g = Number(m[1]), i = Number(m[2]) - 1;
  return { oznaka, od: iso(g, i, 1), do: iso(g, i + 1, 0), rok: iso(g, i + 1, 20), rokUplate: iso(g, i + 2, 0) };
}

const zbroj = (n: number[]) => n.reduce((a, b) => a + b, 0);
const nazivOpcine = (sifra: string | null) => (sifra && stopeOpcine(sifra, ZADNJA_GODINA)?.naziv) || "";

export function sastaviRetke(racuni: RacunPotrosnje[], p: Pick<Postavke, "opcina" | "porezNaPotrosnju">): RedPotrosnje[] {
  const g = new Map<string, RacunPotrosnje[]>();
  for (const r of racuni) {
    const k = `${r.opcina ?? p.opcina ?? ""}/${r.postotak}`;
    g.set(k, [...(g.get(k) ?? []), r]);
  }
  if (!g.size && p.porezNaPotrosnju) g.set(`${p.opcina ?? ""}/${p.porezNaPotrosnju}`, []);
  return [...g].map(([k, svi]) => {
    const [opcina, postotak] = k.split("/") as [string, string], osnovica = zbroj(svi.map((r) => r.osnovica));
    return { opcina: opcina || null, naziv: nazivOpcine(opcina), objekata: new Set(svi.map((r) => r.prostor)).size || 1, osnovica, postotak: Number(postotak), porez: omjer(osnovica, Number(postotak), 10_000) };
  }).sort((a, b) => a.naziv.localeCompare(b.naziv, "hr") || b.postotak - a.postotak);
}

export async function pregledajPotrosnju(knjige: Knjige, oznaka: string, danas: string): Promise<Izvjesce> {
  const p = (await postavkeZaRacune(knjige)) ?? odbij("Prvo ispunite podatke tvrtke"), mjesec = mjesecPotrosnje(oznaka);
  const racuni = await knjige.racuniPotrosnje(mjesec), redci = sastaviRetke(racuni, p), upozorenja: string[] = [];
  if (mjesec.do >= danas) upozorenja.push("Mjesec još traje, pa se iznosi mogu promijeniti.");
  if (redci.some((r) => !r.opcina)) upozorenja.push("U podacima tvrtke odaberite općinu ili grad u kojem prodajete piće.");
  if (redci.some((r) => r.osnovica < 0)) upozorenja.push("Ispravci su veći od prodaje, a obrazac ne prima minus. Ispravite obrazac za mjesec u kojem je izdan izvorni račun.");
  const konto = p.konta.porezNaPotrosnju, rucno = konto ? -zbroj((await knjige.rucnaKnjizenja(mjesec, [konto])).map((x) => Math.min(x.iznos, 0))) : 0;
  if (rucno) upozorenja.push(`Na kontu ${konto} temeljnicama je knjiženo još ${ispisi(rucno)} poreza. Toga nema na računima, pa ni u obrascu.`);
  return { mjesec, redci, objekata: zbroj(redci.map((r) => r.objekata)), osnovica: zbroj(redci.map((r) => r.osnovica)), porez: zbroj(redci.map((r) => r.porez)), naplaceno: zbroj(racuni.map((r) => r.porez)), racuni, upozorenja };
}

export function potrosnjaXml(d: Pick<Izvjesce, "mjesec" | "redci" | "objekata" | "osnovica" | "porez">, p: Postavke, izdanje: Izdanje): string {
  if (d.mjesec.od < "2023-01-01") odbij("Datoteka se može napraviti za razdoblja od 2023.");
  if (!d.redci.length) odbij("U podacima tvrtke upišite stopu poreza na potrošnju");
  const ispostava = p.ispostava ?? odbij("U podacima tvrtke upišite šifru ispostave Porezne uprave"), { ulica, broj } = razdvojiAdresu(p.adresa);
  const redci = d.redci.map((r, i) => {
    const opcina = r.opcina ?? odbij("U podacima tvrtke odaberite općinu ili grad u kojem prodajete piće");
    if (r.osnovica < 0) odbij("Ispravci su veći od prodaje, a obrazac ne prima minus");
    return el("Obracun", [
      el("RedniBroj", String(i + 1)), el("SifraOpcineGrada", opcina), el("NazivOpcineGrada", r.naziv.toLocaleUpperCase("hr")), el("BrojObjekata", String(r.objekata)),
      el("Osnovica", eura(r.osnovica)), el("Stopa", eura(r.postotak)), el("Porez", eura(r.porez)),
    ]);
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n${el("ObrazacPPMIPO", [
    metapodaci("Izvješće o obračunu poreza na potrošnju", "ObrazacPPMIPO-v1-0", izdanje),
    el("Zaglavlje", [
      el("Razdoblje", [el("DatumOd", d.mjesec.od), el("DatumDo", d.mjesec.do)]),
      el("Obveznik", [el("Naziv", niz(p.naziv, "Naziv tvrtke")), el("OIB", p.oib), el("Adresa", [el("Mjesto", niz(p.mjesto, "Mjesto")), el("Ulica", niz(ulica, "Ulica")), el("Broj", broj)])]),
      el("Ispostava", ispostava),
    ]),
    el("Tijelo", [el("Obracuni", redci), el("ObracuniUkupno", [el("UkBrojObjekata", String(d.objekata)), el("UkOsnovica", eura(d.osnovica)), el("UkPorez", eura(d.porez))])]),
  ], ` verzijaSheme="1.0" xmlns="${SHEME}/zahtjevi/ObrazacPPMIPO/v1-0"`)}\n`;
}
