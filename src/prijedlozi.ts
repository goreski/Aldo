import type { Knjige } from "./knjige.ts";
import type { Modul } from "./moduli.ts";

export interface Ponuda {
  vrijednost: string;
  opis?: string;
}

export const POLJA_PRIJEDLOGA = {
  "opis-temeljnice": ["financijsko"],
  "opis-izlaznog": ["fakturiranje"], "opis-ulaznog": ["partneri"], jedinica: [], kpd: ["fakturiranje"], odredba: ["fakturiranje"], mjesto: [],
  "osoba-naloga": ["novac"], "svrha-naloga": ["novac"],
  odrediste: ["putni"], "svrha-puta": ["putni"], automobil: ["putni"], relacija: ["putni"], "trosak-puta": ["putni"],
  "radno-mjesto": ["place", "kadrovska"], opcina: ["place"], "opcina-rada": ["place"], obustava: ["place"],
  drzavljanstvo: ["kadrovska"], obrazovanje: ["kadrovska"], "mjesto-rada": ["kadrovska"], uvjerenje: ["kadrovska"],
  "naziv-imovine": ["imovina"], "mjesto-imovine": ["imovina"],
} satisfies Record<string, Modul[]>;
export type PoljePrijedloga = keyof typeof POLJA_PRIJEDLOGA;

export async function prijedlozi(knjige: Knjige, polje: PoljePrijedloga, nedostupni: Modul[]): Promise<Ponuda[]> {
  const smije = (m: readonly Modul[]) => !m.length || m.some((x) => !nedostupni.includes(x));
  if (!smije(POLJA_PRIJEDLOGA[polje])) return [];
  const raniji = await knjige.ranijiUnosi(polje);
  if (polje !== "osoba-naloga") return raniji;
  const osobe = smije(["place", "kadrovska"]) ? await knjige.osobe() : [];
  const svi = new Map<string, Ponuda>();
  for (const p of [...(await knjige.partneri()).map((x) => ({ vrijednost: x.naziv, opis: x.oib })), ...osobe.map((o) => ({ vrijednost: `${o.ime} ${o.prezime}` })), ...raniji]) if (!svi.has(p.vrijednost)) svi.set(p.vrijednost, p);
  return [...svi.values()];
}
