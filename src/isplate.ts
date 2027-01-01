import { ispisiDatum } from "./datum.ts";
import { ispisi, omjer } from "./iznos.ts";
import { type Centi, type Knjige, type NovaTemeljnica, Prekrsaj } from "./knjige.ts";
import { imaPlacu, jeRadnik, NAPOJNICA_BEZ_POREZA, type Osoba, type Placa } from "./place.ts";
import { Strane } from "./racuni.ts";
import { ZADANA_ISPLATA, ZADANA_TVRTKE, zadanaKonta } from "./zadanaKonta.ts";

const PROPISI: Record<string, { dobit: number; izdatakAutora: number; mio: number; drugiStup: number; zdravstveno: number; napojnica: number; bezPoreza: Centi }> = {
  "2026": { dobit: 1200, izdatakAutora: 3000, mio: 1000, drugiStup: 250, zdravstveno: 750, napojnica: 2000, bezPoreza: NAPOJNICA_BEZ_POREZA },
  "2027": { dobit: 1200, izdatakAutora: 3000, mio: 1000, drugiStup: 250, zdravstveno: 750, napojnica: 2000, bezPoreza: NAPOJNICA_BEZ_POREZA },
};
export const STOPA_OD = 1500, STOPA_DO = 2300;

export const VRSTE_ISPLATA = {
  dobit: { naziv: "Isplata dobiti", kapital: true, stjecatelj: "1001", primitak: "1001", namjena: "DIVD" },
  predujam: { naziv: "Predujam dobiti", kapital: true, stjecatelj: "1001", primitak: "1001", namjena: "DIVD" },
  djelo: { naziv: "Ugovor o djelu", kapital: false, stjecatelj: "4002", primitak: "4030", namjena: "OTHR" },
  autor: { naziv: "Autorski honorar", kapital: false, stjecatelj: "4002", primitak: "4001", namjena: "OTHR" },
  nadzor: { naziv: "Nadzorni odbor ili skupština", kapital: false, stjecatelj: "4002", primitak: "4014", namjena: "OTHR" },
  napojnica: { naziv: "Napojnice", kapital: false, stjecatelj: "4001", primitak: "4056", namjena: "OTHR" },
} as const;
export type VrstaIsplate = keyof typeof VRSTE_ISPLATA;
export const OZNAKE_DJELA = { "4030": "Ostali poslovi", "4010": "Zastupnik, prevoditelj, konzultant, vještak i slično" } as const;
export type OznakaDjela = keyof typeof OZNAKE_DJELA;

export const NAPOMENE_ISPLATA: Record<VrstaIsplate, string> = {
  dobit: "Isplata dobiti traži odluku članova društva o upotrebi dobiti. Odluku sačuvajte uz temeljnicu.",
  predujam: "Predujam dobiti mora dopuštati društveni ugovor. Ako dobit na kraju godine ne pokrije predujam, razlika je izuzimanje koje se oporezuje po 36 %.",
  djelo: "Ugovor o djelu nije za posao koji ima obilježja radnog odnosa.",
  autor: "Izdatak od 30 % priznaje se samo uz ugovor o autorskom djelu.",
  nadzor: "Osnova je odluka skupštine o naknadi.",
  napojnica: "Bez poreza se isplaćuje samo napojnica prijavljena uz fiskalizirani račun, do 3.600 EUR po osobi godišnje. Na razliku se plaća 20 % poreza, bez doprinosa.",
};

export interface RedIsplate {
  radnikId: string;
  iznos: Centi;
  unos: "bruto" | "neto";
  stopa?: number;
  drugiStup?: boolean;
  kodDrugih?: Centi;
}
export interface PodaciIsplate {
  vrsta: VrstaIsplate;
  datum: string;
  datumIsplate: string;
  osnova: string;
  oznaka?: OznakaDjela;
  gotovina?: boolean;
  redovi: RedIsplate[];
}
export interface IznosiIsplate { bruto: Centi; izdatak: Centi; osnovica: Centi; mio1: Centi; mio2: Centi; dohodak: Centi; porez: Centi; neto: Centi; zdravstveno: Centi; trosak: Centi; neoporezivo?: Centi }
export interface PrimateljIsplate extends Pick<Osoba, "sifra" | "ime" | "prezime" | "oib" | "opcina" | "iban" | "adresa"> { opcinaRada?: string }
export interface RedProknjizeneIsplate extends IznosiIsplate, Pick<RedIsplate, "radnikId" | "stopa" | "drugiStup" | "kodDrugih"> { osoba: PrimateljIsplate }
export interface Isplata {
  id: string;
  verzija: number;
  podaci: PodaciIsplate;
  predlozio: string;
  odAgenta: boolean;
  proknjizeno: RedProknjizeneIsplate[] | null;
  temeljnica: string | null;
  storniran: boolean;
}

export interface KontaIsplata {
  dobit: string; predujam: string; djelo: string; autor: string; nadzor: string; doprinosiTrosak: string;
  obvezaDobit: string; obvezaDjelo: string; obvezaAutor: string; obvezaNadzor: string;
  porezKapital: string; porezDrugi: string; doprinosiIz: string; doprinosiNa: string;
  obvezaNapojnice?: string;
  napojnice?: string;
}
export type OdabranaKonta = Omit<KontaIsplata, "napojnice">;
export const NAZIVI_KONTA_ISPLATA: Record<keyof OdabranaKonta, string> = {
  dobit: "Zadržana dobit za isplatu", predujam: "Predujam dobiti članovima", djelo: "Trošak ugovora o djelu", autor: "Trošak autorskih naknada", nadzor: "Trošak naknada nadzornom odboru", doprinosiTrosak: "Trošak doprinosa na drugi dohodak",
  obvezaDobit: "Obveza za isplatu dobiti", obvezaDjelo: "Obveza po ugovoru o djelu", obvezaAutor: "Obveza za autorske naknade", obvezaNadzor: "Obveza za naknade nadzornom odboru",
  porezKapital: "Obveza za porez na dohodak od kapitala", porezDrugi: "Obveza za porez iz drugog dohotka", doprinosiIz: "Obveza za doprinose iz drugog dohotka", doprinosiNa: "Obveza za doprinose na drugi dohodak",
  obvezaNapojnice: "Obveza za isplatu napojnica",
};
const STRANE: Record<VrstaIsplate, { trosak: keyof KontaIsplata; obveza: keyof KontaIsplata }> = {
  dobit: { trosak: "dobit", obveza: "obvezaDobit" }, predujam: { trosak: "predujam", obveza: "obvezaDobit" }, djelo: { trosak: "djelo", obveza: "obvezaDjelo" },
  autor: { trosak: "autor", obveza: "obvezaAutor" }, nadzor: { trosak: "nadzor", obveza: "obvezaNadzor" }, napojnica: { trosak: "napojnice", obveza: "obvezaNapojnice" },
};

const odbij = (poruka: string): never => { throw new Prekrsaj("KN004", poruka); };
const dio = (c: Centi, stopa: number) => omjer(c, stopa, 10_000);
export const jeDobit = (v: VrstaIsplate) => VRSTE_ISPLATA[v].kapital;
export const imaDoprinose = (v: VrstaIsplate) => !jeDobit(v) && v !== "napojnica";
export const NAJVECI_IZNOS: Centi = 100_000_000_00;

function izBruta(vrsta: VrstaIsplate, bruto: Centi, r: Pick<RedIsplate, "stopa" | "drugiStup">, godina: string, iskoristeno: Centi): IznosiIsplate {
  const p = PROPISI[godina] ?? odbij(`Za isplate u ${godina}. nisu upisana pravila`);
  if (jeDobit(vrsta)) {
    const porez = dio(bruto, p.dobit);
    return { bruto, izdatak: 0, osnovica: 0, mio1: 0, mio2: 0, dohodak: bruto, porez, neto: bruto - porez, zdravstveno: 0, trosak: bruto };
  }
  if (vrsta === "napojnica") {
    const neoporezivo = Math.min(bruto, Math.max(0, p.bezPoreza - iskoristeno)), dohodak = bruto - neoporezivo, porez = dio(dohodak, p.napojnica);
    return { bruto, izdatak: 0, osnovica: 0, mio1: 0, mio2: 0, dohodak, porez, neto: bruto - porez, zdravstveno: 0, trosak: bruto, neoporezivo };
  }
  const izdatak = vrsta === "autor" ? dio(bruto, p.izdatakAutora) : 0, osnovica = bruto - izdatak, mio2 = r.drugiStup ? dio(osnovica, p.drugiStup) : 0, mio1 = dio(osnovica, p.mio - (r.drugiStup ? p.drugiStup : 0));
  const dohodak = osnovica - mio1 - mio2, porez = dio(dohodak, r.stopa!), zdravstveno = dio(osnovica, p.zdravstveno);
  return { bruto, izdatak, osnovica, mio1, mio2, dohodak, porez, neto: bruto - mio1 - mio2 - porez, zdravstveno, trosak: bruto + zdravstveno };
}

export const nedostajeStopa = (vrsta: VrstaIsplate, r: RedIsplate) => imaDoprinose(vrsta) && (r.stopa === undefined || r.drugiStup === undefined);

export function izracunajIsplatu(vrsta: VrstaIsplate, r: RedIsplate, datumIsplate: string, isplaceno: Centi = 0): IznosiIsplate {
  if (!(r.iznos > 0)) odbij("Iznos mora biti veći od nule");
  if (r.iznos > NAJVECI_IZNOS) odbij("Iznos je prevelik");
  if (nedostajeStopa(vrsta, r)) odbij("Upišite stopu poreza i mirovinski stup primatelja");
  if (imaDoprinose(vrsta) && (r.stopa! < STOPA_OD || r.stopa! > STOPA_DO)) odbij("Niža stopa poreza je od 15 do 23 %, prema prebivalištu primatelja");
  const godina = datumIsplate.slice(0, 4), racunaj = (b: Centi) => izBruta(vrsta, b, r, godina, isplaceno + (r.kodDrugih ?? 0));
  if (r.unos === "bruto" || vrsta === "napojnica") return racunaj(r.iznos);
  const tisucu = racunaj(100_000_000).neto, oko = Math.max(1, omjer(r.iznos, 100_000_000, tisucu));
  let najbolji = racunaj(oko);
  for (let b = Math.max(1, oko - 6); b <= oko + 6; b++) {
    const x = racunaj(b);
    if (Math.abs(x.neto - r.iznos) < Math.abs(najbolji.neto - r.iznos)) najbolji = x;
  }
  return najbolji;
}

export const pozivPlatitelja = (vrsta: VrstaIsplate, oib: string, oznakaJoppd: string) => (imaDoprinose(vrsta) ? null : `HR67 ${oib}-${oznakaJoppd}-${vrsta === "napojnica" ? 15 : 12}`);

export const ZBROJEVI_ISPLATE = ["bruto", "izdatak", "osnovica", "mio1", "mio2", "dohodak", "porez", "neto", "zdravstveno", "trosak", "neoporezivo"] as const;
export const zbrojiIsplatu = (r: IznosiIsplate[]): IznosiIsplate => Object.fromEntries(ZBROJEVI_ISPLATE.map((k) => [k, r.reduce((a, x) => a + (x[k] ?? 0), 0)])) as unknown as IznosiIsplate;

export function podijeliPoUdjelima(ukupno: Centi, udjeli: number[]): Centi[] {
  const zbroj = udjeli.reduce((a, x) => a + x, 0);
  if (!zbroj) return udjeli.map(() => 0);
  const dijelovi = udjeli.map((u, i) => { const n = BigInt(ukupno) * BigInt(u), d = BigInt(zbroj); return { i, c: Number(n / d), ostatak: n % d }; });
  let visak = ukupno - dijelovi.reduce((a, x) => a + x.c, 0);
  for (const x of [...dijelovi].sort((a, b) => (a.ostatak === b.ostatak ? a.i - b.i : a.ostatak > b.ostatak ? -1 : 1))) if (visak-- > 0) x.c++;
  return dijelovi.map((x) => x.c);
}

export function stavkeIsplate(vrsta: VrstaIsplate, r: IznosiIsplate[], k: KontaIsplata) {
  const z = zbrojiIsplatu(r), s = new Strane(), { trosak, obveza } = STRANE[vrsta];
  if (!k[trosak] || !k[obveza]) return odbij("Prvo odaberite konta za napojnice");
  if (k[trosak] === k[obveza]) return odbij("Primljene napojnice i obveza za isplatu napojnica ne mogu biti na istom kontu");
  s.duguje(k[trosak], z.bruto);
  s.duguje(k.doprinosiTrosak, z.zdravstveno);
  s.potrazuje(k[obveza], z.neto);
  s.potrazuje(jeDobit(vrsta) ? k.porezKapital : k.porezDrugi, z.porez);
  s.potrazuje(k.doprinosiIz, z.mio1 + z.mio2);
  s.potrazuje(k.doprinosiNa, z.zdravstveno);
  return s.stavke();
}

export interface PrimateljSPrijedlogom { id: string; stopa?: number; drugiStup?: boolean }
export function predloziStope(osobe: Osoba[], isplate: Isplata[]): Map<string, PrimateljSPrijedlogom> {
  const zadnje = new Map<string, PrimateljSPrijedlogom>();
  const vrijede = isplate.filter((i) => i.proknjizeno && !i.storniran && imaDoprinose(i.podaci.vrsta)).sort((a, b) => a.podaci.datumIsplate.localeCompare(b.podaci.datumIsplate));
  for (const i of vrijede) for (const r of i.proknjizeno!) zadnje.set(r.radnikId, { id: r.radnikId, stopa: r.stopa, drugiStup: r.drugiStup });
  return new Map(osobe.map((o) => [o.id, zadnje.get(o.id) ?? (jeRadnik(o) && imaPlacu(o) ? { id: o.id, stopa: o.nizaStopa, drugiStup: o.drugiStup } : { id: o.id })]));
}

export function provjeriIsplatu(p: PodaciIsplate, osobe: Osoba[]): void {
  if (!(p.datumIsplate.slice(0, 4) in PROPISI)) odbij(`Za isplate u ${p.datumIsplate.slice(0, 4)}. nisu upisana pravila`);
  if (p.datum > p.datumIsplate) odbij("Datum knjiženja ne može biti poslije isplate");
  if (!p.redovi.length) odbij("Dodajte barem jednog primatelja");
  if (p.oznaka && p.vrsta !== "djelo") odbij("Oznaka posla bira se samo za ugovor o djelu");
  if (p.gotovina && p.vrsta !== "napojnica") odbij("U gotovini se ovdje isplaćuju samo napojnice");
  const videne = new Set<string>();
  for (const r of p.redovi) {
    const o = osobe.find((x) => x.id === r.radnikId);
    if (!o) throw new Prekrsaj("KN007", "Osoba ne postoji");
    if (!o.potvrden) odbij(`Osoba ${o.sifra} još nije potvrđena`);
    if (p.vrsta === "napojnica" ? r.unos !== "bruto" : r.kodDrugih !== undefined) odbij(p.vrsta === "napojnica" ? "Napojnica se upisuje u punom iznosu, prije poreza" : "Iznos kod drugih isplatitelja upisuje se samo za napojnicu");
    if (videne.has(r.radnikId)) odbij(`Osoba ${o.sifra} je na popisu dvaput`);
    videne.add(r.radnikId);
    if (nedostajeStopa(p.vrsta, r)) { if (!(r.iznos > 0) || r.iznos > NAJVECI_IZNOS) odbij("Iznos mora biti veći od nule"); } else izracunajIsplatu(p.vrsta, r, p.datumIsplate);
  }
}

export function nedostajeIsplati(p: PodaciIsplate, osobe: Osoba[]): string[] {
  const nedostaje: string[] = [];
  for (const r of p.redovi) {
    const o = osobe.find((x) => x.id === r.radnikId);
    if (!o) continue;
    if (nedostajeStopa(p.vrsta, r)) nedostaje.push(`Osobi ${o.sifra} upišite stopu poreza i mirovinski stup`);
    if (!o.opcina) nedostaje.push(`Osobi ${o.sifra} upišite općinu prebivališta na ekranu Osobe`);
    else if (o.opcina.startsWith("99")) nedostaje.push(`Osoba ${o.sifra} je nerezident. Isplate nerezidentima Aldo još ne računa`);
  }
  return nedostaje;
}

export async function postavkeIsplata(knjige: Knjige): Promise<KontaIsplata | null> {
  const spremljene = await knjige.postavkeIsplata(), plan = await knjige.konta(), zadana = zadanaKonta(plan, ZADANA_ISPLATA);
  const konta = { ...(spremljene ?? zadana), obvezaNapojnice: spremljene?.obvezaNapojnice ?? zadana.obvezaNapojnice, napojnice: (await knjige.postavke())?.konta.napojnice ?? zadanaKonta(plan, ZADANA_TVRTKE).napojnice };
  return (Object.keys(NAZIVI_KONTA_ISPLATA) as (keyof OdabranaKonta)[]).every((k) => k === "obvezaNapojnice" || konta[k]) ? (konta as unknown as KontaIsplata) : null;
}

export function napojniceOsoba(isplate: Isplata[], place: Placa[], godina: string): Map<string, { isplaceno: Centi; kodDrugih: Centi }> {
  const m = new Map<string, { isplaceno: Centi; kodDrugih: Centi }>(), dodaj = (id: string, isplaceno: Centi, kodDrugih = 0) => { const x = m.get(id); m.set(id, { isplaceno: (x?.isplaceno ?? 0) + isplaceno, kodDrugih: Math.max(x?.kodDrugih ?? 0, kodDrugih) }); };
  for (const i of isplate) if (i.proknjizeno && !i.storniran && i.podaci.vrsta === "napojnica" && i.podaci.datumIsplate.startsWith(godina)) for (const r of i.proknjizeno) dodaj(r.radnikId, r.neoporezivo ?? 0, r.kodDrugih);
  for (const p of place) if (p.redovi && !p.storniran && p.datumIsplate.startsWith(godina)) for (const r of p.redovi) for (const n of r.neoporezivo) if (n.sifra === "74") dodaj(r.radnikId, n.iznos);
  return m;
}

export interface StanjeNapojnica { primljeno: Centi; isplaceno: Centi; zaIsplatu: Centi; neprijavljeno: Centi }
export async function stanjeNapojnica(knjige: Knjige): Promise<StanjeNapojnica> {
  const { primljeno, neprijavljeno } = await knjige.zbrojNapojnica();
  const isplaceno = (await knjige.isplate()).reduce((a, i) => a + (i.proknjizeno && !i.storniran && i.podaci.vrsta === "napojnica" ? zbrojiIsplatu(i.proknjizeno).bruto : 0), 0);
  return { primljeno, isplaceno, zaIsplatu: Math.max(0, primljeno - isplaceno), neprijavljeno };
}

export async function izracunajRedove(knjige: Knjige, p: PodaciIsplate): Promise<(IznosiIsplate | null)[]> {
  const dosad = p.vrsta === "napojnica" ? napojniceOsoba(await knjige.isplate(), await knjige.place(), p.datumIsplate.slice(0, 4)) : null;
  return p.redovi.map((r) => (nedostajeStopa(p.vrsta, r) ? null : izracunajIsplatu(p.vrsta, r, p.datumIsplate, dosad?.get(r.radnikId)?.isplaceno)));
}

export async function upozorenjaIsplate(knjige: Knjige, p: PodaciIsplate, osobe: Osoba[], bruto: Centi, konta: KontaIsplata | null, iznosi: (IznosiIsplate | null)[]): Promise<string[]> {
  const upozorenja: string[] = [];
  if (p.vrsta === "dobit" && konta) {
    const stanje = -((await knjige.brutoBilanca({ od: p.datum, do: p.datum })).find((x) => x.konto === konta.dobit)?.saldo ?? 0);
    if (stanje < bruto) upozorenja.push(`Na kontu ${konta.dobit} je ${ispisi(Math.max(0, stanje))} dobiti, a isplaćuje se ${ispisi(bruto)}. Ako je dobit prošle godine još na drugom kontu, prvo proknjižite odluku o njezinoj raspodjeli`);
  }
  if (p.vrsta === "napojnica") {
    const n = await stanjeNapojnica(knjige);
    if (bruto > n.zaIsplatu) upozorenja.push(`Uz račune u Aldu upisano je još ${ispisi(n.zaIsplatu)} napojnica za isplatu, a isplaćuje se ${ispisi(bruto)}. Bez poreza se isplaćuje samo napojnica prijavljena fiskalizacijom`);
    if (n.neprijavljeno) upozorenja.push(`Porezna uprava još nije prihvatila ${ispisi(n.neprijavljeno)} napojnica. Provjerite ih na računima`);
    if (/-12-(?!31)/.test(p.datumIsplate)) upozorenja.push("JOPPD za ovu isplatu predajte do 31. 12. Onaj koji se predaje u siječnju mora nositi datum 31. 12., a Aldo upisuje dan isplate");
    for (const [i, r] of p.redovi.entries()) {
      const o = osobe.find((x) => x.id === r.radnikId);
      if (!o) continue;
      if (!jeRadnik(o) && !o.uloge?.includes("student")) upozorenja.push(`Osoba ${o.sifra} nije zaposlena ni student. Napojnica se isplaćuje onome tko kod vas radi, a ne vlasniku društva`);
      if (iznosi[i]?.dohodak && (p.gotovina || !o.iban)) upozorenja.push(`Osobi ${o.sifra} oporezivi dio napojnice isplatite na račun. U gotovini se smije isplatiti samo neoporezivi dio`);
    }
    return upozorenja;
  }
  for (const r of p.redovi) {
    const o = osobe.find((x) => x.id === r.radnikId);
    if (!o) continue;
    if (!o.iban) upozorenja.push(`Osoba ${o.sifra} nema IBAN, pa bi na JOPPD-u isplata bila u gotovini. Ovakvi se primici isplaćuju na račun`);
    if (p.vrsta === "djelo" && jeRadnik(o) && (!o.zaposlenDo || o.zaposlenDo >= p.datumIsplate)) upozorenja.push(`Osoba ${o.sifra} je zaposlena. Naknada za posao kod poslodavca najčešće je plaća, a ne drugi dohodak`);
  }
  return upozorenja;
}

export async function proknjiziIsplatu(knjige: Knjige, osobaId: string, id: string, vidjeno: { verzija: number; trosak: Centi; neto: Centi }): Promise<void> {
  const i = (await knjige.isplate()).find((x) => x.id === id), konta = await postavkeIsplata(knjige);
  if (!i) throw new Prekrsaj("KN007", "Isplata ne postoji");
  if (i.temeljnica) throw new Prekrsaj("KN003", "Isplata je već proknjižena");
  if (!konta) return odbij("Prvo odaberite konta za isplate");
  const p = i.podaci, osobe = await knjige.osobe();
  provjeriIsplatu(p, osobe);
  const [nema] = nedostajeIsplati(p, osobe);
  if (nema) odbij(nema);
  const iznosi = await izracunajRedove(knjige, p), redovi = p.redovi.map((r, i): RedProknjizeneIsplate => {
    const o = osobe.find((x) => x.id === r.radnikId)!, stopa = imaDoprinose(p.vrsta) ? { stopa: r.stopa, drugiStup: r.drugiStup } : r.kodDrugih ? { kodDrugih: r.kodDrugih } : {};
    return { radnikId: r.radnikId, ...stopa, ...iznosi[i]!, osoba: { ...(p.vrsta === "napojnica" && jeRadnik(o) && o.opcinaRada && { opcinaRada: o.opcinaRada }), sifra: o.sifra, ime: o.ime, prezime: o.prezime, oib: o.oib, opcina: o.opcina, iban: o.iban, adresa: o.adresa } };
  }), z = zbrojiIsplatu(redovi);
  if (vidjeno.verzija !== i.verzija || vidjeno.trosak !== z.trosak || vidjeno.neto !== z.neto) throw new Prekrsaj("KN009", "Isplata se u međuvremenu promijenila. Osvježite prikaz");
  const naziv = VRSTE_ISPLATA[p.vrsta].naziv;
  const t: NovaTemeljnica = { datum: p.datum, opis: `${naziv}, ${p.osnova}`.slice(0, 500), isprava: `${naziv} ${ispisiDatum(p.datumIsplate)}`, vrstaIsprave: "isplata", stavke: stavkeIsplate(p.vrsta, redovi, konta), predlozioId: osobaId, odobrioId: osobaId };
  await knjige.proknjiziIsplatu(id, i.verzija, redovi, t);
}
