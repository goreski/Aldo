import type { Okolina } from "./fiskal.ts";
import type { Knjige } from "./knjige.ts";
import type { Modul } from "./moduli.ts";
import type { Potrosnja, PostavkeModela } from "./razgovor.ts";

export const VRSTE_KLIJENATA = { tvrtka: "Tvrtka ili obrt", proracunski: "Proračunski korisnik", pojedinac: "Pojedinac" } as const;
export type VrstaKlijenta = keyof typeof VRSTE_KLIJENATA;

export interface NovaTvrtka {
  naziv: string;
  oib?: string;
  vrsta?: VrstaKlijenta;
  testna?: boolean;
  uPrijenosu?: boolean;
}

export const RAZINE = ["cita", "predlaze", "knjizi"] as const;
export type Razina = (typeof RAZINE)[number];

export interface Tvrtka {
  id: string;
  naziv: string;
  oib: string | null;
  vrsta: VrstaKlijenta;
  testna: boolean;
  iskljuceni: Modul[];
  nedostupni: Modul[];
  razina: Razina;
}

export const IZGLEDI = ["sustav", "svijetli", "tamni"] as const;
export const JEZICI = { hr: "Hrvatski", en: "English" } as const;
export type Jezik = keyof typeof JEZICI;
export const CRTEZI = ["lisica", "macka", "pas", "sova", "medvjed", "zec", "pingvin", "kit", "osoba-kratka", "osoba-duga", "osoba-naocale", "osoba-pundja", "osoba-brada", "osoba-kapa"] as const;
export type Crtez = (typeof CRTEZI)[number];

export interface Prikaz {
  izgled?: (typeof IZGLEDI)[number];
  jezik?: Jezik;
  slika?: Crtez | `vlastita-${string}`;
}

export interface Korisnik {
  id: string;
  ime: string;
  vrsta: "osoba" | "agent";
  korisnickoIme: string | null;
  administrator: boolean;
  iskljuceni: Modul[];
  prikaz: Prikaz;
  oib?: string;
  eposta?: string;
  epostaPromijenjena?: string;
  dvokorak?: boolean;
  osobni?: boolean;
}

export interface NovaPrijava {
  korisnickoIme: string;
  lozinka: string;
  administrator?: boolean;
}

export interface Certifikat {
  okolina: Okolina;
  kljuc: string;
  certifikat: string;
  vlasnik: string;
  izdao: string;
  vrijediDo: string;
}

export interface PotpisniCertifikat {
  id: string;
  nacin: string;
  pristup: Record<string, string>;
  lanac: string[];
  otisak: string;
}

export interface OdabraniPosrednik {
  vrsta: string;
  okolina: Okolina;
  pristup: Record<string, string>;
}

export interface OdabranaPosta { vrsta: string; pristup: Record<string, string> }

export const ROK_VRACANJA = 30 * 86_400_000;
export interface ObrisaniKlijent { id: string; naziv: string; vrsta: VrstaKlijenta; oib: string | null; obrisana: string; trajnoOd: string }
export interface ObrisaniKorisnik { id: string; ime: string; vrsta: Korisnik["vrsta"]; obrisan: string; obrisao: string }
export interface ZapisBrisanja { id: number; kada: string; radnja: "obrisan" | "vracen" | "trajno"; naziv: string; oib: string | null; ime: string; arhiva: string | null }
export interface SadrzajKlijenta {
  temeljnica: number; racuna: number; dokumenata: number;
  prvoKnjizenje: string | null; zadnjeKnjizenje: string | null;
  neposlano: number;
}

export interface StanjeBaze { naziv: string; velicina: number; klijenata: number }
export interface StanjeKopija { mapa: string; zadnja: { kada: string; velicina: number } | null }
export interface Kopija {
  naziv: string; put: string; velicina: number;
  upozorenja: string[];
}

export interface Odakle { uredjaj: string; adresa: string | null }
export interface OtvorenaPrijava extends Odakle { otisak: string; stvorena: number; koristena: number }
export type IshodPrijave = "uspjela" | "neuspjela" | "kod" | "lozinka" | "dvokorak" | "bez-dvokoraka" | "obnova";
export interface ZapisPrijave extends Odakle { id: number; kada: string; ime: string | null; ishod: IshodPrijave }

export type Pokretanje = "program" | "server" | "kod";

export class Odbijeno extends Error {}

export interface UpitTraga {
  tvrtke: string[] | null;
  osim?: string[];
  od?: string;
  do?: string;
  prije?: number;
  koliko: number;
  tko?: "agent" | "osoba";
  uspjelo?: boolean;
  samo?: string[];
  bez?: string[];
}
export interface ZapisTraga {
  id: number; kada: string; ime: string; vrsta: Korisnik["vrsta"]; tvrtkaId: string | null; tvrtka: string | null; radnja: string; ulaz: string; greska: string | null;
  predmeti: string[];
  odluke: { radnja: string; ime: string; kada: string; koliko: number }[];
}

export interface Ured {
  dodajKorisnika(ime: string, vrsta: "osoba" | "agent", prijava?: NovaPrijava): Promise<string>;
  korisnici(): Promise<Korisnik[]>;
  zaPrijavu(korisnickoIme: string): Promise<{ id: string; lozinka: string; dvokorak: { tajna: string | null } | null } | null>;
  izmijeniKorisnika(id: string, p: { ime: string; korisnickoIme: string; administrator: boolean; oib?: string }): Promise<void>;
  obrisiKorisnika(id: string, obrisaoId: string): Promise<void>;
  obrisaniKorisnici(): Promise<ObrisaniKorisnik[]>;
  spremiPrikaz(korisnikId: string, p: Prikaz): Promise<void>;
  spremiSliku(korisnikId: string, s: Crtez | Uint8Array | null): Promise<void>;
  slika(korisnikId: string): Promise<Uint8Array | null>;
  iskljuciModule(korisnikId: string, moduli: Modul[]): Promise<void>;
  promijeniLozinku(korisnikId: string, lozinka: string, osim?: string): Promise<void>;

  spremiDvokorak(korisnikId: string, d: { tajna: string; korak: number; rezervni: string[] } | null): Promise<void>;
  iskoristiKorak(korisnikId: string, korak: number): Promise<boolean>;
  iskoristiRezervni(korisnikId: string, otisak: string): Promise<boolean>;
  rezervnih(korisnikId: string): Promise<number>;

  otvoriSjednicu(otisak: string, korisnikId: string, istjece: number, odakle?: Odakle): Promise<void>;
  produljiSjednicu(otisak: string, sada: number, istjece: number): Promise<void>;
  sjednica(otisak: string, sada: number): Promise<{ korisnik: Korisnik; istjece: number; stvorena: number; koristena: number } | null>;
  obrisiSjednicu(otisak: string): Promise<void>;
  sjednice(korisnikId: string, sada: number): Promise<OtvorenaPrijava[]>;
  prekiniSjednice(korisnikId: string, koje: { otisak: string } | { osim: string }): Promise<void>;
  zabiljeziPrijavu(korisnikId: string | null, ishod: IshodPrijave, odakle: Odakle): Promise<void>;
  prijave(korisnikId: string | null, koliko: number): Promise<ZapisPrijave[]>;

  poKljucu(otisak: string): Promise<Korisnik | null>;
  dodajKljuc(otisak: string, korisnikId: string): Promise<string>;
  kljucevi(): Promise<{ id: string; korisnikId: string; ime: string; osobni: boolean; stvoren: string; koristen: string | null }[]>;
  dopustiOsobne(kljucId: string, dopusteno: boolean): Promise<void>;
  opozoviKljuc(id: string): Promise<void>;
  zabiljezi(t: { korisnikId: string; tvrtkaId: string | null; radnja: string; ulaz: string; greska: string | null; predmeti?: string[] }): Promise<void>;
  zabiljeziOdluku(t: { korisnikId: string; tvrtkaId: string; radnja: string; ulaz: string; predmeti: string[] }): Promise<void>;
  trag(u: UpitTraga): Promise<ZapisTraga[]>;

  model(): Promise<PostavkeModela | null>;
  spremiModel(p: PostavkeModela | null): Promise<void>;
  zabiljeziPotrosnju(korisnikId: string, mjesec: string, p: Potrosnja): Promise<void>;
  potrosnja(mjesec: string): Promise<Potrosnja>;
  pomocnik(osobaId: string, tvrtkaId: string): Promise<Korisnik>;

  dodajTvrtku(t: NovaTvrtka): Promise<string>;
  izmijeniTvrtku(id: string, p: { naziv: string; oib?: string; iskljuceni?: Modul[] }): Promise<void>;
  odbaciUvoz(tvrtkaId: string): Promise<void>;
  preuzmiKnjige(tvrtkaId: string, k: { baza: string; dokumenti: string }): Promise<void>;
  zavrsiPrijenos(tvrtkaId: string): Promise<void>;
  odbaciPrekinute(): Promise<void>;

  trebaTestnu(): Promise<boolean>;
  testnaDodana(): Promise<void>;
  izbaciTestnu(korisnikId?: string): Promise<boolean>;
  smijeVan(tvrtkaId: string): Promise<void>;

  sadrzajKlijenta(tvrtkaId: string): Promise<SadrzajKlijenta>;
  obrisiKlijenta(tvrtkaId: string, korisnikId: string): Promise<void>;
  vratiKlijenta(tvrtkaId: string, korisnikId: string): Promise<void>;
  smijeTrajno(tvrtkaId: string): Promise<void>;
  trajnoObrisiKlijenta(tvrtkaId: string, korisnikId: string): Promise<string | null>;
  obrisani(): Promise<ObrisaniKlijent[]>;
  povijestBrisanja(): Promise<ZapisBrisanja[]>;

  posta(): Promise<{ postavke: OdabranaPosta | null; promijenjena: string | null }>;
  spremiPostu(p: OdabranaPosta | null, isto?: boolean): Promise<void>;
  spremiEpostu(korisnikId: string, adresa: string): Promise<void>;
  dajPristup(korisnikId: string, tvrtkaId: string, razina?: Razina): Promise<void>;
  oduzmiPristup(korisnikId: string, tvrtkaId: string): Promise<void>;
  pristupi(): Promise<{ korisnikId: string; tvrtkaId: string; razina: Razina }[]>;
  sveTvrtke(): Promise<Omit<Tvrtka, "razina" | "nedostupni">[]>;
  tvrtke(korisnikId: string): Promise<Tvrtka[]>;
  knjige(korisnikId: string, tvrtkaId: string, razina?: Razina): Promise<Knjige>;
  knjigeZaAldo(tvrtkaId: string): Promise<Knjige>;

  certifikat(tvrtkaId: string): Promise<Certifikat | null>;
  spremiCertifikat(tvrtkaId: string, c: Certifikat | null): Promise<void>;
  fiskaliziraju(): Promise<string[]>;

  potpisniCertifikati(korisnikId: string): Promise<PotpisniCertifikat[]>;
  dodajPotpisniCertifikat(korisnikId: string, c: Omit<PotpisniCertifikat, "id">): Promise<string>;
  ukloniPotpisniCertifikat(korisnikId: string, id: string): Promise<void>;

  posrednik(tvrtkaId: string): Promise<OdabraniPosrednik | null>;
  spremiPosrednika(tvrtkaId: string, p: OdabraniPosrednik | null): Promise<void>;
  saljuERacune(): Promise<string[]>;

  baza(): Promise<StanjeBaze>;
  provjeriBazu(): Promise<{ klijent: string; greske: string[] }[]>;
  kopije(): Promise<StanjeKopija>;
  napraviKopiju(lozinka: string): Promise<Kopija>;
  zatvori(): Promise<void>;
}
