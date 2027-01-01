import { odvojiZakljucna } from "./uvoz/zakljucna.ts";
import { ispisiDatum } from "./datum.ts";
import { randomUUID } from "node:crypto";
import { Prekrsaj } from "./knjige.ts";
import type { Centi, Knjige, Konto, NoviPartner, OdobreniPaket, Paket, Partner, Racun, Razdoblje, RedPaketa, Stavka } from "./knjige.ts";
import { ispisi } from "./iznos.ts";
import { izracunajRacun, izracunajUlazni, nadjiPredujmove, type NoviIzlazni, type NoviUlazni, postavkeZaRacune, type Pristojbe, sastaviIzlazni, sastaviUlazni } from "./racuni.ts";

export interface PrijedlogTemeljnice {
  datum: string;
  datumDokumenta?: string;
  opis: string;
  isprava: string;
  vrstaIsprave?: string;
  izvorniBroj?: string;
  prilozi?: string[];
  stavke: (Omit<Stavka, "partnerId"> & {
    partner?: string;
  })[];
}

export interface PrijedlogPartnera extends NoviPartner {
  oznaka: string;
}

export type PrijedlogRacuna = { partner: string } & (
  | ({ smjer: "izlazni" } & Omit<NoviIzlazni, "partnerId">)
  | ({ smjer: "ulazni" } & Omit<NoviUlazni, "partnerId">));

export interface KontrolniSaldo {
  naDan: string;
  konto: string;
  saldo: Centi;
}

interface Zajednicko {
  dokumentId?: string;
  izvor?: string;
  pitanje?: string;
}
export type NoviPrijedlog = Zajednicko & (
  | { vrsta: "konto"; podaci: Konto }
  | { vrsta: "partner"; podaci: PrijedlogPartnera }
  | { vrsta: "temeljnica"; podaci: PrijedlogTemeljnice }
  | { vrsta: "racun"; podaci: PrijedlogRacuna }
  | { vrsta: "saldo"; podaci: KontrolniSaldo });
export type Prijedlog = NoviPrijedlog & {
  rb: number;
  izostavljen: boolean;
  izmijenjen?: true;
};

export interface Nalaz {
  rb?: number;
  poruka: string;
}

export interface Pregled {
  temeljnica: number;
  racuna: number;
  konta: number;
  partnera: number;
  pitanja: number;
  duguje: Centi;
  razdoblje: Razdoblje | null;
  greske: Nalaz[];
  upozorenja: Nalaz[];
  salda: { naDan: string; konto: string; ocekivano: Centi; dobiveno: Centi }[];
}

export interface SadrzajPaketa {
  jedini: { vrsta: "izlazni" | "ulazni" | "temeljnica"; naziv: string; oznaka: string | null; datum: string } | null;
  iznos: Centi | null;
  pitanje: string | null;
}
export type PaketNaProvjeri = RedPaketa & SadrzajPaketa;

export function sadrzajPaketa(paket: Paket, partneri: Pick<Partner, "id" | "oib" | "naziv">[], pristojbe?: Pristojbe | null): SadrzajPaketa {
  const p = paket.prijedlozi.filter((x) => !x.izostavljen), racuni = p.flatMap((x) => (x.vrsta === "racun" ? [x.podaci] : [])), temeljnice = p.flatMap((x) => (x.vrsta === "temeljnica" ? [x.podaci] : []));
  const naziv = (o: string) => partneri.find((x) => x.id === o || x.oib === o)?.naziv ?? p.flatMap((x) => (x.vrsta === "partner" && (x.podaci.oznaka === o || x.podaci.oib === o) ? [x.podaci.naziv] : []))[0] ?? o;
  const [r] = racuni, [t] = temeljnice, jedan = racuni.length + temeljnice.length === 1;
  const zbroj = (x: Centi[]) => x.reduce((a, b) => a + b, 0);
  return {
    jedini: !jedan ? null : r ? { vrsta: r.smjer, naziv: naziv(r.partner), oznaka: r.smjer === "ulazni" ? r.oznaka : null, datum: r.datum } : { vrsta: "temeljnica", naziv: t!.opis, oznaka: t!.isprava, datum: t!.datum },
    iznos: racuni.length && !temeljnice.length && racuni.every((x) => x.smjer === r!.smjer) ? zbroj(racuni.map((x) => (x.smjer === "izlazni" ? izracunajRacun(x, pristojbe ?? undefined) : izracunajUlazni(x.stavke)).iznos))
      : temeljnice.length && !racuni.length && !paket.program ? zbroj(temeljnice.flatMap((x) => x.stavke.map((s) => s.duguje ?? 0))) : null,
    pitanje: p.find((x) => x.pitanje)?.pitanje ?? null,
  };
}

export async function pregledajPaket(knjige: Knjige, paket: Paket): Promise<{ pregled: Pregled; zaUpis: OdobreniPaket }> {
  const greske: Nalaz[] = [], upozorenja: Nalaz[] = [];
  const prijedlozi = paket.prijedlozi.filter((p) => !p.izostavljen);
  const konta = new Map((await knjige.konta()).map((k) => [k.broj, k.naziv])), novaKonta: Konto[] = [];
  const { zakljucenoDo } = await knjige.stanje();

  for (const p of prijedlozi) {
    if (p.vrsta !== "konto") continue;
    const ima = konta.get(p.podaci.broj);
    if (ima === undefined) novaKonta.push(p.podaci);
    else if (ima !== p.podaci.naziv) upozorenja.push({ rb: p.rb, poruka: `Konto ${p.podaci.broj} već postoji pod nazivom „${ima}”, pa ostaje taj naziv` });
    konta.set(p.podaci.broj, ima ?? p.podaci.naziv);
  }

  const postojeci = await knjige.partneri(), partneri = new Map<string, string>(), noviPartneri: Partner[] = [];
  const poOibu = new Map<string, string>();
  for (const x of postojeci) {
    partneri.set(x.id, x.id);
    if (x.oib) { poOibu.set(x.oib, x.id); partneri.set(x.oib, x.id); }
  }
  for (const p of prijedlozi) {
    if (p.vrsta !== "partner") continue;
    const { oznaka, ...podaci } = p.podaci, ima = podaci.oib && poOibu.get(podaci.oib);
    if (partneri.has(oznaka) && !(podaci.oib === oznaka)) greske.push({ rb: p.rb, poruka: `Oznaka partnera ${oznaka} pojavljuje se više puta` });
    const id = ima || randomUUID();
    if (!ima) noviPartneri.push({ drzava: "HR", ...podaci, id });
    if (podaci.oib) { poOibu.set(podaci.oib, id); partneri.set(podaci.oib, id); }
    partneri.set(oznaka, id);
  }

  const temeljnice: OdobreniPaket["temeljnice"] = [], salda = new Map<string, Map<string, Centi>>();
  const otisci = await knjige.otisciTemeljnica(), kontrole = [...new Set(prijedlozi.flatMap((p) => (p.vrsta === "saldo" ? [p.podaci.naDan] : [])))];
  for (const d of kontrole) salda.set(d, new Map((await knjige.brutoBilanca({ od: d, do: d })).map((r) => [r.konto, r.saldo])));
  let duguje = 0, od = "9999-12-31", kraj = "";
  for (const p of prijedlozi) {
    if (p.vrsta !== "temeljnica") continue;
    const t = p.podaci, ne = (poruka: string) => greske.push({ rb: p.rb, poruka });
    const d = t.stavke.reduce((a, s) => a + (s.duguje ?? 0), 0), pot = t.stavke.reduce((a, s) => a + (s.potrazuje ?? 0), 0);
    duguje += d;
    if (t.datum < od) od = t.datum;
    if (t.datum > kraj) kraj = t.datum;
    if (t.stavke.length < 2) ne("Temeljnica mora imati barem dvije stavke");
    if (d !== pot) ne(`Duguje ${ispisi(d)} i potražuje ${ispisi(pot)} nisu jednaki`);
    if (zakljucenoDo && t.datum <= zakljucenoDo) ne(`Datum ${ispisiDatum(t.datum)} je u zaključenom razdoblju`);
    const stavke = t.stavke.map(({ partner, ...s }): Stavka => {
      if (!konta.has(s.konto)) ne(`Konto ${s.konto} ne postoji ni u knjigama ni u paketu`);
      if (!s.duguje === !s.potrazuje) ne("Svaka stavka mora imati iznos na točno jednoj strani");
      if (!paket.program && ((s.duguje ?? 0) < 0 || (s.potrazuje ?? 0) < 0)) ne("Negativni iznosi dopušteni su samo u prijenosu iz drugog programa");
      const partnerId = partner === undefined ? undefined : partneri.get(partner);
      if (partner !== undefined && !partnerId) ne(`Partner ${partner} ne postoji ni u knjigama ni u paketu`);
      if (s.veza && !partnerId) ne(`Uz broj računa ${s.veza} nedostaje partner`);
      for (const [dan, m] of salda) if (t.datum <= dan) m.set(s.konto, (m.get(s.konto) ?? 0) + (s.duguje ?? 0) - (s.potrazuje ?? 0));
      return { ...s, partnerId };
    });
    const o = otisak(t.datum, t.isprava, d);
    if (otisci.has(o)) upozorenja.push({ rb: p.rb, poruka: `Možda je već knjiženo: isprava ${t.isprava} s istim datumom i iznosom` });
    otisci.add(o);
    const { izvorniBroj, ...ostalo } = t;
    const nova = { ...ostalo, stavke, dokumentId: p.dokumentId, izvor: p.izvor, uvoz: paket.program ? { program: paket.program, broj: izvorniBroj } : undefined };
    temeljnice.push(...(paket.program ? odvojiZakljucna([nova]) : [nova]));
  }

  const racuni = await provjeriRacune(knjige, prijedlozi, new Map([...postojeci, ...noviPartneri].map((x) => [x.id, x])), partneri, (rb, poruka) => greske.push({ rb, poruka }), (rb, poruka) => upozorenja.push({ rb, poruka }));
  for (const { rb, racun } of racuni) {
    const t = racun.temeljnica(racun.oznaka ?? "");
    if (zakljucenoDo && t.datum <= zakljucenoDo) greske.push({ rb, poruka: `Datum ${ispisiDatum(t.datum)} je u zaključenom razdoblju` });
    if (t.datum < od) od = t.datum;
    if (t.datum > kraj) kraj = t.datum;
    for (const s of t.stavke) {
      duguje += s.duguje ?? 0;
      if (!konta.has(s.konto)) greske.push({ rb, poruka: `Konto ${s.konto} ne postoji ni u knjigama ni u paketu` });
      for (const [dan, m] of salda) if (t.datum <= dan) m.set(s.konto, (m.get(s.konto) ?? 0) + (s.duguje ?? 0) - (s.potrazuje ?? 0));
    }
  }

  const razlike: Pregled["salda"] = [], ocekivana = new Map<string, Map<string, Centi>>();
  for (const p of prijedlozi) if (p.vrsta === "saldo") {
    const m = ocekivana.get(p.podaci.naDan) ?? new Map<string, Centi>();
    m.set(p.podaci.konto, (m.get(p.podaci.konto) ?? 0) + p.podaci.saldo);
    ocekivana.set(p.podaci.naDan, m);
  }
  for (const [naDan, m] of ocekivana)
    for (const konto of [...new Set([...m.keys(), ...salda.get(naDan)!.keys()])].sort()) {
      const ocekivano = m.get(konto) ?? 0, dobiveno = salda.get(naDan)!.get(konto) ?? 0;
      if (ocekivano === dobiveno) continue;
      razlike.push({ naDan, konto, ocekivano, dobiveno });
    }
  if (razlike.length) greske.push({ poruka: `Saldo se ne slaže s kontrolnim na ${razlike.length} konta` });
  if (paket.program && temeljnice.length && !kontrole.length) upozorenja.push({ poruka: "Prijenos nema kontrolna salda iz starog programa, pa se ne može potvrditi da je potpun" });
  if (!novaKonta.length && !noviPartneri.length && !temeljnice.length && !prijedlozi.some((p) => p.vrsta === "racun")) greske.push({ poruka: "Paket nema ništa za upis" });

  temeljnice.sort((a, b) => (a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : 0));
  return {
    pregled: {
      temeljnica: temeljnice.length, racuna: racuni.length, konta: novaKonta.length, partnera: noviPartneri.length, pitanja: prijedlozi.filter((p) => p.pitanje).length,
      duguje, razdoblje: kraj ? { od, do: kraj } : null, greske, upozorenja, salda: razlike,
    },
    zaUpis: { konta: novaKonta, partneri: noviPartneri, temeljnice, racuni: racuni.map((r) => r.racun) },
  };
}

async function provjeriRacune(knjige: Knjige, prijedlozi: Prijedlog[], poId: Map<string, Partner>, poOznaci: Map<string, string>, greska: (rb: number, poruka: string) => void, upozorenje: (rb: number, poruka: string) => void) {
  const svi = prijedlozi.filter((p) => p.vrsta === "racun");
  if (!svi.length) return [];
  const sve = { od: "0000-01-01", do: "9999-12-31" }, postavke = await postavkeZaRacune(knjige);
  const kljuc = (partnerId: string, r: { oznaka: string; datum: string }) => `${partnerId}/${r.datum.slice(0, 4)}/${r.oznaka}`;
  const upisani = new Set((await knjige.racuni("ulazni", sve)).filter((r) => !r.storniran).map((r) => kljuc(r.partnerId, r)));
  const zadnji = new Map<string, string>();
  for (const r of await knjige.racuni("izlazni", sve)) if (r.datum > (zadnji.get(r.datum.slice(0, 4)) ?? "")) zadnji.set(r.datum.slice(0, 4), r.datum);
  const predujmovi = new Map<string, Racun>(), otvoreni = svi.some((p) => p.podaci.smjer === "izlazni") ? await knjige.otvoreniPredujmovi() : [];
  const ishod = [];
  for (const p of svi) {
    const { partner: oznaka, ...n } = p.podaci, partner = poId.get(poOznaci.get(oznaka) ?? "");
    if (!partner) {
      greska(p.rb, `Partner ${oznaka} ne postoji ni u knjigama ni u paketu`);
      continue;
    }
    try {
      const izvorni = n.ispravlja ? await knjige.racun(n.ispravlja) : null;
      if (n.ispravlja && izvorni?.partnerId !== partner.id) throw new Prekrsaj("KN005", "Račun koji se ispravlja ne postoji kod tog partnera");
      if (n.smjer === "izlazni") for (const r of await nadjiPredujmove(knjige, n)) if (!predujmovi.has(r.id)) predujmovi.set(r.id, r);
      const racun = n.smjer === "izlazni" ? sastaviIzlazni(postavke, partner, izvorni, n, [...predujmovi.values()]) : sastaviUlazni(postavke, partner, izvorni, n);
      racun.prije?.forEach((x) => predujmovi.get(x.ispravlja!)!.ispravci.push({ id: "", oznaka: "", iznos: x.iznos }));
      const nezatvoren = n.smjer === "izlazni" && !n.predujam && !n.predujmovi?.length && !n.ispravlja && otvoreni.find((o) => o.partnerId === partner.id);
      if (nezatvoren) upozorenje(p.rb, `Kupac je platio predujam ${nezatvoren.oznaka}, preostalo ${ispisi(nezatvoren.preostalo)}. Ako je za ovu isporuku, navedite ga u predujmovi`);
      if (n.smjer === "ulazni") {
        const k = kljuc(partner.id, n);
        if (upisani.has(k)) greska(p.rb, `Račun ${n.oznaka} tog dobavljača već je upisan`);
        upisani.add(k);
      } else if (n.datum < (zadnji.get(n.datum.slice(0, 4)) ?? "")) greska(p.rb, "Datum računa ne može biti prije zadnjeg izdanog računa");
      ishod.push({ rb: p.rb, racun: { ...racun, dokumentId: p.dokumentId, izvor: p.izvor } });
    } catch (e) {
      if (!(e instanceof Prekrsaj)) throw e;
      greska(p.rb, e.message);
    }
  }
  return ishod.sort((a, b) => (a.racun.datum < b.racun.datum ? -1 : a.racun.datum > b.racun.datum ? 1 : a.rb - b.rb));
}

export const otisak = (datum: string, isprava: string, duguje: Centi) => `${datum}|${isprava}|${duguje}`;
