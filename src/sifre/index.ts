import { DRZAVE_JOPPDA, nazivDrzave, SVE_DRZAVE } from "../drzave.ts";
import { sifrePod } from "../obrasci/gfiPod.ts";
import { ISTI_NAZIV, sveOpcine } from "../stopeDohotka.ts";
import { poSlicnosti, proizvodi } from "./kpd.ts";
import { NACINI_ISPLATE, NEOPOREZIVI, PODNOSITELJI, POTPORE, PRIMICI, STJECATELJI } from "./joppd.ts";

export interface Sifra {
  id: string;
  naziv: string;
  opis?: string;
  nizaStopa?: number;
  visaStopa?: number;
}

export const KATALOZI = {
  opcine: "općine i gradovi za JOPPD, sa stopama poreza na dohodak",
  nerezidenti: "države prebivališta za JOPPD, upisuju se umjesto općine osobi koja živi izvan Hrvatske",
  drzave: "dvoslovne oznake država",
  podnositelji: "JOPPD, prilog 1: oznaka podnositelja",
  stjecatelji: "JOPPD, prilog 2: stjecatelj primitka ili osiguranik, polje 6.1",
  primici: "JOPPD, prilog 3: primitak ili obveza doprinosa, polje 6.2",
  neoporezivi: "JOPPD, prilog 4: neoporezivi primitak, polje 15.1",
  "nacini-isplate": "JOPPD, prilog 5: način isplate, polje 16.1",
  potpore: "JOPPD, prilog 6: socijalne potpore",
  djelatnosti: "djelatnosti po NKD-u 2025.",
  kpd: "KPD 2025, roba i usluge za stavke računa i cjenik",
} as const;
export type Katalog = keyof typeof KATALOZI;

const poNazivu = (a: Sifra, b: Sifra) => a.naziv.localeCompare(b.naziv, "hr");
const IZVORI: Record<Katalog, (godina: number) => Sifra[]> = {
  opcine: (g) => sveOpcine(g).map((o) => ({ id: o.sifra, naziv: o.naziv, ...(ISTI_NAZIV[o.sifra] && { opis: ISTI_NAZIV[o.sifra] }), nizaStopa: o.niza, visaStopa: o.visa })),
  nerezidenti: () => DRZAVE_JOPPDA.map((d) => ({ id: d.sifra, naziv: nazivDrzave(d.id) })).sort(poNazivu),
  drzave: () => SVE_DRZAVE.map((d) => ({ id: d.id, naziv: nazivDrzave(d.id) })).sort(poNazivu),
  podnositelji: () => PODNOSITELJI, stjecatelji: () => STJECATELJI, primici: () => PRIMICI, neoporezivi: () => NEOPOREZIVI, "nacini-isplate": () => NACINI_ISPLATE, potpore: () => POTPORE,
  djelatnosti: () => sifrePod().nkd,
  kpd: (g) => proizvodi(g),
};

export const cisto = (t: string) => t.toLocaleLowerCase("hr").replace(/đ/g, "d").normalize("NFD").replace(/\p{M}/gu, "");
export function sifre(katalog: Katalog, godina: number, trazi?: string): Sifra[] {
  const sve = IZVORI[katalog](godina), rijeci = cisto(trazi ?? "").split(/\s+/).filter(Boolean);
  if (katalog === "kpd" && rijeci.length) return poSlicnosti(sve, rijeci, cisto);
  const nadjene = sve.filter((s) => { const t = cisto(`${s.naziv} ${s.opis ?? ""}`); return rijeci.every((r) => t.includes(r) || s.id.toLowerCase().startsWith(r)); });
  const pocinje = (s: Sifra) => !rijeci.length || cisto(s.naziv).startsWith(rijeci[0]!);
  return [...nadjene.filter(pocinje), ...nadjene.filter((s) => !pocinje(s))];
}
