import { z } from "zod";
import { type Dopuna, DOPUNE, type NovaDopuna, type RedDopune, type VrstaDopune } from "../dopune.ts";
import { type Knjige, Prekrsaj } from "../knjige.ts";
import type { Modul } from "../moduli.ts";

const neobavezno = (s: z.ZodType) => s.safeParse(undefined).success;

export function opusti<S extends z.ZodType>(s: S): S {
  const o = s instanceof z.ZodObject
    ? z.object(Object.fromEntries(Object.entries(s.shape as Record<string, z.ZodType>).map(([k, p]) => [k, neobavezno(p) ? p : opusti(p).optional().describe([p.description, "Obavezno, izostavite ako podatka nema"].filter(Boolean).join(". "))])))
    : s instanceof z.ZodArray ? z.array(opusti(s.element as z.ZodType)).max(2000) : s;
  return (o === s || !s.description ? o : o.describe(s.description)) as S;
}

export const jeObjekt = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
export const spoji = (a: Record<string, unknown>, b: Record<string, unknown>): Record<string, unknown> =>
  Object.entries(b).reduce((o, [k, v]) => (v === undefined ? o : { ...o, [k]: jeObjekt(v) && jeObjekt(o[k]) ? spoji(o[k], v) : v }), a);

export function stoNedostaje(s: z.ZodType, v: unknown, put = ""): string[] {
  if (v === undefined) return neobavezno(s) ? [] : [put];
  const dio = (k: string | number) => (put ? `${put}.${k}` : `${k}`);
  if (s instanceof z.ZodObject) return Object.entries(s.shape as Record<string, z.ZodType>).flatMap(([k, p]) => stoNedostaje(p, (v as Record<string, unknown>)[k], dio(k)));
  if (s instanceof z.ZodArray) return (v as unknown[]).length ? (v as unknown[]).flatMap((x, i) => stoNedostaje(s.element as z.ZodType, x, dio(i + 1))) : [put];
  return [];
}

export const dopunaId = z.uuid().optional().describe("Id iz dopune_popis, kad šaljete podatak koji je prije nedostajao. Ostalo ne treba ponavljati");
export const UZ_DOPUNU = "Kad obavezan podatak nemate, izostavite ga i ne izmišljajte: prijedlog se spremi, a osoba ga dopuni na ekranu Provjera";
export interface ZaDopunu { id: string; nedostaje: string[] }
type SDopunom<T> = T & { dopunaId?: string };

export async function razvrstaj<T extends object>(
  knjige: Knjige, agentId: string, vrsta: VrstaDopune, shema: z.ZodObject & z.ZodType<T>, zapisi: SDopunom<T>[],
  uz: { uredi?: (x: T) => T; jos?: (x: T) => string[]; opis?: (x: T) => Pick<NovaDopuna, "pitanje" | "dokumentId"> & { podaci?: Record<string, unknown> } } = {},
): Promise<{ puni: T[]; spremi: () => Promise<ZaDopunu[]> }> {
  const prije = zapisi.some((x) => x.dopunaId) ? new Map((await knjige.dopune()).map((d) => [d.id, d])) : new Map<string, Dopuna>();
  const puni: T[] = [], gotove: string[] = [], nove: (NovaDopuna & { id?: string })[] = [];
  for (const { dopunaId: id, ...poslano } of zapisi) {
    const stara = id === undefined ? undefined : prije.get(id);
    if (id !== undefined && stara?.vrsta !== vrsta) throw new Prekrsaj("KN007", "Prijedlog za dopunu ne postoji. Možda ga je osoba već spremila ili odbacila");
    const spojeno = spoji(stara?.podaci ?? {}, poslano) as T, x = uz.uredi?.(spojeno) ?? spojeno;
    const nedostaje = [...new Set([...stoNedostaje(shema, x), ...(uz.jos?.(x) ?? [])])];
    if (nedostaje.length) {
      if ("id" in x && x.id) throw new Prekrsaj("KN004", `Uz id pošaljite sve podatke. Nedostaje: ${nedostaje.join(", ")}`);
      const { podaci = x as Record<string, unknown>, pitanje = stara?.pitanje ?? undefined, dokumentId = stara?.dokumentId ?? undefined } = uz.opis?.(x) ?? {};
      nove.push({ id, vrsta, podaci, nedostaje, pitanje, dokumentId });
    } else {
      puni.push(Object.fromEntries(Object.entries(x).filter(([k]) => k in shema.shape)) as T);
      if (id) gotove.push(id);
    }
  }
  return {
    puni,
    spremi: async () => {
      const ishod: ZaDopunu[] = [];
      for (const id of gotove) await knjige.obrisiDopunu(id);
      for (const d of nove) ishod.push({ id: await knjige.spremiDopunu(d, agentId), nedostaje: d.nedostaje });
      return ishod;
    },
  };
}
export const uzDopune = <O extends object>(o: O, zaDopunu: ZaDopunu[]) => (zaDopunu.length ? { ...o, zaDopunu, poruka: "Spremljeno za dopunu. Recite osobi što nedostaje i da to upiše na ekranu Provjera" } : o);

const PLACA = ["bruto", "osnovna", "iban", "nizaStopa", "visaStopa", "kodDrugih", "obustave", "neoporezivo"];
export const vidiDopunu = (d: Pick<Dopuna, "vrsta" | "podaci">, nedostupni: Modul[]): boolean => {
  const moduli: readonly Modul[] = DOPUNE[d.vrsta].moduli;
  return (!moduli.length || moduli.some((m) => !nedostupni.includes(m))) && !(nedostupni.includes("place") && PLACA.some((k) => k in d.podaci && (d.vrsta === "radnik" || d.vrsta === "osoba")));
};
const naslov = ({ vrsta, podaci }: Dopuna): string => {
  const p = podaci as Record<string, any>;
  const dijelovi = { osoba: [p.ime, p.prezime], radnik: [p.ime, p.prezime], sredstvo: [p.naziv], odsutnost: [p.sifra], ulaganje: [p.oznaka], nekretnina: [p.naziv], najam: [p.najmoprimac], najamnina: [p.opis], gost: [p.oznaka], putni: [p.nalog?.odrediste], obracun: [], roba: [p.opis], ulazni: [p.partnerNaziv, p.oznaka], izlazni: [p.partnerNaziv], temeljnica: [p.opis] }[vrsta];
  return dijelovi.filter(Boolean).join(" ").slice(0, 100);
};
export const redDopune = (d: Dopuna): RedDopune => ({ id: d.id, vrsta: d.vrsta, nedostaje: d.nedostaje, predlozio: d.predlozio, kada: d.kada, naslov: naslov(d) });
