import { ispisiDatum } from "./datum.ts";
import { ispisi } from "./iznos.ts";
import type { Centi, Knjige, OtvorenaStavka, Partner, Razdoblje, Stavka } from "./knjige.ts";
import { Prekrsaj } from "./knjige.ts";
import { DANA_RAZLIKE, pomakni, prepoznaj, type Prepoznato, type Temeljnica } from "./prepoznavanje.ts";

export interface NovaStavkaIzvoda {
  datum: string;
  iznos: Centi;
  partner?: string;
  iban?: string;
  poziv?: string;
  opis?: string;
  referenca?: string;
}

export interface NoviIzvod {
  iban: string;
  broj: string;
  od: string;
  do: string;
  pocetno: Centi;
  zavrsno: Centi;
  stavke: NovaStavkaIzvoda[];
}

export interface Dio {
  konto: string;
  partnerId?: string;
  veza?: string;
  iznos: Centi;
}

export interface Raspored {
  dijelovi: Dio[];
  izvor: "aldo" | "agent" | "osoba";
  provjeri: boolean;
  razlog?: string;
  temeljnica?: Temeljnica;
  novo?: boolean;
}

export interface StavkaIzvoda extends NovaStavkaIzvoda {
  rb: number;
  raspored: Raspored | null;
}

export interface RedIzvoda extends Omit<NoviIzvod, "stavke"> {
  id: string;
  konto: string;
  stavaka: number;
  bezKonta: number;
  zaProvjeru: number;
  vecProknjizeno: number;
  gotov: boolean;
  dokumentId: string | null;
  proknjizio: string | null;
  proknjizeno: string | null;
}

export interface Izvod extends RedIzvoda {
  stavke: StavkaIzvoda[];
  temeljnice: { id: string; oznaka: string; datum: string }[];
}

const cisto = (t: string) => t.toLowerCase().replace(/đ/g, "d").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const bezOblika = (t: string) => cisto(t).replace(/\b(d\.?\s*o\.?\s*o|j\.?\s*d\.?\s*o\.?\s*o|d\.?\s*d|gmbh|ltd|obrt)\b\.?/g, "").replace(/[^a-z0-9]/g, "");
const slova = (t: string) => cisto(t).replace(/[^a-z0-9]/g, "");

export const kljucStavke = (s: NovaStavkaIzvoda): string =>
  `${s.iznos > 0 ? "+" : "-"}${s.iban ?? cisto(`${s.partner ?? ""} ${s.opis ?? ""}`).replace(/[\d\W_]+/g, " ").trim()}`;

export interface Znanje {
  partneri: Partner[];
  otvorene: OtvorenaStavka[];
  ranije: Map<string, Dio>;
}

export function predlozi(stavke: NovaStavkaIzvoda[], z: Znanje): (Raspored | null)[] {
  const otvorene = z.otvorene.map((o) => ({ ...o }));
  return stavke.map((s) => {
    const r = predlozak(s, { ...z, otvorene });
    for (const d of r?.dijelovi ?? []) {
      const o = d.veza && otvorene.find((x) => x.konto === d.konto && x.partnerId === d.partnerId && x.veza === d.veza);
      if (o) o.saldo -= d.iznos;
    }
    return r;
  });
}

function predlozak(s: NovaStavkaIzvoda, z: Znanje): Raspored | null {
  const ranije = z.ranije.get(kljucStavke(s)), naziv = s.partner && bezOblika(s.partner);
  const poNazivu = naziv ? z.partneri.filter((p) => bezOblika(p.naziv) === naziv) : [];
  const partnerId = (s.iban && z.partneri.find((p) => p.iban === s.iban)?.id) || ranije?.partnerId || (poNazivu.length === 1 ? poNazivu[0]!.id : undefined);
  const smjer = z.otvorene.filter((o) => o.saldo && Math.sign(o.saldo) === Math.sign(s.iznos)), njegove = smjer.filter((o) => o.partnerId === partnerId);
  const dio = (o: OtvorenaStavka, iznos = o.saldo): Dio => ({ konto: o.konto, partnerId: o.partnerId, veza: o.veza, iznos });
  const aldo = (dijelovi: Dio[], provjeri: boolean, razlog: string): Raspored => ({ dijelovi, izvor: "aldo", provjeri, razlog });
  const zbroj = (o: OtvorenaStavka[]) => o.reduce((a, x) => a + x.saldo, 0);

  const poPozivu = (partnerId ? njegove : smjer).filter((o) => spominje(s, o.veza.replace(/\/\d{4}$/, "")));
  if (poPozivu.length && zbroj(poPozivu) === s.iznos) return aldo(poPozivu.map((o) => dio(o)), false, "Broj računa i iznos se slažu");
  if (poPozivu.length === 1 && Math.abs(s.iznos) < Math.abs(poPozivu[0]!.saldo)) return aldo([dio(poPozivu[0]!, s.iznos)], true, "Broj računa se slaže, a plaćen je dio iznosa");
  if (partnerId) {
    const isti = njegove.filter((o) => o.saldo === s.iznos);
    if (isti.length) return aldo([dio(isti[0]!)], isti.length > 1, isti.length > 1 ? "Partner ima više računa s istim iznosom, uzet je najstariji" : "Partner i iznos se slažu");
    if (njegove.length && zbroj(njegove) === s.iznos) return aldo(njegove.map((o) => dio(o)), false, "Zbroj svih otvorenih računa partnera");
    if (njegove.length && Math.abs(s.iznos) < Math.abs(zbroj(njegove))) {
      let ostalo = s.iznos;
      const dijelovi: Dio[] = [];
      for (const o of njegove) {
        if (!ostalo) break;
        const iznos = Math.abs(o.saldo) < Math.abs(ostalo) ? o.saldo : ostalo;
        dijelovi.push(dio(o, iznos));
        ostalo -= iznos;
      }
      return aldo(dijelovi, true, "Najstariji otvoreni računi partnera");
    }
    if (njegove.length) return null;
  } else {
    const isti = smjer.filter((o) => o.saldo === s.iznos);
    if (isti.length === 1) return aldo([dio(isti[0]!)], true, "Jedini otvoreni račun s tim iznosom");
  }
  return ranije ? aldo([{ konto: ranije.konto, partnerId: ranije.partnerId, iznos: s.iznos }], false, "Kao na ranijem izvodu") : null;
}

function spominje(s: NovaStavkaIzvoda, oznaka: string): boolean {
  if (s.poziv && slova(s.poziv.replace(/^HR\d{2}\s*/i, "")) === slova(oznaka)) return true;
  const uzorak = new RegExp(`(?<![\\p{L}\\p{N}-])${cisto(oznaka).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}-])`, "u");
  return slova(oznaka).length >= 3 && [s.poziv?.replace(/^HR\d{2}\s*/i, ""), s.opis].some((t) => t && uzorak.test(cisto(t)));
}

const odbij = (poruka: string): never => { throw new Prekrsaj("KN004", poruka); };
export const zbrojDijelova = (d: Dio[]) => d.reduce((a, x) => a + x.iznos, 0);

export function provjeriIzvod(n: NoviIzvod): void {
  const promet = n.stavke.reduce((a, s) => a + s.iznos, 0);
  if (n.pocetno + promet !== n.zavrsno) odbij(`Izvod ${n.broj} nije potpun: početno stanje ${ispisi(n.pocetno)} i promet ${ispisi(promet)} ne daju završno ${ispisi(n.zavrsno)}`);
  if (n.od > n.do || n.stavke.some((s) => s.datum < n.od || s.datum > n.do)) odbij(`Na izvodu ${n.broj} datumi stavki nisu unutar razdoblja izvoda`);
  if (n.stavke.some((s) => !s.iznos)) odbij(`Na izvodu ${n.broj} ima stavka bez iznosa`);
}

async function znanje(knjige: Knjige, naDan: string): Promise<Znanje> {
  const rasporedeno = new Map<string, Centi>(), k = (x: { konto: string; partnerId?: string; veza?: string }) => `${x.konto}/${x.partnerId}/${x.veza}`;
  for (const d of await knjige.neproknjizeniDijelovi()) if (d.veza) rasporedeno.set(k(d), (rasporedeno.get(k(d)) ?? 0) + d.iznos);
  return {
    partneri: await knjige.partneri(), ranije: await knjige.ranijiRaspored(),
    otvorene: (await knjige.otvoreneStavke(naDan)).map((o) => ({ ...o, saldo: o.saldo - (rasporedeno.get(k(o)) ?? 0) })),
  };
}

export async function kontoRacuna(knjige: Knjige, iban: string): Promise<string | undefined> {
  const p = await knjige.postavke();
  return (await knjige.izvodi()).find((i) => i.iban === iban)?.konto ?? (p?.iban === iban ? p.konta.banka : undefined);
}

async function vecUKnjigama(knjige: Knjige, i: Omit<NoviIzvod, "stavke"> & { konto: string; id?: string; stavke: StavkaIzvoda[] }): Promise<Map<number, Prepoznato>> {
  const r = { od: pomakni(i.od, -DANA_RAZLIKE), do: pomakni(i.do, DANA_RAZLIKE) };
  return prepoznaj(i, await knjige.knjizenjaRacuna(i.konto, r), await knjige.rijeseneStavke(i.konto, r, i.id));
}
const kaoProknjizeno = (p: Prepoznato): Raspored => ({ dijelovi: [], izvor: "aldo", ...p });

export async function dodajIzvod(knjige: Knjige, korisnikId: string, n: NoviIzvod, uz: { konto?: string; dokumentId?: string } = {}): Promise<string> {
  provjeriIzvod(n);
  const konto = uz.konto ?? await kontoRacuna(knjige, n.iban) ?? odbij(`Račun ${n.iban} još nema konto. Odaberite na kojem se kontu vodi`);
  const stavke = n.stavke.map((s, i): StavkaIzvoda => ({ ...s, rb: i + 1, raspored: null })), vec = await vecUKnjigama(knjige, { ...n, konto, stavke });
  for (const s of stavke) if (vec.has(s.rb)) s.raspored = kaoProknjizeno(vec.get(s.rb)!);
  const nove = stavke.filter((s) => !s.raspored), raspored = predlozi(nove, await znanje(knjige, n.do));
  for (const [i, s] of nove.entries()) s.raspored = raspored[i]!;
  return knjige.spremiIzvod({ ...n, konto, dokumentId: uz.dokumentId, stavke }, korisnikId);
}

const nadji = async (knjige: Knjige, id: string): Promise<Izvod> => {
  const i = await knjige.izvod(id);
  if (!i) throw new Prekrsaj("KN007", "Izvod ne postoji");
  return i;
};

export async function rasporedi(knjige: Knjige, id: string, izvor: "agent" | "osoba", stavke: { rb: number; dijelovi: Dio[]; temeljnicaId?: string; razlog?: string; provjeri?: boolean }[]): Promise<void> {
  const i = await nadji(knjige, id), konta = new Set((await knjige.konta()).map((k) => k.broj)), partneri = new Set((await knjige.partneri()).map((p) => p.id));
  const raspored = new Map<number, Raspored | null>(), vec = i.proknjizeno ? new Map() : await vecUKnjigama(knjige, i);
  for (const { rb, dijelovi, temeljnicaId, razlog, provjeri } of stavke) {
    const s = i.stavke.find((x) => x.rb === rb) ?? odbij(`Na izvodu nema stavke ${rb}`);
    for (const d of dijelovi) {
      if (!konta.has(d.konto)) throw new Prekrsaj("KN007", `Konto ${d.konto} ne postoji`);
      if (d.konto === i.konto) odbij(`Stavka ${rb}: konto ${d.konto} je sam račun u banci`);
      if (d.partnerId && !partneri.has(d.partnerId)) throw new Prekrsaj("KN007", `Stavka ${rb}: partner ne postoji`);
      if (d.veza && !d.partnerId) odbij(`Stavka ${rb}: uz broj računa nedostaje partner`);
      if (!d.iznos) odbij(`Stavka ${rb}: iznos ne može biti nula`);
    }
    if (dijelovi.length && zbrojDijelova(dijelovi) !== s.iznos) odbij(`Stavka ${rb}: raspoređeno je ${ispisi(zbrojDijelova(dijelovi))}, a na izvodu je ${ispisi(s.iznos)}`);
    if (temeljnicaId && dijelovi.length) odbij(`Stavka ${rb}: već je proknjižena, pa joj ne treba konto`);
    const zajednicko = { dijelovi, izvor, provjeri: izvor === "agent" && !!provjeri, razlog: razlog || undefined };
    if (temeljnicaId) raspored.set(rb, { ...zajednicko, temeljnica: { id: temeljnicaId, oznaka: "" } });
    else raspored.set(rb, dijelovi.length ? { ...zajednicko, novo: (izvor === "osoba" && (!!s.raspored?.temeljnica || !!s.raspored?.novo || vec.has(rb))) || undefined } : null);
  }
  await provjeriTemeljnice(knjige, i, raspored);
  await knjige.spremiRaspored(id, raspored);
}

async function provjeriTemeljnice(knjige: Knjige, i: Izvod, novi: Map<number, Raspored | null>): Promise<void> {
  if (![...novi.values()].some((r) => r?.temeljnica)) return;
  const knjizenja = new Map((await knjige.knjizenjaRacuna(i.konto, { od: "0001-01-01", do: "9999-12-31" })).map((k) => [k.id, k]));
  const vezane = i.stavke.flatMap((s) => { const t = (novi.has(s.rb) ? novi.get(s.rb) : s.raspored)?.temeljnica; return t ? [{ s, t }] : []; });
  for (const [rb, r] of novi) if (r?.temeljnica) {
    const k = knjizenja.get(r.temeljnica.id) ?? odbij(`Stavka ${rb}: na temeljnici nema prometa na kontu ${i.konto}`), smjer = Math.sign(i.stavke.find((s) => s.rb === rb)!.iznos);
    const zbroj = (x: Centi[]) => x.filter((y) => Math.sign(y) === smjer).reduce((a, y) => a + y, 0);
    if (Math.abs(zbroj(vezane.filter((x) => x.t.id === k.id).map((x) => x.s.iznos))) > Math.abs(zbroj(k.iznosi))) odbij(`Stavka ${rb}: na temeljnici ${k.oznaka} knjiženo je manje nego na izvodu`);
    r.temeljnica = { id: k.id, oznaka: k.oznaka };
  }
}

export async function predloziPonovno(knjige: Knjige, id: string): Promise<number> {
  const i = await nadji(knjige, id), vec = i.proknjizeno ? new Map<number, Prepoznato>() : await vecUKnjigama(knjige, i);
  const prazne = i.stavke.filter((s) => !s.raspored && !vec.has(s.rb)), r = predlozi(prazne, await znanje(knjige, i.do));
  const novi = new Map([...[...vec].map(([rb, p]) => [rb, kaoProknjizeno(p)] as const), ...prazne.flatMap((s, n) => (r[n] ? [[s.rb, r[n]!] as const] : []))]);
  if (novi.size) await knjige.spremiRaspored(id, novi);
  return novi.size;
}

async function provjeriVeze(knjige: Knjige, dijelovi: Dio[]): Promise<void> {
  const zbrojevi = new Map<string, { d: Dio; iznos: Centi }>();
  for (const d of dijelovi) if (d.veza) {
    const k = `${d.konto}/${d.partnerId}/${d.veza}`;
    zbrojevi.set(k, { d, iznos: (zbrojevi.get(k)?.iznos ?? 0) + d.iznos });
  }
  if (!zbrojevi.size) return;
  const otvorene = await knjige.otvoreneStavke("9999-12-31");
  for (const { d, iznos } of zbrojevi.values()) {
    const o = otvorene.find((x) => x.konto === d.konto && x.partnerId === d.partnerId && x.veza === d.veza);
    if (!o) odbij(`Račun ${d.veza} više nije otvoren`);
    if (iznos && (Math.sign(iznos) !== Math.sign(o!.saldo) || Math.abs(iznos) > Math.abs(o!.saldo))) odbij(`Za račun ${d.veza} raspoređeno je ${ispisi(iznos)}, a otvoreno je ${ispisi(o!.saldo)}`);
  }
}

const strana = (iznos: Centi) => (iznos > 0 ? { duguje: iznos } : { potrazuje: -iznos });

const protustavke = (dijelovi: Dio[], isprava: string, salda: Set<string>): Stavka[] =>
  dijelovi.map((d) => ({ konto: d.konto, partnerId: d.partnerId, veza: d.veza ?? (d.partnerId && salda.has(d.konto) ? `Bez računa, ${isprava}` : undefined), ...strana(-d.iznos) }));

const saldakonti = async (knjige: Knjige) => {
  const k = (await knjige.postavke())?.konta;
  return new Set([k?.kupci, k?.dobavljaci].filter((x) => x !== undefined));
};

export async function proknjiziIzvod(knjige: Knjige, osobaId: string, id: string): Promise<void> {
  const i = await nadji(knjige, id), bez = i.stavke.filter((s) => !s.raspored);
  if (bez.length) odbij(`Još nema konta za stavke: ${bez.slice(0, 10).map((s) => s.rb).join(", ")}`);
  if (!i.stavke.length) odbij("Izvod nema prometa, pa se nema što knjižiti");
  const vec = i.proknjizeno ? [] : [...(await vecUKnjigama(knjige, i)).keys()].sort((a, b) => a - b), nove = i.stavke.filter((s) => !s.raspored!.temeljnica);
  if (vec.length) odbij(`Već su u knjigama stavke: ${vec.slice(0, 10).join(", ")}. Označite ih kao proknjižene ili im ponovno odaberite konto`);
  await provjeriVeze(knjige, nove.flatMap((s) => s.raspored!.dijelovi));
  const salda = await saldakonti(knjige), dani = [...new Set(nove.map((s) => s.datum))].sort();
  await knjige.proknjiziIzvod(id, osobaId, dani.map((datum) => ({
    datum, isprava: `Izvod ${i.broj}`, vrstaIsprave: "izvod", opis: `Izvod ${i.broj}, ${i.iban}`, dokumentId: i.dokumentId ?? undefined, predlozioId: osobaId, odobrioId: osobaId,
    stavke: nove.filter((s) => s.datum === datum).flatMap((s) => [
      { konto: i.konto, ...strana(s.iznos), razlog: [s.partner, s.opis].filter(Boolean).join(", ").slice(0, 500) || undefined },
      ...protustavke(s.raspored!.dijelovi, `izvod ${i.broj}/${s.rb}`, salda),
    ]),
  })));
}

export interface PregledIzvoda extends Izvod {
  upozorenja: string[];
  prepoznato: { rb: number; temeljnica: Temeljnica }[];
  uKnjigama: Centi;
}

export async function pregledajIzvod(knjige: Knjige, id: string): Promise<PregledIzvoda> {
  const i = await nadji(knjige, id), svi = (await knjige.izvodi()).filter((x) => x.iban === i.iban && x.id !== id);
  const poBroju = new Intl.Collator("hr", { numeric: true }).compare;
  const prije = svi.filter((x) => x.do < i.od || (x.do === i.od && poBroju(x.broj, i.broj) < 0)).sort((a, b) => b.do.localeCompare(a.do) || poBroju(b.broj, a.broj))[0], upozorenja: string[] = [];
  if (prije && prije.zavrsno !== i.pocetno) upozorenja.push(`Prethodni izvod ${prije.broj} završava s ${ispisi(prije.zavrsno)}, a ovaj počinje s ${ispisi(i.pocetno)}. Možda nedostaje izvod između njih.`);
  if (prije && !prije.gotov && !i.gotov) upozorenja.push(`Prethodni izvod ${prije.broj} još nije proknjižen.`);
  const uKnjigama = (await knjige.brutoBilanca({ od: i.do, do: i.do })).find((k) => k.konto === i.konto)?.saldo ?? 0;
  if (i.gotov && uKnjigama !== i.zavrsno) upozorenja.push(`Na kontu ${i.konto} stanje je ${ispisi(uKnjigama)}, a na izvodu ${ispisi(i.zavrsno)}.`);
  const prepoznato = i.proknjizeno ? [] : [...await vecUKnjigama(knjige, i)].map(([rb, p]) => ({ rb, temeljnica: p.temeljnica }));
  return { ...i, upozorenja, prepoznato, uKnjigama };
}

export interface NoviNalog {
  vrsta: "uplatnica" | "isplatnica";
  datum: string;
  osoba: string;
  svrha: string;
  dijelovi: Dio[];
}

export interface Nalog extends Omit<NoviNalog, "dijelovi"> {
  id: string;
  broj: number;
  iznos: Centi;
  temeljnica: string;
  storniran: boolean;
}

export interface RedBlagajne {
  datum: string;
  temeljnica: string;
  opis: string;
  uplata: Centi;
  isplata: Centi;
  saldo: Centi;
  nalog: Nalog | null;
}

const kontoBlagajne = async (knjige: Knjige) => (await knjige.postavke())?.konta.blagajna ?? odbij("U podacima tvrtke odaberite konto blagajne");

async function najnize(knjige: Knjige, konto: string, od: string): Promise<Centi> {
  const { pocetni, redovi } = await knjige.kartica({ od, do: "9999-12-31" }, konto), dani = new Map<string, Centi>([[od, pocetni]]);
  for (const r of redovi) dani.set(r.datum, r.saldo);
  return Math.min(...dani.values());
}

const imaLi = async (knjige: Knjige, konto: string, datum: string, iznos: Centi) => {
  if (iznos >= 0) return;
  const ima = await najnize(knjige, konto, datum);
  if (ima + iznos < 0) odbij(`U blagajni nema toliko novca. Može se isplatiti najviše ${ispisi(Math.max(ima, 0))}`);
};

export async function izdajNalog(knjige: Knjige, osobaId: string, n: NoviNalog): Promise<{ id: string; broj: number }> {
  const konto = await kontoBlagajne(knjige), iznos = zbrojDijelova(n.dijelovi);
  if (n.vrsta === "uplatnica" ? iznos <= 0 : iznos >= 0) odbij("Iznos naloga mora biti veći od nule");
  if (n.dijelovi.some((d) => d.konto === konto)) odbij("Protukonto ne može biti sama blagajna");
  if (n.dijelovi.some((d) => d.veza && !d.partnerId)) odbij("Uz broj računa nedostaje partner");
  await imaLi(knjige, konto, n.datum, iznos);
  await provjeriVeze(knjige, n.dijelovi);
  const salda = await saldakonti(knjige);
  return knjige.upisiNalog({ ...n, konto, iznos }, osobaId, (broj) => {
    const isprava = `${n.vrsta === "uplatnica" ? "Uplatnica" : "Isplatnica"} ${broj}`;
    return {
      datum: n.datum, isprava, vrstaIsprave: "blagajna", opis: `${isprava}, ${n.svrha}`.slice(0, 500), predlozioId: osobaId, odobrioId: osobaId,
      stavke: [{ konto, ...strana(iznos) }, ...protustavke(n.dijelovi, isprava.toLowerCase(), salda)],
    };
  });
}

export async function stornirajNalog(knjige: Knjige, osobaId: string, id: string, datum: string, razlog: string): Promise<void> {
  const n = await knjige.nalog(id);
  if (!n) throw new Prekrsaj("KN007", "Nalog ne postoji");
  if (datum < n.datum) odbij("Storno ne može biti prije naloga");
  await imaLi(knjige, await kontoBlagajne(knjige), datum, -n.iznos);
  await knjige.storniraj({ temeljnicaId: n.temeljnicaId, datum, razlog, odobrioId: osobaId });
}

export async function pregledajBlagajnu(knjige: Knjige, r: Razdoblje) {
  const konto = await kontoBlagajne(knjige), najvise = (await knjige.postavke())?.blagajnickiMaksimum, redovi = await knjige.blagajna(r, konto);
  const { pocetni } = await knjige.kartica(r, konto), krajDana = new Map<string, Centi>();
  let saldo = pocetni;
  const uSaldo = redovi.map((x): RedBlagajne => {
    saldo += x.uplata - x.isplata;
    krajDana.set(x.datum, saldo);
    return { ...x, saldo };
  });
  const upozorenja: string[] = [], previse = [...krajDana].filter(([, s]) => najvise !== undefined && s > najvise).map(([d]) => d), minus = [...krajDana].filter(([, s]) => s < 0).map(([d]) => d);
  const popis = (d: string[]) => d.slice(0, 5).map(ispisiDatum).join(", ");
  if (previse.length) upozorenja.push(`Na kraju dana bilo je više od blagajničkog maksimuma (${ispisi(najvise!)}): ${popis(previse)}`);
  if (minus.length) upozorenja.push(`Blagajna je bila u minusu: ${popis(minus)}`);
  return { konto, pocetni, zavrsni: saldo, redovi: uSaldo, upozorenja };
}
