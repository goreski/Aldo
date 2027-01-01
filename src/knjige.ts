import type { Dopuna, NovaDopuna } from "./dopune.ts";
import type { Izmjena } from "./izmjene.ts";
import type { PozicijaKonta } from "./izvjestaji.ts";
import type { UnosDohotka } from "./dohodak.ts";
import type { UnosPd } from "./pd.ts";
import type { UnosPod } from "./gfiPod.ts";
import type { IzvorKnjiga, NovoPreneseno, Preneseno } from "./preneseno.ts";
import type { DokumentRgfi, NovaPredaja, PredajaRgfi, UnosRgfi } from "./rgfi.ts";
import type { NovoKnjizenjeImovine, PodaciSredstva, RedObracuna, Sredstvo, StavkaNabave } from "./imovina.ts";
import type { Dio, Izvod, Nalog, NoviIzvod, NoviNalog, Raspored, RedBlagajne, RedIzvoda, StavkaIzvoda } from "./izvodi.ts";
import type { KnjizenjeRacuna, RijesenaStavka } from "./prepoznavanje.ts";
import type { PorukaRazgovora } from "./razgovor.ts";
import type { NoviPrijedlog, PrijedlogTemeljnice, Prijedlog as PrijedlogPaketa } from "./paket.ts";
import type { NacrtRobe, NovoSkladiste, PripremljeniRobni, RedKarticeRobe, RedRobnog, Robni, Skladiste, SpremljeniNacrt, StanjeRobe } from "./roba.ts";
import type { FinancijskiPlan, NoviPlan, NoviRaspored, PostavkeProracuna, StavkaProracuna } from "./proracun.ts";
import type { PostavkeVanjske, VanjskaPlaca, VanjskiObracun } from "./vanjskePlace.ts";
import type { NoviPrimitak, Primitak } from "./primici.ts";
import type { Najam, ZapisNajma } from "./najam.ts";
import type { NovoUlaganje, OsobniPodaci, Ulaganje } from "./ulaganja.ts";
import type { IzvodBudzeta, PostavkeBudzeta, RacunBudzeta, StavkaBudzeta } from "./budzet.ts";
import type { NoviZapisArhiva, ZapisArhiva } from "./arhiv.ts";
import type { NovaImovina, UpisanaImovina } from "./netoImovina.ts";
import type { KadrovskiPodaci, NovaOdsutnost, Odsutnost, PotvrdeniMjesec, SatiDana } from "./kadrovska.ts";
import type { NacrtPlace, Osoba, Placa, PodaciOsobe, PostavkePlaca, Radnik, RedPlace } from "./place.ts";
import type { PoljePrijedloga, Ponuda } from "./prijedlozi.ts";
import type { Isplata, KontaIsplata, PodaciIsplate, RedProknjizeneIsplate } from "./isplate.ts";
import type { ObracunPuta, PodaciNaloga, PostavkePutnih, PutniNalog } from "./putni.ts";
import type { NovaPrijava, RacunZaPdv, RucniPodatak, RucnoKnjizenje, RucnoZaRazdoblje, UplataZaPdv, ZakljucenaPrijava } from "./pdv.ts";
import type { Obavljeno, Podsjetnik, PostavkeKalendara } from "./rokovi.ts";
import type { FiskalniZapis, NacinPlacanja, NaplataERacuna, Okolina, PodaciFiskalizacije, PrimljeniERacun, StanjeSlanja, ZapisERacuna } from "./fiskal.ts";
import type { RacunPotrosnje } from "./potrosnja.ts";
import type { Izracun, Porez, Postavke, StavkaIzlaznog, StavkaUlaznog, VrstaPdv } from "./racuni.ts";

export type Centi = number;

export interface Stavka {
  konto: string;
  duguje?: Centi;
  potrazuje?: Centi;
  partnerId?: string;
  veza?: string;
  datumRacuna?: string;
  dospijece?: string;
  razlog?: string;
}

export interface Prijedlog {
  datum: string;
  datumDokumenta?: string;
  opis: string;
  isprava: string;
  vrstaIsprave?: string;
  stavke: Stavka[];
}

export interface NovaTemeljnica extends Prijedlog {
  predlozioId: string;
  odobrioId: string;
  uvoz?: { program: string; broj?: string };
  paketId?: string;
  dokumentId?: string;
  izvor?: string;
  prilozi?: string[];
}

export interface Dokument {
  id: string;
  naziv: string;
  velicina: number;
  dodao: string;
  kada: string;
  vrsta: VrstaDokumenta;
  stanje: StanjeObrade | "provjera" | "proknjizen";
  biljeska: string | null;
  traziKonto: boolean;
  odgovor: string | null;
  paketId: string | null;
  izvodId: string | null;
  dopunaId: string | null;
  temeljnicaId: string | null;
  potpisao: string | null;
}
export interface PotpisaniDokument { naziv: string; sadrzaj: Uint8Array; izvornikId?: string; vlasnik: string; izdao: string }
export type VrstaDokumenta = "izvod" | "eracun" | "tablica" | "pdf" | "slika" | "ostalo";
export type StanjeObrade = "ceka" | "pitanje" | "spremljen";

export type StanjePaketa = "priprema" | "predan" | "odobren" | "odbacen";

export interface NoviPaket {
  naziv: string;
  program?: string;
  napomena?: string;
}

export interface PrijedlogModula {
  ekran: "place" | "izvodi" | "putni" | "imovina" | "osobe" | "odsutnosti" | "vrijeme" | "raspored" | "plan" | "poslovi" | "dividende" | "nekretnine" | "najmovi" | "turizam" | "skladiste" | "pdv" | "isplate";
  dio: string | null;
  oznaka: string | null;
  predlozioId: string;
  predlozio: string;
  koliko: number;
  zapis: string | null;
  opis: string | null;
  kada: string | null;
  rok: string | null;
  bezKonta: number;
}

export interface RedPaketa {
  id: string;
  naziv: string;
  program: string | null;
  napomena: string | null;
  stanje: StanjePaketa;
  komentar: string | null;
  predlozioId: string;
  predlozio: string;
  kada: string;
  odlucio: string | null;
  odluceno: string | null;
  prijedloga: number;
  temeljnica: number;
  racuna: number;
  pitanja: number;
}

export interface Paket extends RedPaketa {
  prijedlozi: PrijedlogPaketa[];
}

export interface OdobreniPaket {
  konta: Konto[];
  partneri: Partner[];
  temeljnice: Omit<NovaTemeljnica, "predlozioId" | "odobrioId" | "paketId">[];
  racuni: Omit<NoviRacun, "predlozioId" | "odobrioId" | "paketId">[];
}

export interface Proknjizeno {
  id: string;
  godina: number;
  broj: number;
}

export interface NoviStorno {
  temeljnicaId: string;
  datum: string;
  razlog: string;
  odobrioId: string;
}

export interface Ispravak {
  temeljnicaId: string;
  datumStorna: string;
  razlog: string;
  ispravna: NovaTemeljnica;
}

export interface IspravakIznosa {
  temeljnicaId: string;
  verzija: number;
  razlog: string;
  ispravioId: string;
  iznosi: { duguje: Centi; potrazuje: Centi }[];
  prilozi?: string[];
}

export interface Konto {
  broj: string;
  naziv: string;
}

export interface Temeljnica extends Proknjizeno {
  datum: string;
  datumDokumenta: string | null;
  opis: string;
  isprava: string;
  predlozio: string;
  odobrio: string;
  kada: string;
  storno: boolean;
  storniranaS: string | null;
  dokumentId: string | null;
  dokument: string | null;
  izvor: string | null;
  prilozi: { id: string; naziv: string }[];
  nastala: { ekran: EkranNastanka; id: string | null } | null;
  ispravci: { kada: string; ispravio: string; razlog: string; stavke: { konto: string; prijeDuguje: Centi; prijePotrazuje: Centi; duguje: Centi; potrazuje: Centi }[] }[];
  stavke: { konto: string; duguje: Centi; potrazuje: Centi; razlog: string | null; partnerId?: string; partner?: string; veza?: string; datumRacuna?: string; dospijece?: string }[];
}
export type EkranNastanka = "izlazni" | "ulazni" | "pdv" | "izvodi" | "blagajna" | "imovina" | "place" | "skladiste" | "putni" | "isplate";

export interface StavkaBezRacuna {
  temeljnicaId: string;
  godina: number;
  broj: number;
  rb: number;
  datum: string;
  opis: string;
  konto: string;
  duguje: Centi;
  potrazuje: Centi;
  partner: string | null;
}

export interface Stanje {
  prviDatum: string | null;
  zakljucenoDo: string | null;
  preneseno: boolean;
  potrosnja: boolean;
}

export interface NoviPartner {
  naziv: string;
  oib?: string;
  straniPorezniBroj?: string;
  adresa?: string;
  postanskiBroj?: string;
  mjesto?: string;
  drzava?: string;
  email?: string;
  iban?: string;
  rokPlacanja?: number;
  potrosac?: boolean;
}

export interface Partner extends NoviPartner {
  id: string;
  drzava: string;
}

export interface NoviArtikl {
  naziv: string;
  jm: string;
  cijena: number;
  pdv: VrstaPdv;
  kpd?: string;
  konto?: string;
  aktivan: boolean;
  zaliha: boolean;
  pnp?: boolean;
  povratnih?: number;
}

export interface Artikl extends NoviArtikl {
  id: string;
}

export type Smjer = "izlazni" | "ulazni";

export interface SadrzajRacuna {
  stavke: StavkaIzlaznog[] | StavkaUlaznog[];
  iznosi: Centi[];
  napomena?: string;
  datumIsporuke?: string;
  partner: Partner;
  izdavatelj?: Omit<Postavke, "konta" | "prviBroj" | "napomena" | "rokPlacanja" | "blagajnickiMaksimum">;
  ispravljaOznaku?: string;
  ispravljaDatum?: string;
  narudzba?: string;
  ugovor?: string;
  nacinPlacanja?: NacinPlacanja;
  pnp?: Izracun["pnp"];
  povratnaNaknada?: Centi;
  predujam?: boolean;
  predujmovi?: { id: string; oznaka: string; datum: string; iznos: Centi; storno?: string }[];
}

interface OsnovaRacuna {
  smjer: Smjer;
  datum: string;
  datumKnjizenja: string;
  datumPdv: string;
  poNaplati: boolean;
  dospijece: string;
  partnerId: string;
  osnovica: Centi;
  pdv: Centi;
  iznos: Centi;
}

export interface NoviRacun extends OsnovaRacuna {
  prostor?: string;
  uredaj?: string;
  oznaka?: string;
  porezi: Porez[];
  sadrzaj: SadrzajRacuna;
  ispravlja?: string;
  predlozioId: string;
  odobrioId: string;
  paketId?: string;
  dokumentId?: string;
  izvor?: string;
  temeljnica: (oznaka: string) => Prijedlog & { veza: string };
  fiskaliziraj?: (r: { broj: number; kada: string }) => PodaciFiskalizacije;
  eracun?: { okolina: Okolina; operaterOib: string };
  predujam?: boolean;
  placenoPredujmom?: Centi;
  prije?: Omit<NoviRacun, "predlozioId" | "odobrioId">[];
}

export interface OtvoreniPredujam {
  id: string;
  oznaka: string;
  datum: string;
  partnerId: string;
  partner: string;
  opis: string;
  preostalo: Centi;
}

export interface Napojnica {
  iznos: Centi;
  nacin: NacinPlacanja;
  poslano: string | null;
  greska: string | null;
  trajna: boolean;
}

export interface RedRacuna extends OsnovaRacuna {
  id: string;
  oznaka: string;
  veza: string;
  partner: string;
  ispravlja: string | null;
  otvoreno: Centi;
  storniran: boolean;
  temeljnica: string;
  fiskalno: "jir" | "ceka" | "greska" | null;
  slanje: StanjeSlanja | null;
  predujam: boolean;
}

export interface Racun extends RedRacuna {
  porezi: Porez[];
  sadrzaj: SadrzajRacuna;
  temeljnicaId: string;
  dokumentId: string | null;
  dokument: string | null;
  operater: string;
  kada: string;
  ispravci: { id: string; oznaka: string; iznos: Centi }[];
  fiskalni: FiskalniZapis | null;
  eracun: ZapisERacuna | null;
  napojnica: Napojnica | null;
}

export interface Razdoblje {
  od: string;
  do: string;
}

export interface RedDnevnika {
  id: string;
  godina: number;
  broj: number;
  datum: string;
  opis: string;
  isprava: string;
  predlozio: string;
  odobrio: string;
  rb: number;
  konto: string;
  duguje: Centi;
  potrazuje: Centi;
  datumDokumenta: string | null;
  partner: string | null;
  partnerOib: string | null;
  veza: string | null;
  dospijece: string | null;
}

export interface RedKartice {
  temeljnicaId: string;
  datum: string;
  broj: number;
  opis: string;
  isprava: string;
  duguje: Centi;
  potrazuje: Centi;
  saldo: Centi;
}

export interface KontoGlavneKnjige extends RedBilance {
  redovi: RedKartice[];
}
export interface GlavnaKnjiga {
  konta: KontoGlavneKnjige[];
  sljedeci: string | null;
}

export interface RedKarticePartnera extends Omit<RedKartice, "temeljnicaId" | "isprava"> {
  konto: string;
  veza: string | null;
}

export interface RedBilance {
  konto: string;
  naziv: string;
  pocetni: Centi;
  duguje: Centi;
  potrazuje: Centi;
  saldo: Centi;
}

export interface OtvorenaStavka {
  konto: string;
  partnerId: string;
  partner: string;
  veza: string;
  datumRacuna: string | null;
  dospijece: string | null;
  saldo: Centi;
}

export type Pravilo = "KN001" | "KN002" | "KN003" | "KN004" | "KN005" | "KN006" | "KN007" | "KN008" | "KN009";

export class Prekrsaj extends Error {
  readonly code: Pravilo;

  constructor(code: Pravilo, poruka: string, options?: ErrorOptions) {
    super(poruka, options);
    this.code = code;
  }
}

export interface Knjige {
  dodajKonto(k: Konto): Promise<void>;
  dodajKonta(k: Konto[]): Promise<void>;
  konta(sPrometom?: Razdoblje): Promise<Konto[]>;
  dodajPlan(konta: Konto[], skupine: Konto[], raspored: PozicijaKonta[]): Promise<void>;
  skupineKonta(): Promise<Konto[]>;
  ranijiUnosi(polje: PoljePrijedloga): Promise<Ponuda[]>;
  dodajPartnera(p: NoviPartner): Promise<string>;
  izmijeniPartnera(id: string, p: NoviPartner): Promise<void>;
  partneri(): Promise<Partner[]>;

  postavke(): Promise<Postavke | null>;
  spremiPostavke(p: Postavke): Promise<void>;
  artikli(): Promise<Artikl[]>;
  spremiArtikl(a: NoviArtikl, id?: string): Promise<string>;

  upisiRacun(r: NoviRacun): Promise<{ id: string; oznaka: string; prije: string[] }>;
  otvoreniPredujmovi(): Promise<OtvoreniPredujam[]>;
  upisiNapojnicu(racunId: string, n: { iznos: Centi; nacin: NacinPlacanja }, t: NovaTemeljnica | null): Promise<void>;
  zbrojNapojnica(): Promise<{ primljeno: Centi; neprijavljeno: Centi }>;
  napojniceZaSlanje(): Promise<{ racunId: string }[]>;
  zabiljeziNapojnicu(racunId: string, ishod: { poslano: true } | { greska: string; trajna: boolean }): Promise<void>;
  racuni(smjer: Smjer, r: Razdoblje): Promise<RedRacuna[]>;
  racun(id: string): Promise<Racun | null>;
  bezJira(): Promise<{ id: string; oznaka: string; kada: string; greska: string | null; trajna: boolean }[]>;
  otvoreniERacuni(): Promise<{ id: string; oznaka: string; kada: string; stanje: StanjeSlanja; opis: string | null; trajna: boolean }[]>;
  poslaniXml(racunId: string): Promise<string | null>;
  zabiljeziERacun(racunId: string, i: { posrednik: string; vanjskiId: string; xml: string } | { greska: string; trajna: boolean } | { stanje: Exclude<StanjeSlanja, "ceka">; opis?: string }): Promise<void>;
  naplateZaPrijavu(doDatuma: string): Promise<NaplataERacuna[]>;
  zabiljeziNaplatu(racunId: string, datum: string, iznos: Centi, korisnikId: string): Promise<void>;
  primljeniERacuni(): Promise<PrimljeniERacun[]>;
  dodajPrimljeni(e: Pick<PrimljeniERacun, "posrednik" | "okolina" | "vanjskiId" | "dokumentId">): Promise<void>;
  zabiljeziOdbijanje(e: Pick<PrimljeniERacun, "posrednik" | "okolina" | "vanjskiId">, razlog: string, korisnikId: string): Promise<void>;
  zabiljeziSlanje(racunId: string, ishod: ({ jir: string } | { greska: string; trajna: boolean }) & { naknadno?: boolean }): Promise<void>;

  racuniZaPdv(r: Razdoblje): Promise<{ racuni: RacunZaPdv[]; uplate: UplataZaPdv[] }>;
  racuniPotrosnje(r: Razdoblje): Promise<RacunPotrosnje[]>;
  rucnaKnjizenja(r: Razdoblje, konta: string[]): Promise<RucnoKnjizenje[]>;
  pdvRucno(razdoblje: string): Promise<RucnoZaRazdoblje | null>;
  spremiPdvRucno(razdoblje: string, podaci: RucniPodatak[], korisnikId: string): Promise<void>;
  pdvPrijave(razdoblje: string): Promise<ZakljucenaPrijava[]>;
  zakljuciPdvPrijavu(p: NovaPrijava): Promise<void>;

  spremiIzvod(i: Omit<NoviIzvod, "stavke"> & { konto: string; dokumentId?: string; stavke: StavkaIzvoda[] }, korisnikId: string): Promise<string>;
  izvodi(): Promise<RedIzvoda[]>;
  izvod(id: string): Promise<Izvod | null>;
  obrisiIzvod(id: string): Promise<void>;
  spremiRaspored(id: string, r: Map<number, Raspored | null>): Promise<void>;
  neproknjizeniDijelovi(): Promise<Dio[]>;
  ranijiRaspored(): Promise<Map<string, Dio>>;
  knjizenjaRacuna(konto: string, r: Razdoblje): Promise<KnjizenjeRacuna[]>;
  rijeseneStavke(konto: string, r: Razdoblje, osimIzvoda?: string): Promise<RijesenaStavka[]>;
  proknjiziIzvod(id: string, osobaId: string, t: NovaTemeljnica[]): Promise<void>;
  ponistiIzvod(id: string, osobaId: string, razlog: string, datum?: string): Promise<void>;

  upisiNalog(n: Omit<NoviNalog, "dijelovi"> & { konto: string; iznos: Centi }, osobaId: string, temeljnica: (broj: number) => NovaTemeljnica): Promise<{ id: string; broj: number }>;
  nalog(id: string): Promise<(Nalog & { temeljnicaId: string }) | null>;
  blagajna(r: Razdoblje, konto: string): Promise<Omit<RedBlagajne, "saldo">[]>;

  sredstva(): Promise<Sredstvo[]>;
  spremiSredstva(s: (PodaciSredstva & { id?: string })[], predlozioId: string, potvrdioId?: string): Promise<string[]>;
  potvrdiSredstva(id: string[], osobaId: string): Promise<void>;
  obrisiSredstvo(id: string): Promise<void>;
  proknjiziImovinu(k: NovoKnjizenjeImovine): Promise<void>;
  knjizenjaImovine(): Promise<RedObracuna[]>;
  stavkeNabave(): Promise<StavkaNabave[]>;

  osobe(): Promise<Osoba[]>;
  radnici(): Promise<Radnik[]>;
  spremiRadnike(r: (PodaciOsobe & { id?: string })[], predlozioId: string, potvrdioId?: string): Promise<string[]>;
  potvrdiRadnike(id: string[], osobaId: string): Promise<void>;
  kadrovski(): Promise<{ radnikId: string; podaci: KadrovskiPodaci }[]>;
  spremiKadrovske(radnikId: string, p: KadrovskiPodaci): Promise<void>;
  odsutnosti(): Promise<Odsutnost[]>;
  dodajOdsutnosti(o: NovaOdsutnost[], predlozioId: string, potvrdioId?: string): Promise<string[]>;
  potvrdiOdsutnosti(id: string[], osobaId: string): Promise<void>;
  obrisiOdsutnost(id: string): Promise<void>;
  upisaniDani(mjesec: string): Promise<(SatiDana & { radnikId: string })[]>;
  upisiDane(d: (SatiDana & { radnikId: string })[], korisnikId: string): Promise<void>;
  obrisiDan(radnikId: string, dan: string): Promise<void>;
  prekovremeniPrije(mjesec: string): Promise<Record<string, number>>;
  radniMjeseci(mjesec: string): Promise<PotvrdeniMjesec[]>;
  potvrdiRadniMjesec(mjesec: string, r: Pick<PotvrdeniMjesec, "radnikId" | "dani">[], osobaId: string): Promise<void>;
  otvoriRadniMjesec(radnikId: string, mjesec: string): Promise<void>;
  obrisiRadnika(id: string): Promise<void>;
  postavkePlaca(): Promise<PostavkePlaca | null>;
  spremiPostavkePlaca(p: PostavkePlaca): Promise<void>;
  place(): Promise<Placa[]>;
  spremiPlacu(n: NacrtPlace, korisnikId: string): Promise<string>;
  obrisiPlacu(id: string): Promise<void>;
  proknjiziPlacu(id: string, ulaz: string, redovi: RedPlace[], t: NovaTemeljnica): Promise<void>;

  postavkePutnih(): Promise<PostavkePutnih | null>;
  spremiPostavkePutnih(p: PostavkePutnih): Promise<void>;
  putni(): Promise<PutniNalog[]>;
  spremiPutni(n: { id?: string; radnikId: string; nalog: PodaciNaloga }, korisnikId: string): Promise<string>;
  spremiObracunPuta(id: string, o: ObracunPuta, korisnikId: string): Promise<void>;
  izdajPutni(id: string, verzija: number, osobaId: string): Promise<string>;
  ponistiPutni(id: string, razlog: string): Promise<void>;
  obrisiPutni(id: string): Promise<void>;
  proknjiziPutni(id: string, verzija: number, p: NonNullable<PutniNalog["proknjizeno"]>, t: NovaTemeljnica): Promise<void>;

  postavkeIsplata(): Promise<KontaIsplata | null>;
  spremiPostavkeIsplata(k: KontaIsplata): Promise<void>;
  isplate(): Promise<Isplata[]>;
  spremiIsplatu(i: { id?: string; podaci: PodaciIsplate }, korisnikId: string): Promise<string>;
  obrisiIsplatu(id: string): Promise<void>;
  proknjiziIsplatu(id: string, verzija: number, redovi: RedProknjizeneIsplate[], t: NovaTemeljnica): Promise<void>;

  dodajDokument(naziv: string, sadrzaj: Uint8Array, korisnikId: string, vrsta?: VrstaDokumenta): Promise<{ id: string; vecPostoji: boolean }>;
  dodajPotpisani(d: PotpisaniDokument, korisnikId: string): Promise<string>;
  dokumenti(): Promise<Dokument[]>;
  oznaciDokument(id: string, o: { stanje: StanjeObrade; biljeska?: string; traziKonto?: boolean; odgovor?: string }): Promise<void>;
  dokument(id: string): Promise<{ naziv: string; sadrzaj: Uint8Array } | null>;

  otvoriPaket(p: NoviPaket, korisnikId: string): Promise<string>;
  paketi(): Promise<RedPaketa[]>;
  dopune(): Promise<Dopuna[]>;
  spremiDopunu(d: NovaDopuna & { id?: string }, korisnikId: string): Promise<string>;
  obrisiDopunu(id: string): Promise<void>;
  izmjene(dana?: number): Promise<Izmjena[]>;
  spremiIzmjenu(i: { id?: string; radnja: string; ulaz: Record<string, unknown>; razlog?: string }, korisnikId: string): Promise<string>;
  odluciIzmjenu(id: string, o: { stanje: "odobreno" | "odbijeno"; osobaId: string; komentar?: string; bezUlaza: boolean }): Promise<void>;
  prijedloziModula(): Promise<PrijedlogModula[]>;
  odbaciPrijedlogModula(p: Pick<PrijedlogModula, "ekran" | "dio" | "oznaka" | "predlozioId" | "koliko">): Promise<string[]>;
  paket(id: string): Promise<Paket | null>;
  dodajUPaket(id: string, p: NoviPrijedlog[]): Promise<void>;
  ukloniIzPaketa(id: string, rb?: number[]): Promise<number>;
  predajPaket(id: string): Promise<void>;
  izostaviPrijedlog(id: string, rb: number, izostavi: boolean): Promise<void>;
  izmijeniPrijedlog(id: string, rb: number, podaci: PrijedlogTemeljnice): Promise<void>;
  vratiPaket(id: string, komentar: string): Promise<void>;
  odbaciPaket(id: string, korisnikId: string, komentar?: string): Promise<void>;
  odobriPaket(id: string, korisnikId: string, p: OdobreniPaket): Promise<void>;
  otisciTemeljnica(): Promise<Set<string>>;

  proknjizi(t: NovaTemeljnica): Promise<Proknjizeno>;
  storniraj(s: NoviStorno): Promise<Proknjizeno>;
  ispravi(i: Ispravak): Promise<Proknjizeno>;
  ispraviIznose(i: IspravakIznosa): Promise<Proknjizeno>;
  ovisiOIznosima(temeljnicaId: string, kontaPdv: string[]): Promise<{ prijava: string | null; izvod: string | null }>;
  zakljuci(doDatuma: string, zakljucioId: string): Promise<void>;

  stanje(): Promise<Stanje>;
  temeljnica(id: string): Promise<Temeljnica | null>;
  dodajPrilog(temeljnicaId: string, dokumentId: string, korisnikId: string): Promise<void>;
  makniPrilog(temeljnicaId: string, dokumentId: string, korisnikId: string): Promise<void>;
  temeljnice(r: Razdoblje, u: { preskoci: number; koliko: number; konto?: string; redoslijed?: "uzlazno" | "silazno" }): Promise<{ brojTemeljnica: number; duguje: Centi; potrazuje: Centi; temeljnice: Temeljnica[] }>;
  dnevnik(r: Razdoblje): Promise<RedDnevnika[]>;
  kartica(r: Razdoblje, konto: string): Promise<{ pocetni: Centi; redovi: RedKartice[] }>;
  glavnaKnjiga(r: Razdoblje, u: { konto?: string; odKonta?: string; koliko: number }): Promise<GlavnaKnjiga>;
  skladista(): Promise<Skladiste[]>;
  spremiSkladiste(s: NovoSkladiste, id?: string): Promise<string>;
  zalihe(naDan: string): Promise<StanjeRobe[]>;
  karticaRobe(artiklId: string, skladisteId?: string): Promise<RedKarticeRobe[]>;
  zadnjiRobni(): Promise<number>;
  upisiRobni(d: PripremljeniRobni, osobaId: string): Promise<{ id: string; oznaka: string }>;
  ponistiRobni(id: string, osobaId: string, datum: string, razlog: string): Promise<void>;
  robniDokumenti(r: Razdoblje): Promise<RedRobnog[]>;
  robni(id: string): Promise<Robni | null>;
  stavkeZaRobu(kontaNabave: string[]): Promise<{ racunId: string; smjer: Smjer; oznaka: string; datum: string; partner: string; stavka: StavkaUlaznog | StavkaIzlaznog; zaprimljeno: Centi; imaDokument: boolean }[]>;
  spremiRobniNacrt(n: NacrtRobe, korisnikId: string): Promise<string>;
  robniNacrti(): Promise<SpremljeniNacrt[]>;
  obrisiRobniNacrt(id: string): Promise<void>;

  ulaganja(): Promise<Ulaganje[]>;
  spremiUlaganja(u: (NovoUlaganje & { id?: string })[], predlozioId: string, potvrdioId?: string): Promise<string[]>;
  potvrdiUlaganja(id: string[], osobaId: string): Promise<void>;
  obrisiUlaganje(id: string): Promise<void>;
  primiciKapitala(): Promise<Primitak[]>;
  spremiPrimitkeKapitala(p: (NoviPrimitak & { id?: string })[], predlozioId: string, potvrdioId?: string): Promise<string[]>;
  potvrdiPrimitkeKapitala(id: string[], osobaId: string): Promise<void>;
  obrisiPrimitakKapitala(id: string): Promise<void>;
  oznaciPrijavljeno(id: string[], dan: string | null): Promise<void>;
  najam(): Promise<Najam>;
  spremiNajam(z: ZapisNajma[], predlozioId: string, potvrdioId?: string): Promise<string[]>;
  potvrdiNajam(id: string[], osobaId: string): Promise<void>;
  obrisiNajam(id: string): Promise<void>;
  osobniPodaci(): Promise<OsobniPodaci | null>;
  spremiOsobnePodatke(o: OsobniPodaci): Promise<void>;

  racuniBudzeta(): Promise<RacunBudzeta[]>;
  spremiRacunBudzeta(r: Omit<RacunBudzeta, "id"> & { id?: string }): Promise<string>;
  izvodiBudzeta(): Promise<IzvodBudzeta[]>;
  spremiIzvodBudzeta(i: Omit<IzvodBudzeta, "id" | "stavaka" | "dokumentId"> & { dokumentId?: string }, stavke: Omit<StavkaBudzeta, "id" | "racunId" | "izvodId">[], korisnikId: string): Promise<string>;
  obrisiIzvodBudzeta(id: string): Promise<void>;
  stavkeBudzeta(): Promise<StavkaBudzeta[]>;
  dodajStavkuBudzeta(s: Omit<StavkaBudzeta, "id" | "izvodId">): Promise<string>;
  obrisiStavkuBudzeta(id: string): Promise<void>;
  rasporediBudzet(r: Pick<StavkaBudzeta, "id" | "kategorija" | "izvor">[]): Promise<void>;
  postavkeBudzeta(): Promise<PostavkeBudzeta | null>;
  spremiPostavkeBudzeta(p: PostavkeBudzeta): Promise<void>;

  arhiv(): Promise<ZapisArhiva[]>;
  spremiUArhiv(z: NoviZapisArhiva & { id?: string; dokumenti: string[] }, korisnikId: string): Promise<string>;
  obrisiIzArhiva(id: string): Promise<void>;

  imovinaOsobe(): Promise<UpisanaImovina[]>;
  spremiImovinuOsobe(i: NovaImovina & { id?: string }, korisnikId: string): Promise<string>;
  obrisiImovinuOsobe(id: string): Promise<void>;

  godisnjiDohodak(godina: number): Promise<UnosDohotka | null>;
  spremiGodisnjiDohodak(godina: number, u: UnosDohotka, korisnikId: string): Promise<void>;

  postavkeProracuna(): Promise<PostavkeProracuna>;
  spremiPostavkeProracuna(p: PostavkeProracuna): Promise<void>;
  vanjskePlace(): Promise<VanjskaPlaca[]>;
  postavkeVanjskePlace(izvor: string): Promise<PostavkeVanjske | null>;
  proknjiziVanjskuPlacu(p: Pick<VanjskaPlaca, "izvor" | "mjesec" | "vrsta"> & { obracun: VanjskiObracun }, postavke: PostavkeVanjske, t: NovaTemeljnica): Promise<{ id: string; temeljnicaId: string }>;
  stavkeProracuna(godina: number): Promise<StavkaProracuna[]>;
  rasporedi(r: NoviRaspored[], predlozioId: string, potvrdioId?: string): Promise<void>;
  planovi(godina: number): Promise<FinancijskiPlan[]>;
  spremiPlan(p: NoviPlan, korisnikId: string): Promise<string>;
  donesiPlan(id: string, osobaId: string): Promise<void>;
  obrisiPlan(id: string): Promise<void>;

  karticaPartnera(r: Razdoblje, partnerId: string): Promise<{ pocetni: Centi; redovi: RedKarticePartnera[] }>;
  brutoBilanca(r: Razdoblje, bezZakljucka?: boolean): Promise<RedBilance[]>;
  rasporedIzvjestaja(): Promise<PozicijaKonta[]>;
  spremiRasporedIzvjestaja(r: PozicijaKonta[]): Promise<void>;
  unosPd(godina: number): Promise<UnosPd | null>;
  spremiUnosPd(godina: number, u: UnosPd, korisnikId: string): Promise<void>;
  unosRgfi(godina: number): Promise<UnosRgfi | null>;
  spremiUnosRgfi(godina: number, u: UnosRgfi, korisnikId: string): Promise<void>;
  izvoriKnjiga(): Promise<IzvorKnjiga[]>;
  preneseno(): Promise<Preneseno[]>;
  spremiPreneseno(program: string, zapisi: NovoPreneseno[]): Promise<void>;
  unosPod(godina: number): Promise<UnosPod | null>;
  spremiUnosPod(godina: number, u: UnosPod, korisnikId: string): Promise<void>;
  godineRgfi(): Promise<number[]>;
  dokumentiRgfi(): Promise<DokumentRgfi[]>;
  dodajDokumentRgfi(d: Pick<DokumentRgfi, "godina" | "vrsta" | "dokumentId"> & { otisak?: string; umjesto: boolean }, korisnikId: string): Promise<string>;
  makniDokumentRgfi(id: string): Promise<void>;
  predajeRgfi(): Promise<PredajaRgfi[]>;
  upisiPredajuRgfi(p: NovaPredaja, korisnikId: string): Promise<string>;
  ukloniPredajuRgfi(id: string): Promise<void>;
  otvoreneStavke(naDan: string): Promise<OtvorenaStavka[]>;

  postavkeKalendara(): Promise<PostavkeKalendara | null>;
  spremiPostavkeKalendara(p: PostavkeKalendara): Promise<void>;
  podsjetnici(r: Razdoblje): Promise<Podsjetnik[]>;
  dodajPodsjetnik(p: Pick<Podsjetnik, "datum" | "tekst">, korisnikId: string): Promise<string>;
  obrisiPodsjetnik(id: string): Promise<boolean>;
  obavljeniRokovi(): Promise<Obavljeno[]>;
  oznaciRok(kljuc: string, korisnikId: string | null): Promise<void>;

  bezRacuna(naDan: string, skupine: string[], konta: string[]): Promise<{ salda: { konto: string; saldo: Centi }[]; stavke: StavkaBezRacuna[] }>;

  razgovori(osobaId: string): Promise<{ id: string; naslov: string; promijenjen: string }[]>;
  razgovor(id: string, osobaId: string): Promise<PorukaRazgovora[]>;
  dodajPoruku(id: string | undefined, osobaId: string, p: Omit<PorukaRazgovora, "kada">): Promise<string>;
  obrisiRazgovor(id: string, osobaId: string): Promise<void>;

  tablice(): AsyncIterable<{ naziv: string; redovi: Record<string, unknown>[] }>;
  provjeri(): Promise<string[]>;
}
