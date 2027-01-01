import { ispisi, omjer } from "./iznos.ts";
import type { Centi, Knjige, NovaTemeljnica } from "./knjige.ts";
import { Prekrsaj } from "./knjige.ts";
import { zadnjiDan } from "./imovina.ts";
import { ODSUTNOSTI, type Odsutnost, zbrojiSate } from "./kadrovska.ts";
import { Strane } from "./racuni.ts";
import { stopeOpcine } from "./stopeDohotka.ts";

export const PROPISI: Record<string, { najvisaOsnovica: Centi; minimalna: Centi }> = {
  "2026": { najvisaOsnovica: 1_195_800, minimalna: 105_000 },
  "2027": { najvisaOsnovica: 1_299_600, minimalna: 113_000 },
};
export const OSNOVNI_ODBITAK: Centi = 60_000;
export const PRAG_STOPE: Centi = 500_000;
export const DJECA = [50, 70, 100, 140, 190, 250, 320, 400, 490];
export const NAJVISE_DJECE = DJECA.length;
export const INVALIDNOST = { ne: { naziv: "Ne", faktor: 0 }, djelomicna: { naziv: "Djelomična", faktor: 30 }, potpuna: { naziv: "100 %", faktor: 100 } } as const;
export type Invalidnost = keyof typeof INVALIDNOST;

export const NAPOJNICA_BEZ_POREZA: Centi = 6 * OSNOVNI_ODBITAK;

export const NEOPOREZIVO: Record<string, { naziv: string; godisnje?: Centi; mjesecno?: Centi }> = {
  "10": { naziv: "Potpora djetetu u slučaju smrti roditelja" },
  "13": { naziv: "Nagrada učeniku za praktični rad i naukovanje" },
  "16": { naziv: "Naknada štete zbog nesreće na radu" },
  "17": { naziv: "Dnevnice i privatni automobil na službenom putu" },
  "18": { naziv: "Privatni automobil, loko vožnja" },
  "19": { naziv: "Prijevoz na posao" },
  "20": { naziv: "Potpora za bolest, invalidnost ili smrt" },
  "21": { naziv: "Dar djetetu i potpora za novorođenče" },
  "22": { naziv: "Prigodna nagrada, božićnica, regres", godisnje: 70_000 },
  "23": { naziv: "Terenski dodatak" },
  "24": { naziv: "Pomorski dodatak" },
  "25": { naziv: "Odvojeni život", mjesecno: 30_000 },
  "26": { naziv: "Otpremnina" },
  "28": { naziv: "Stipendija ili potpora djetetu za školovanje" },
  "60": { naziv: "Jubilarna nagrada" },
  "61": { naziv: "Prigodna nagrada za prethodne godine" },
  "63": { naziv: "Nagrada za radne rezultate", godisnje: 120_000 },
  "64": { naziv: "Smještaj i prehrana na sezonskim poslovima u poljoprivredi" },
  "65": { naziv: "Paušal za prehranu", godisnje: 120_000 },
  "66": { naziv: "Prehrana prema računima", godisnje: 180_000 },
  "67": { naziv: "Smještaj, plaćen bezgotovinski" },
  "68": { naziv: "Smještaj, isplaćen radniku" },
  "69": { naziv: "Odmor radnika", godisnje: 40_000 },
  "70": { naziv: "Vrtić i skrb o djeci" },
  "71": { naziv: "Dodatno i dopunsko zdravstveno", godisnje: 50_000 },
  "73": { naziv: "Rad od kuće", mjesecno: 7_000 },
  "74": { naziv: "Napojnica", godisnje: NAPOJNICA_BEZ_POREZA },
};

export interface Neoporezivo {
  sifra: string;
  iznos: Centi;
}

export interface Obustava {
  opis: string;
  iznos: Centi;
}

export interface PodaciRadnika {
  sifra: string;
  ime: string;
  prezime: string;
  oib: string;
  datumRodenja?: string;
  adresa?: string;
  opcina: string;
  opcinaRada: string;
  iban?: string;
  radnoMjesto?: string;
  zaposlenOd: string;
  zaposlenDo?: string;
  tjedniSati: number;
  bruto: Centi;
  osnovna?: Centi;
  nizaStopa: number;
  visaStopa: number;
  drugiStup: boolean;
  porezna: boolean;
  djece: number;
  uzdrzavanih: number;
  invalidnost: Invalidnost;
  polaPoreza: boolean;
  bezZdravstvenogDo?: string;
  kodDrugih?: Centi;
  neoporezivo: Neoporezivo[];
  obustave: Obustava[];
  napomena?: string;
  email?: string;
  telefon?: string;
  uloge?: Uloga[];
}

export const ULOGE = { uprava: "Član uprave", vlasnik: "Vlasnik", suradnik: "Vanjski suradnik", autor: "Autor", student: "Student ili učenik", najmodavac: "Najmodavac" } as const;
export type Uloga = keyof typeof ULOGE;

interface Upisan {
  id: string;
  potvrden: boolean;
  predlozio: string;
}
export interface Radnik extends PodaciRadnika, Upisan {}

export type PodaciOsobe = Omit<PodaciRadnika, "zaposlenOd" | "tjedniSati"> & Partial<Pick<PodaciRadnika, "zaposlenOd" | "tjedniSati">>;
export type Osoba = PodaciOsobe & Upisan;
export const jeRadnik = <O extends { zaposlenOd?: string }>(o: O): o is O & { zaposlenOd: string } => !!o.zaposlenOd;

export interface UlazPlace {
  radnikId: string;
  bruto: Centi;
  sati: number;
  neodradeni: number;
  osnovna?: Centi;
  prekovremeni?: number;
  bolovanje?: number;
  neoporezivo: Neoporezivo[];
  obustave: Obustava[];
}

export interface RedPlace extends UlazPlace {
  radnik: PodaciRadnika;
  osnovicaMirovinskog: Centi;
  umanjenje: Centi;
  mio1: Centi;
  mio2: Centi;
  dohodak: Centi;
  odbitak: Centi;
  osnovicaPoreza: Centi;
  porez: Centi;
  neto: Centi;
  zdravstveno: Centi;
  bezZdravstvenog: boolean;
  zaIsplatu: Centi;
  trosak: Centi;
  upozorenja: string[];
}

export interface KontaPlace {
  bruto: string;
  zdravstvenoTrosak: string;
  neoporezivoTrosak: string;
  neto: string;
  mio1: string;
  mio2: string;
  porez: string;
  zdravstveno: string;
  neoporezivo: string;
  obustave: string;
}
export const NAZIVI_KONTA: Record<keyof KontaPlace, string> = {
  bruto: "Trošak bruto plaća", zdravstvenoTrosak: "Trošak doprinosa na plaću", neoporezivoTrosak: "Trošak neoporezivih primitaka",
  neto: "Obveza za neto plaće", mio1: "Obveza za mirovinsko, I. stup", mio2: "Obveza za mirovinsko, II. stup", porez: "Obveza za porez na dohodak",
  zdravstveno: "Obveza za zdravstveno", neoporezivo: "Obveza za neoporezive primitke", obustave: "Obveza za obustave iz plaće",
};

export interface PostavkePlaca {
  konta: KontaPlace;
  podnositelj: { oznaka: number; mjesto: string; ulica: string; kucniBroj: string; email: string };
}

export interface NacrtPlace {
  mjesec: string;
  datumIsplate: string;
  radnici: UlazPlace[];
}

export interface Placa {
  id: string;
  mjesec: string;
  datumIsplate: string;
  ulaz: UlazPlace[];
  predlozio: string;
  odAgenta: boolean;
  redovi: RedPlace[] | null;
  temeljnica: string | null;
  storniran: boolean;
}

const odbij = (poruka: string): never => { throw new Prekrsaj("KN004", poruka); };
const zbroji = <T>(r: T[], f: (x: T) => number) => r.reduce((a, x) => a + f(x), 0);
const DAN = 86_400_000;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

export function blagdani(godina: number): Set<string> {
  const a = godina % 19, b = Math.floor(godina / 100), c = godina % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  const uskrs = Date.UTC(godina, Math.floor(n / 31) - 1, (n % 31) + 1);
  return new Set([
    ...["01-01", "01-06", "05-01", "05-30", "06-22", "08-05", "08-15", "11-01", "11-18", "12-25", "12-26"].map((d) => `${godina}-${d}`),
    iso(uskrs), iso(uskrs + DAN), iso(uskrs + 60 * DAN),
  ]);
}

export function radniDani(od: string, doDatuma: string): { dana: number; blagdana: number } {
  const praznici = blagdani(Number(od.slice(0, 4)));
  let dana = 0, blagdana = 0;
  for (let t = Date.parse(od); t <= Date.parse(doDatuma); t += DAN) if (new Date(t).getUTCDay() % 6) {
    dana++;
    if (praznici.has(iso(t))) blagdana++;
  }
  return { dana, blagdana };
}

export function uMjesecu(r: PodaciRadnika, mjesec: string): { od: string; do: string } | null {
  const prvi = `${mjesec}-01`, zadnji = zadnjiDan(mjesec), od = r.zaposlenOd > prvi ? r.zaposlenOd : prvi, d = r.zaposlenDo && r.zaposlenDo < zadnji ? r.zaposlenDo : zadnji;
  return od <= d ? { od, do: d } : null;
}

export const PRAZNA_PLACA = { opcina: "", opcinaRada: "", bruto: 0, nizaStopa: 2000, visaStopa: 3000, drugiStup: true, porezna: true, djece: 0, uzdrzavanih: 0, invalidnost: "ne", polaPoreza: false, neoporezivo: [], obustave: [] } satisfies Partial<PodaciRadnika>;
export const imaPlacu = (r: { bruto?: Centi; opcina?: string; opcinaRada?: string }): boolean => !!r.bruto && !!r.opcina && !!r.opcinaRada;
const traziPlacu = (r: PodaciRadnika) => { if (!imaPlacu(r)) odbij(`Radnik ${r.sifra} nema podatke za plaću. Upišite ih na ekranu Osobe`); };

export function uobicajeno(r: Radnik, mjesec: string, odsutnosti: Odsutnost[] = []): UlazPlace | null {
  const d = uMjesecu(r, mjesec);
  if (!d) return null;
  const odsutan = { placeno: 0, bolovanje: 0, neplaceno: 0, neplacenihBlagdana: 0 };
  for (const o of odsutnosti) if (o.radnikId === r.id && o.potvrdena && o.od <= d.do && o.do >= d.od) {
    const x = radniDani(o.od > d.od ? o.od : d.od, o.do < d.do ? o.do : d.do);
    if (o.vrsta === "bolovanje") odsutan.bolovanje += x.dana;
    if (ODSUTNOSTI[o.vrsta].placeno) odsutan.placeno += x.dana - x.blagdana;
    else [odsutan.neplaceno, odsutan.neplacenihBlagdana] = [odsutan.neplaceno + x.dana, odsutan.neplacenihBlagdana + x.blagdana];
  }
  const svi = radniDani(`${mjesec}-01`, zadnjiDan(mjesec)), njegovi = radniDani(d.od, d.do), sati = (dana: number) => Math.round((dana * r.tjedniSati) / 5);
  const placenih = njegovi.dana - odsutan.neplaceno;
  if (!placenih) return null;
  traziPlacu(r);
  return { radnikId: r.id, bruto: omjer(r.bruto, placenih, svi.dana), sati: sati(placenih), neodradeni: sati(njegovi.blagdana - odsutan.neplacenihBlagdana + odsutan.placeno), osnovna: r.osnovna ?? r.bruto, prekovremeni: 0, bolovanje: sati(odsutan.bolovanje), neoporezivo: r.neoporezivo, obustave: r.obustave };
}

export function umanjenjeOsnovice(bruto: Centi, kodDrugih: Centi = 0): Centi {
  const ukupno = bruto + kodDrugih, puno = ukupno <= 70_000 ? 30_000 : ukupno < 130_000 ? omjer(130_000 - ukupno, 1, 2) : 0;
  return ukupno ? Math.min(bruto, omjer(puno, bruto, ukupno)) : 0;
}

export const osobniOdbitak = (r: PodaciRadnika): Centi =>
  r.porezna ? omjer(OSNOVNI_ODBITAK, 100 + zbroji(DJECA.slice(0, r.djece), (f) => f) + 50 * r.uzdrzavanih + INVALIDNOST[r.invalidnost].faktor, 100) : 0;

export function izracunajPlacu(u: UlazPlace, r: PodaciRadnika, mjesec: string): RedPlace {
  const propis = PROPISI[mjesec.slice(0, 4)] ?? odbij(`Aldo nema propise za plaće u ${mjesec.slice(0, 4)}. godini`), ime = `Radnik ${r.sifra}`;
  const osnovicaMirovinskog = Math.min(u.bruto, propis.najvisaOsnovica), umanjenje = umanjenjeOsnovice(u.bruto, r.kodDrugih), umanjena = osnovicaMirovinskog - umanjenje;
  const mio1 = omjer(umanjena, r.drugiStup ? 15 : 20, 100), mio2 = r.drugiStup ? omjer(osnovicaMirovinskog, 5, 100) : 0;
  const dohodak = u.bruto - mio1 - mio2, odbitak = Math.min(dohodak, osobniOdbitak(r)), osnovicaPoreza = dohodak - odbitak;
  const puni = omjer(Math.min(osnovicaPoreza, PRAG_STOPE), r.nizaStopa, 10_000) + omjer(Math.max(0, osnovicaPoreza - PRAG_STOPE), r.visaStopa, 10_000);
  const porez = r.polaPoreza ? puni - omjer(puni, 1, 2) : puni, neto = dohodak - porez;
  const bezZdravstvenog = !!r.bezZdravstvenogDo && r.bezZdravstvenogDo >= zadnjiDan(mjesec), zdravstveno = bezZdravstvenog ? 0 : omjer(u.bruto, 165, 1000);
  const neoporezivo = zbroji(u.neoporezivo, (n) => n.iznos), obustave = zbroji(u.obustave, (o) => o.iznos);
  if (obustave > neto) odbij(`${ime}: obustave su veće od neto plaće`);
  if (u.neodradeni > u.sati) odbij(`${ime}: neodrađenih sati ne može biti više od ukupnih`);
  if ((u.prekovremeni ?? 0) + u.neodradeni > u.sati) odbij(`${ime}: prekovremeni sati ulaze u plaćene, pa s neodrađenima ne mogu biti veći od njih`);
  if ((u.bolovanje ?? 0) > u.neodradeni) odbij(`${ime}: bolovanje ulazi u neodrađene sate, pa ne može biti veće od njih`);
  const puniSati = radniDani(`${mjesec}-01`, zadnjiDan(mjesec)).dana * 8, upozorenja: string[] = [];
  if (u.bruto * puniSati < propis.minimalna * Math.min(u.sati, puniSati)) upozorenja.push(`Bruto je ispod minimalne plaće za ${u.sati} sati.`);
  if (u.bruto > propis.najvisaOsnovica) upozorenja.push("Bruto je iznad najviše osnovice za mirovinsko. JOPPD za tu isplatu Aldo još ne izrađuje.");
  if (!r.iban) upozorenja.push("Nema IBAN-a.");
  return {
    ...u, radnik: r, osnovicaMirovinskog, umanjenje, mio1, mio2, dohodak, odbitak, osnovicaPoreza, porez, neto, zdravstveno, bezZdravstvenog,
    zaIsplatu: neto - obustave + neoporezivo, trosak: u.bruto + zdravstveno + neoporezivo, upozorenja,
  };
}

export function provjeriRadnika(r: PodaciOsobe): void {
  const ime = `Radnik ${r.sifra}`;
  if (!jeRadnik(r)) return;
  if (r.zaposlenDo && r.zaposlenDo < r.zaposlenOd) odbij(`${ime}: prestanak rada ne može biti prije početka`);
  if (r.datumRodenja && r.datumRodenja >= r.zaposlenOd) odbij(`${ime}: provjerite datum rođenja`);
  if (r.visaStopa < r.nizaStopa) odbij(`${ime}: viša stopa poreza ne može biti manja od niže`);
}

export async function izracunajObracun(knjige: Knjige, n: NacrtPlace): Promise<RedPlace[]> {
  const radnici = new Map((await knjige.radnici()).map((r) => [r.id, r])), odsutnosti = await knjige.odsutnosti(), evidencija = new Map((await knjige.radniMjeseci(n.mjesec)).map((e) => [e.radnikId, zbrojiSate(e.dani).prekovremeni])), dosad = new Map<string, Centi>(), godina = n.datumIsplate.slice(0, 4);
  const kljuc = (radnikId: string, sifra: string) => `${radnikId}/${sifra}`, dodaj = (k: string, c: Centi) => dosad.set(k, (dosad.get(k) ?? 0) + c);
  for (const p of await knjige.place()) if (p.redovi && !p.storniran && p.datumIsplate.startsWith(godina) && p.mjesec !== n.mjesec)
    for (const r of p.redovi) for (const x of r.neoporezivo) dodaj(kljuc(r.radnikId, x.sifra), x.iznos);
  for (const i of await knjige.isplate()) if (i.proknjizeno && !i.storniran && i.podaci.vrsta === "napojnica" && i.podaci.datumIsplate.startsWith(godina)) for (const r of i.proknjizeno) dodaj(kljuc(r.radnikId, "74"), r.neoporezivo ?? 0);
  if (n.datumIsplate < `${n.mjesec}-01`) odbij("Plaća se ne može isplatiti prije početka mjeseca za koji je");
  if (new Set(n.radnici.map((u) => u.radnikId)).size !== n.radnici.length) odbij("Radnik je u obračunu dvaput");
  return n.radnici.map((u) => {
    const r = radnici.get(u.radnikId);
    if (!r) throw new Prekrsaj("KN007", "Radnik ne postoji");
    if (!r.potvrden) odbij(`Radnik ${r.sifra} još nije potvrđen`);
    traziPlacu(r);
    if (!uMjesecu(r, n.mjesec)) odbij(`Radnik ${r.sifra} nije zaposlen u tom mjesecu`);
    for (const x of u.neoporezivo) {
      const p = NEOPOREZIVO[x.sifra] ?? odbij(`Šifra ${x.sifra} nije na popisu neoporezivih primitaka`), k = kljuc(r.id, x.sifra);
      const mjesecno = zbroji(u.neoporezivo.filter((y) => y.sifra === x.sifra), (y) => y.iznos);
      dodaj(k, x.iznos);
      if (p.mjesecno && mjesecno > p.mjesecno) odbij(`Radnik ${r.sifra}, ${p.naziv}: bez poreza se smije do ${ispisi(p.mjesecno)} mjesečno. Razliku dodajte u bruto`);
      if (x.sifra === "74" && dosad.get(k)! > p.godisnje!) odbij(`Radnik ${r.sifra}: napojnica bez poreza smije biti do ${ispisi(p.godisnje!)} godišnje, a s ovom isplatom bila bi ${ispisi(dosad.get(k)!)}. Razliku isplatite na ekranu Dobit i honorari`);
      if (p.godisnje && dosad.get(k)! > p.godisnje) odbij(`Radnik ${r.sifra}, ${p.naziv}: bez poreza se smije do ${ispisi(p.godisnje)} godišnje, a s ovom isplatom bilo bi ${ispisi(dosad.get(k)!)}. Razliku dodajte u bruto`);
    }
    const { id: _, potvrden: __, predlozio: ___, ...podaci } = r;
    const red = izracunajPlacu(u, podaci, n.mjesec), neplaceno = odsutnosti.some((o) => o.radnikId === r.id && o.potvrdena && !ODSUTNOSTI[o.vrsta].placeno && o.od <= zadnjiDan(n.mjesec) && o.do >= `${n.mjesec}-01`);
    const upozorenja = [...red.upozorenja], prekovremeni = Math.round(evidencija.get(r.id) ?? u.prekovremeni ?? 0);
    const objavljene = stopeOpcine(r.opcina, Number(godina));
    if (objavljene && r.porezna && (objavljene.niza !== r.nizaStopa || objavljene.visa !== r.visaStopa)) upozorenja.push(`Upisane stope poreza su ${ispisi(r.nizaStopa, 2, 0)} i ${ispisi(r.visaStopa, 2, 0)} %, a za ${objavljene.naziv} u ${godina}. objavljene su ${ispisi(objavljene.niza, 2, 0)} i ${ispisi(objavljene.visa, 2, 0)} %.`);
    if (neplaceno) upozorenja.push("Ima dane koje ne plaća poslodavac. JOPPD za te dane Aldo još ne izrađuje.");
    if (prekovremeni !== (u.prekovremeni ?? 0)) upozorenja.push(`Prekovremenih sati u potvrđenoj evidenciji: ${prekovremeni}, u obračunu: ${u.prekovremeni ?? 0}.`);
    return { ...red, upozorenja };
  });
}

export const ZBROJEVI = ["bruto", "mio1", "mio2", "porez", "neto", "zdravstveno", "zaIsplatu", "trosak"] as const;
export type Zbrojevi = Record<(typeof ZBROJEVI)[number] | "ukupnoNeoporezivo" | "ukupnoObustave", Centi>;
export const zbrojevi = (r: RedPlace[]): Zbrojevi => ({
  ...(Object.fromEntries(ZBROJEVI.map((k) => [k, zbroji(r, (x) => x[k])])) as Record<(typeof ZBROJEVI)[number], Centi>),
  ukupnoNeoporezivo: zbroji(r, (x) => zbroji(x.neoporezivo, (n) => n.iznos)), ukupnoObustave: zbroji(r, (x) => zbroji(x.obustave, (o) => o.iznos)),
});

export function stavkePlace(r: RedPlace[], k: KontaPlace) {
  const z = zbrojevi(r), s = new Strane();
  s.duguje(k.bruto, z.bruto);
  s.duguje(k.zdravstvenoTrosak, z.zdravstveno);
  s.duguje(k.neoporezivoTrosak, z.ukupnoNeoporezivo);
  s.potrazuje(k.neto, z.neto - z.ukupnoObustave);
  s.potrazuje(k.obustave, z.ukupnoObustave);
  s.potrazuje(k.mio1, z.mio1);
  s.potrazuje(k.mio2, z.mio2);
  s.potrazuje(k.porez, z.porez);
  s.potrazuje(k.zdravstveno, z.zdravstveno);
  s.potrazuje(k.neoporezivo, z.ukupnoNeoporezivo);
  return s.stavke();
}

export async function proknjiziPlacu(knjige: Knjige, osobaId: string, id: string, vidjeno: { trosak: Centi; zaIsplatu: Centi }): Promise<void> {
  const p = (await knjige.place()).find((x) => x.id === id), postavke = await knjige.postavkePlaca();
  if (!p) throw new Prekrsaj("KN007", "Obračun ne postoji");
  if (p.redovi) throw new Prekrsaj("KN003", "Obračun je već proknjižen");
  if (!postavke) return odbij("Prvo odaberite konta za plaće");
  if (!p.ulaz.length) odbij("U obračunu nema radnika");
  const redovi = await izracunajObracun(knjige, { mjesec: p.mjesec, datumIsplate: p.datumIsplate, radnici: p.ulaz }), z = zbrojevi(redovi);
  if (z.trosak !== vidjeno.trosak || z.zaIsplatu !== vidjeno.zaIsplatu) throw new Prekrsaj("KN009", "Obračun se u međuvremenu promijenio. Osvježite prikaz");
  const [g, m] = [p.mjesec.slice(0, 4), p.mjesec.slice(5)];
  const temeljnica: NovaTemeljnica = { datum: zadnjiDan(p.mjesec), opis: `Plaća za ${m}/${g}`, isprava: `Plaća ${p.mjesec}`, vrstaIsprave: "placa", stavke: stavkePlace(redovi, postavke.konta), predlozioId: osobaId, odobrioId: osobaId };
  await knjige.proknjiziPlacu(id, JSON.stringify(p.ulaz), redovi, temeljnica);
}
