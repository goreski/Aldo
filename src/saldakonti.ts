import { type Centi, type Knjige, type NovaTemeljnica, Prekrsaj, type Stavka, type StavkaBezRacuna, type Temeljnica } from "./knjige.ts";
import { kontaPoreza } from "./pdv.ts";
import type { Postavke } from "./racuni.ts";

export const skupinePartnera = (p: Postavke | null | undefined): string[] => [...new Set([p?.konta.kupci, p?.konta.dobavljaci].flatMap((k) => (k ? [k.slice(0, 2)] : [])))];

export interface RazlikaKonta {
  konto: string;
  saldo: Centi;
  otvoreno: Centi;
  koliko: number;
  stavke: StavkaBezRacuna[];
}
const NAJVISE = 200;
const odbij = (poruka: string): never => { throw new Prekrsaj("KN004", poruka); };
const iznos = (s: StavkaBezRacuna) => s.duguje - s.potrazuje;

export async function razlikeOtvorenih(knjige: Knjige, naDan: string): Promise<RazlikaKonta[]> {
  const p = await knjige.postavke();
  if (!p) return [];
  const { salda, stavke } = await knjige.bezRacuna(naDan, skupinePartnera(p), [p.konta.kupci, p.konta.dobavljaci]);
  return salda.flatMap(({ konto, saldo }) => {
    const ostale: StavkaBezRacuna[] = [], poIznosu = new Map<Centi, StavkaBezRacuna[]>();
    for (const s of stavke) if (s.konto === konto) {
      const suprotne = poIznosu.get(-iznos(s));
      if (suprotne?.length) { ostale.splice(ostale.indexOf(suprotne.pop()!), 1); continue; }
      poIznosu.set(iznos(s), [...(poIznosu.get(iznos(s)) ?? []), s]);
      ostale.push(s);
    }
    const razlika = ostale.reduce((a, s) => a + iznos(s), 0);
    return razlika ? [{ konto, saldo, otvoreno: saldo - razlika, koliko: ostale.length, stavke: ostale.toReversed().slice(0, NAJVISE) }] : [];
  });
}

export const proknjiziRucno = async (knjige: Knjige, n: RucnaTemeljnica) => knjige.proknjizi(await provjeriRucnu(knjige, n));

export async function zaIspravak(knjige: Knjige, id: string): Promise<Temeljnica> {
  const t = await knjige.temeljnica(id);
  if (!t) throw new Prekrsaj("KN007", "Temeljnica ne postoji");
  if (t.storno) throw new Prekrsaj("KN005", "Storno se ne može ispraviti");
  if (t.storniranaS) throw new Prekrsaj("KN005", "Temeljnica je već stornirana");
  if (t.nastala) throw new Prekrsaj("KN005", "Temeljnica je nastala na drugom ekranu, pa se ispravlja ondje");
  return t;
}

export const NACINI_ISPRAVKA = { storno: "Storno i nova temeljnica", iznosi: "Samo ispravi iznose" } as const;
export type NacinIspravka = keyof typeof NACINI_ISPRAVKA;

export const UMJESTO_IZNOSA = ". Odaberite storno i novu temeljnicu";

export async function zaprekaIznosa(knjige: Knjige, t: Temeljnica, danas: string): Promise<string | null> {
  if (t.godina !== Number(danas.slice(0, 4))) return "Samo iznosi mogu se ispraviti jedino u tekućoj godini";
  const { zakljucenoDo } = await knjige.stanje(), p = await knjige.postavke();
  if (zakljucenoDo && t.datum <= zakljucenoDo) return "Razdoblje temeljnice je zaključeno";
  if (t.stavke.some((s) => s.duguje < 0 || s.potrazuje < 0)) return "Temeljnica ima negativne iznose iz drugog programa";
  const { prijava, izvod } = await knjige.ovisiOIznosima(t.id, p ? kontaPoreza(p) : []);
  return prijava ? `Iznosi su već u zaključenoj prijavi PDV-a za ${prijava}` : izvod ? `Temeljnica je povezana s proknjiženim izvodom ${izvod}` : null;
}

export async function ispraviIznose(knjige: Knjige, temeljnicaId: string, razlog: string, n: RucnaTemeljnica & { verzija?: number }, danas: string) {
  const t = await zaIspravak(knjige, temeljnicaId), zapreka = await zaprekaIznosa(knjige, t, danas);
  if (zapreka) throw new Prekrsaj("KN005", zapreka + UMJESTO_IZNOSA);
  const ostalo = (x: Pick<Temeljnica, "datum" | "opis" | "isprava"> & { datumDokumenta?: string | null; stavke: RucnaTemeljnica["stavke"] }) =>
    JSON.stringify([x.datum, x.datumDokumenta ?? t.datumDokumenta ?? t.datum, x.opis, x.isprava, x.stavke.map((s) => [s.konto, s.partnerId ?? null, s.veza ?? null, s.datumRacuna ?? null, s.dospijece ?? null])]);
  if (ostalo(n) !== ostalo({ ...t, stavke: t.stavke.map(({ razlog: _, ...s }) => s) })) odbij("Promijenjeno je više od iznosa. Odaberite storno i novu temeljnicu");
  return knjige.ispraviIznose({ temeljnicaId, verzija: n.verzija ?? t.ispravci.length, razlog, ispravioId: n.odobrioId, prilozi: n.prilozi, iznosi: n.stavke.map((s) => ({ duguje: s.duguje ?? 0, potrazuje: s.potrazuje ?? 0 })) });
}

export async function ispraviTemeljnicu(knjige: Knjige, temeljnicaId: string, razlog: string, n: RucnaTemeljnica) {
  const t = await zaIspravak(knjige, temeljnicaId), { zakljucenoDo } = await knjige.stanje();
  const ispravna = await provjeriRucnu(knjige, { ...n, ...(t.dokumentId && { dokumentId: t.dokumentId }), ...(t.izvor && { izvor: t.izvor }), prilozi: [...t.prilozi.map((d) => d.id), ...(n.prilozi ?? [])] });
  return knjige.ispravi({ temeljnicaId, razlog, ispravna, datumStorna: zakljucenoDo && t.datum <= zakljucenoDo ? n.datum : t.datum });
}

type RucnaTemeljnica = Omit<NovaTemeljnica, "stavke"> & { stavke: (Omit<Stavka, "veza"> & { veza?: string | null })[] };
async function provjeriRucnu(knjige: Knjige, n: RucnaTemeljnica): Promise<NovaTemeljnica> {
  const ima = n.stavke.some((s) => s.partnerId), skupine = ima ? skupinePartnera(await knjige.postavke()) : [], partneri = new Set(ima ? (await knjige.partneri()).map((x) => x.id) : []);
  const stavke = n.stavke.map((s): Stavka => {
    if (!s.partnerId) return s.veza || s.datumRacuna || s.dospijece ? odbij(`Uz broj računa ili dospijeće na kontu ${s.konto} nedostaje partner`) : { ...s, veza: undefined };
    if (!partneri.has(s.partnerId)) odbij("Partner ne postoji");
    if (s.dospijece && s.datumRacuna && s.dospijece < s.datumRacuna) odbij("Dospijeće ne može biti prije datuma računa");
    return { ...s, veza: s.veza ?? (s.veza !== null && skupine.includes(s.konto.slice(0, 2)) ? `Bez računa, ${n.isprava}` : undefined) };
  });
  return { ...n, stavke };
}
