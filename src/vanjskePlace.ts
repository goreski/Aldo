import { ispisi } from "./iznos.ts";
import type { Centi, Knjige, Konto, NovaTemeljnica, Stavka } from "./knjige.ts";
import { Prekrsaj } from "./knjige.ts";
import { Strane } from "./racuni.ts";
import type { VrstaKlijenta } from "./ured.ts";

export interface ElementPlace {
  sifra: string;
  naziv: string;
  iznos: Centi;
}
export type VrstaElementa = "bruto" | "neoporezivo";

export interface VanjskiObracun {
  bruto: Centi;
  doprinosiIz: Centi;
  doprinosiNa: Centi;
  porez: Centi;
  neto: Centi;
  neoporezivo: Centi;
  obustave: Centi | null;
  zaIsplatu: Centi;
  elementi: Record<VrstaElementa, ElementPlace[]> | null;
  mjesec: string | null;
  datumIsplate: string | null;
  upozorenja: string[];
}

export interface Datoteka {
  naziv: string;
  sadrzaj: Uint8Array;
}
export interface Procitano {
  obracun: VanjskiObracun;
  zaPrilog: Datoteka[];
}

export interface IzvorPlace {
  naziv: string;
  vrste: VrstaKlijenta[];
  adresa: string;
  uputa: string;
  procitaj(datoteke: Datoteka[], klijent: { oib?: string }): Promise<Procitano>;
}

export const VRSTE_OBRACUNA = { osnovni: "Osnovni", dodatni: "Dodatni", korektivni: "Korektivni" } as const;
export type VrstaObracuna = keyof typeof VRSTE_OBRACUNA;

export interface KontaVanjske {
  brutoTrosak: string;
  doprinosiTrosak: string;
  neoporezivoTrosak: string;
  neto: string;
  porez: string;
  doprinosiIz: string;
  doprinosiNa: string;
  neoporezivo: string;
  obustave: string;
}
export const NAZIVI_KONTA_VANJSKE: Record<keyof KontaVanjske, string> = {
  brutoTrosak: "Rashod za bruto plaće", doprinosiTrosak: "Rashod za doprinose na plaće", neoporezivoTrosak: "Rashod za neoporezive naknade",
  neto: "Obveza za neto plaće", porez: "Obveza za porez na dohodak", doprinosiIz: "Obveza za doprinose iz plaća", doprinosiNa: "Obveza za doprinose na plaće", neoporezivo: "Obveza za neoporezive naknade", obustave: "Obveza za obustave iz plaće",
};
export interface PostavkeVanjske {
  konta: KontaVanjske;
  elementi: Record<string, string>;
}

export interface VanjskaPlaca {
  id: string;
  izvor: string;
  mjesec: string;
  vrsta: VrstaObracuna;
  obracun: Pick<VanjskiObracun, "bruto" | "zaIsplatu"> & Partial<VanjskiObracun>;
  temeljnicaId: string;
  temeljnica: string;
  storniran: boolean;
}

const ELEMENTI: [element: RegExp, pocetak: string, konto: RegExp][] = [
  [/prekovremen/i, "3113", /prekovremen/i], [/prijevoz/i, "321", /prijevoz/i],
  [/jubilar|otpremnin|pomo[ćc]|dar |božić|regres|nagrad/i, "312", /ostal.*rashod.*zaposlen/i],
];
export const kontoOdHzzoa = (e: Pick<ElementPlace, "naziv">) => /hzzo|zdravstveno osiguranje.*teret|na teret (fonda|zavoda)/i.test(e.naziv);

export function kontoElementa(e: ElementPlace, zajednicki: string, zapamceno: Record<string, string>, konta: Konto[]): string {
  if (zapamceno[e.sifra]) return zapamceno[e.sifra]!;
  if (kontoOdHzzoa(e)) return "";
  const t = ELEMENTI.find(([x]) => x.test(e.naziv)), k = t && konta.find((y) => y.broj.startsWith(t[1]) && t[2].test(y.naziv));
  return k?.broj ?? zajednicki;
}

export function stavkeVanjske(o: VanjskiObracun, p: PostavkeVanjske): Stavka[] {
  const s = new Strane(), k = p.konta, obustave = o.obustave ?? 0;
  for (const [vrsta, zajednicki] of [["bruto", k.brutoTrosak], ["neoporezivo", k.neoporezivoTrosak]] as const)
    if (o.elementi) for (const e of o.elementi[vrsta]) s.duguje(p.elementi[e.sifra] || zajednicki, e.iznos);
    else s.duguje(zajednicki, o[vrsta]);
  s.duguje(k.doprinosiTrosak, o.doprinosiNa);
  s.potrazuje(k.neto, o.neto - obustave);
  s.potrazuje(k.obustave, obustave);
  s.potrazuje(k.porez, o.porez);
  s.potrazuje(k.doprinosiIz, o.doprinosiIz);
  s.potrazuje(k.doprinosiNa, o.doprinosiNa);
  s.potrazuje(k.neoporezivo, o.neoporezivo);
  return s.stavke();
}

const IZNOSI = ["bruto", "doprinosiIz", "doprinosiNa", "porez", "neto", "neoporezivo", "zaIsplatu"] as const;

export interface NovaVanjska {
  izvor: string;
  mjesec: string;
  vrsta: VrstaObracuna;
  datum: string;
  postavke: PostavkeVanjske;
}

export const isti = (place: VanjskaPlaca[], n: Pick<NovaVanjska, "izvor" | "mjesec" | "vrsta">, o: VanjskiObracun): VanjskaPlaca | undefined =>
  place.find((p) => !p.storniran && p.izvor === n.izvor && p.mjesec === n.mjesec && ((n.vrsta === "osnovni" && p.vrsta === "osnovni") || IZNOSI.every((k) => p.obracun[k] === o[k])));

export async function proknjiziVanjsku(knjige: Knjige, osobaId: string, izvor: IzvorPlace, n: NovaVanjska, { obracun, zaPrilog }: Procitano): Promise<{ id: string; temeljnicaId: string }> {
  const { konta, elementi } = n.postavke, ima = new Set((await knjige.konta()).map((k) => k.broj)), nema = [...Object.values(konta), ...Object.values(elementi)].find((k) => !ima.has(k));
  if (nema) throw new Prekrsaj("KN007", `Konto ${nema} ne postoji`);
  const bezKonta = Object.values(obracun.elementi ?? {}).flat().find((e) => kontoOdHzzoa(e) && !elementi[e.sifra]);
  if (bezKonta) throw new Prekrsaj("KN004", `Odaberite konto za ${bezKonta.sifra} ${bezKonta.naziv}`);
  const ponovljen = isti(await knjige.vanjskePlace(), n, obracun);
  if (ponovljen) throw new Prekrsaj("KN008", `Taj je obračun već proknjižen temeljnicom ${ponovljen.temeljnica}`);
  const stavke = stavkeVanjske(obracun, n.postavke), [g, m] = n.mjesec.split("-"), naziv = VRSTE_OBRACUNA[n.vrsta].toLowerCase();
  if (stavke.length < 2) throw new Prekrsaj("KN004", "U obračunu nema iznosa za knjiženje");
  const prilozi: string[] = [];
  for (const d of zaPrilog) prilozi.push((await knjige.dodajDokument(d.naziv, d.sadrzaj, osobaId, "tablica")).id);
  const t: NovaTemeljnica = {
    datum: n.datum, opis: `Plaća za ${m}/${g}, ${naziv} obračun (${izvor.naziv})`, isprava: `${izvor.naziv} ${n.mjesec} ${naziv}`, vrstaIsprave: "placa", stavke, prilozi, predlozioId: osobaId, odobrioId: osobaId,
  };
  return knjige.proknjiziVanjskuPlacu({ izvor: n.izvor, mjesec: n.mjesec, vrsta: n.vrsta, obracun }, n.postavke, t);
}

export const razlika = (naziv: string, a: Centi, b: Centi) => `${naziv} ${ispisi(a)} i ${ispisi(b)}`;
