import { type NacinPlacanja, prevelikaGotovina } from "./fiskal.ts";
import { ispisi, omjer } from "./iznos.ts";
import type { Centi, Knjige, NoviRacun, Partner, Prijedlog, Racun, Stavka } from "./knjige.ts";
import { Prekrsaj } from "./knjige.ts";
import { ZADANA_TVRTKE, zadanaKonta } from "./zadanaKonta.ts";

export type Stopa = 25 | 13 | 5;
export const STOPE: Stopa[] = [25, 13, 5];

export type VrstaPdv = "25" | "13" | "5" | "prijenos" | "eu-dobra" | "eu-usluge" | "strane-usluge" | "izvoz" | "oslobodeno" | "oslobodeno-odbitak" | "nula" | "izvan";

interface OpisPdv {
  naziv: string;
  stopa: number;
  smjer: "oba" | "izlazni" | "ulazni";
  obrnuto?: boolean;
  napomena?: string;
  uzOdredbu?: string;
}

export const VRSTE_PDV: Record<VrstaPdv, OpisPdv> = {
  "25": { naziv: "25 %", stopa: 25, smjer: "oba" },
  "13": { naziv: "13 %", stopa: 13, smjer: "oba" },
  "5": { naziv: "5 %", stopa: 5, smjer: "oba" },
  prijenos: { naziv: "Prijenos porezne obveze u RH", stopa: 0, smjer: "oba", obrnuto: true, napomena: "Prijenos porezne obveze prema čl. 75. st. 3. Zakona o PDV-u." },
  "eu-dobra": { naziv: "Dobra, EU", stopa: 0, smjer: "oba", obrnuto: true, napomena: "Oslobođeno PDV-a prema čl. 41. st. 1. Zakona o PDV-u, isporuka dobara unutar EU." },
  "eu-usluge": { naziv: "Usluge, EU", stopa: 0, smjer: "oba", obrnuto: true, napomena: "Prijenos porezne obveze (reverse charge) prema čl. 17. st. 1. Zakona o PDV-u." },
  "strane-usluge": { naziv: "Usluge, izvan EU", stopa: 0, smjer: "oba", obrnuto: true, napomena: "Ne podliježe hrvatskom PDV-u prema čl. 17. st. 1. Zakona o PDV-u." },
  izvoz: { naziv: "Izvoz dobara", stopa: 0, smjer: "izlazni", napomena: "Oslobođeno PDV-a prema čl. 45. st. 1. Zakona o PDV-u, izvoz." },
  oslobodeno: { naziv: "Oslobođeno PDV-a", stopa: 0, smjer: "oba", uzOdredbu: "Oslobođeno PDV-a" },
  "oslobodeno-odbitak": { naziv: "Ostala oslobođenja s pravom na odbitak", stopa: 0, smjer: "izlazni", uzOdredbu: "Oslobođeno PDV-a" },
  nula: { naziv: "0 %", stopa: 0, smjer: "oba", uzOdredbu: "PDV po stopi 0 %" },
  izvan: { naziv: "Bez PDV-a", stopa: 0, smjer: "oba", napomena: "PDV nije obračunat prema čl. 90. st. 2. Zakona o PDV-u." },
};

export interface StavkaIzlaznog {
  naziv: string;
  jm: string;
  kolicina: number;
  cijena: number;
  popust?: number;
  pdv: VrstaPdv;
  razlog?: string;
  kpd?: string;
  konto?: string;
  artiklId?: string;
  pnp?: boolean;
  povratnih?: number;
}

export interface StavkaUlaznog {
  opis: string;
  konto: string;
  osnovica: Centi;
  pdv: VrstaPdv;
  pdvIznos: Centi;
  stopa?: Stopa;
  odbitakPosto: number;
}

export interface Porez {
  vrsta: VrstaPdv;
  stopa: number;
  osnovica: Centi;
  pdv: Centi;
  odbitak?: Centi;
}

export interface Izracun {
  stavke: Centi[];
  porezi: Porez[];
  osnovica: Centi;
  pdv: Centi;
  pnp?: { postotak: number; osnovica: Centi; iznos: Centi };
  povratnaNaknada?: Centi;
  iznos: Centi;
}

export interface Postavke {
  naziv: string;
  oib: string;
  adresa: string;
  postanskiBroj: string;
  mjesto: string;
  iban: string;
  email?: string;
  telefon?: string;
  uSustavuPdv: boolean;
  poNaplati: boolean;
  razdobljePdv?: "mjesec" | "tromjesecje";
  ispostava?: string;
  prostor: string;
  uredaj: string;
  prviBroj?: { godina: number; broj: number };
  rokPlacanja: number;
  blagajnickiMaksimum?: Centi;
  porezNaPotrosnju?: number;
  opcina?: string;
  povratnaNaknada?: Centi;
  napomena?: string;
  konta: {
    kupci: string;
    dobavljaci: string;
    prihod: string;
    banka: string;
    blagajna?: string;
    pdv?: Record<Stopa, string>;
    pretporez?: Record<Stopa, string>;
    pdvPrijenos?: string;
    pretporezPrijenos?: string;
    pdvObracun?: string;
    predujmovi?: string;
    porezNaPotrosnju?: string;
    povratnaNaknada?: string;
    napojnice?: string;
  };
}

export interface NoviIzlazni {
  partnerId: string;
  datum: string;
  datumIsporuke?: string;
  dospijece: string;
  nacinPlacanja?: NacinPlacanja;
  narudzba?: string;
  ugovor?: string;
  stavke: StavkaIzlaznog[];
  napomena?: string;
  ispravlja?: string;
  predujam?: boolean;
  predujmovi?: { racunId: string; iznos?: Centi }[];
}

export interface NoviUlazni {
  partnerId: string;
  oznaka: string;
  datum: string;
  datumKnjizenja: string;
  datumPdv?: string;
  poNaplati?: boolean;
  dospijece: string;
  stavke: StavkaUlaznog[];
  napomena?: string;
  ispravlja?: string;
}

const zbroj = (n: number[]) => n.reduce((a, b) => a + b, 0);

function grupe<S extends { pdv: VrstaPdv; stopa?: number }>(stavke: S[]): Map<string, S[]> {
  const g = new Map<string, S[]>();
  for (const s of stavke) {
    const k = `${s.pdv}/${s.stopa ?? ""}`;
    g.set(k, [...(g.get(k) ?? []), s]);
  }
  return g;
}

const iznosStavke = (s: StavkaIzlaznog) => omjer(s.kolicina * (10_000 - (s.popust ?? 0)), s.cijena, 1_000_000_000);

export type Pristojbe = Pick<Postavke, "porezNaPotrosnju" | "povratnaNaknada">;

export function izracunajIzlazni(stavke: StavkaIzlaznog[], pristojbe: Pristojbe = {}): Izracun {
  const neto = stavke.map(iznosStavke);
  const porezi = [...grupe(stavke).values()].map((g): Porez => {
    const vrsta = g[0]!.pdv, stopa = VRSTE_PDV[vrsta].stopa, osnovica = zbroj(g.map((s) => neto[stavke.indexOf(s)]!));
    return { vrsta, stopa, osnovica, pdv: omjer(osnovica, stopa, 100) };
  });
  const osnovica = zbroj(neto), pdv = zbroj(porezi.map((p) => p.pdv));
  const pice = zbroj(neto.filter((_, i) => stavke[i]!.pnp)), postotak = pristojbe.porezNaPotrosnju ?? 0, pnp = { postotak, osnovica: pice, iznos: omjer(pice, postotak, 10_000) };
  const povratnaNaknada = zbroj(stavke.map((s) => omjer(s.kolicina * (s.povratnih ?? 0), pristojbe.povratnaNaknada ?? 0, 1000)));
  return { stavke: neto, porezi, osnovica, pdv, ...(pnp.iznos && { pnp }), ...(povratnaNaknada && { povratnaNaknada }), iznos: osnovica + pdv + pnp.iznos + povratnaNaknada };
}

export const preostalo = (r: Pick<Racun, "iznos" | "ispravci">): Centi => r.iznos + zbroj(r.ispravci.map((i) => i.iznos));

function izracunajPredujam(s: StavkaIzlaznog, izvorni?: Izvorni): Izracun {
  const stopa = VRSTE_PDV[s.pdv].stopa, iznos = iznosStavke(s), prije = izvorni ? preostalo(izvorni) : 0, sadrzan = (c: Centi) => c - omjer(c, 100, 100 + stopa);
  const pdv = sadrzan(prije + iznos) - sadrzan(prije), osnovica = iznos - pdv;
  return { stavke: [osnovica], porezi: [{ vrsta: s.pdv, stopa, osnovica, pdv }], osnovica, pdv, iznos };
}
export const izracunajRacun = (n: Pick<NoviIzlazni, "stavke" | "predujam">, pristojbe?: Pristojbe, izvorni?: Izvorni): Izracun =>
  (n.predujam && n.stavke.length === 1 ? izracunajPredujam(n.stavke[0]!, izvorni) : izracunajIzlazni(n.stavke, pristojbe));

export function izracunajUlazni(stavke: StavkaUlaznog[]): Izracun {
  const obrnuto = (s: StavkaUlaznog) => !!VRSTE_PDV[s.pdv].obrnuto;
  const pdvStavke = (s: StavkaUlaznog) => (obrnuto(s) ? omjer(s.osnovica, s.stopa ?? 25, 100) : s.pdvIznos);
  const porezi = [...grupe(stavke).values()].map((g): Porez => {
    const vrsta = g[0]!.pdv;
    return {
      vrsta, stopa: obrnuto(g[0]!) ? g[0]!.stopa ?? 25 : VRSTE_PDV[vrsta].stopa,
      osnovica: zbroj(g.map((s) => s.osnovica)), pdv: zbroj(g.map(pdvStavke)), odbitak: zbroj(g.map((s) => omjer(pdvStavke(s), s.odbitakPosto, 100))),
    };
  });
  const osnovica = zbroj(stavke.map((s) => s.osnovica));
  const pdv = zbroj(stavke.filter((s) => !obrnuto(s)).map((s) => s.pdvIznos));
  return { stavke: stavke.map((s) => s.osnovica + (obrnuto(s) ? 0 : s.pdvIznos)), porezi, osnovica, pdv, iznos: osnovica + pdv };
}

export function trosakStavke(x: StavkaUlaznog): { stopa: number; pdv: Centi; odbitak: Centi; trosak: Centi } {
  const v = VRSTE_PDV[x.pdv], stopa = v.obrnuto ? x.stopa ?? 25 : v.stopa, pdv = v.obrnuto ? omjer(x.osnovica, stopa, 100) : x.pdvIznos, odbitak = omjer(pdv, x.odbitakPosto, 100);
  return { stopa, pdv, odbitak, trosak: x.osnovica + pdv - odbitak };
}

export const napomenePdv = (stavke: StavkaIzlaznog[], poNaplati = false): string[] => [...new Set([
  ...stavke.map((s) => (VRSTE_PDV[s.pdv].uzOdredbu ? `${VRSTE_PDV[s.pdv].uzOdredbu}: ${s.razlog}` : VRSTE_PDV[s.pdv].napomena)),
  poNaplati && stavke.some((s) => VRSTE_PDV[s.pdv].stopa) ? "Obračun prema naplaćenim naknadama." : undefined,
].filter((n) => n !== undefined))];

export class Strane {
  readonly #m = new Map<string, Centi>();
  duguje(konto: string, c: Centi) { this.#m.set(konto, (this.#m.get(konto) ?? 0) + c); }
  potrazuje(konto: string, c: Centi) { this.duguje(konto, -c); }
  salda(): [string, Centi][] { return [...this.#m].filter(([, c]) => c); }
  stavke(): Stavka[] {
    return this.salda().map(([konto, c]) => (c > 0 ? { konto, duguje: c } : { konto, potrazuje: -c }));
  }
}

const odbij = (poruka: string): never => { throw new Prekrsaj("KN004", poruka); };

export function kontoPdv(p: Postavke, koji: "pdv" | "pretporez", vrsta: VrstaPdv, stopa: number): string {
  const k = VRSTE_PDV[vrsta].obrnuto ? (koji === "pdv" ? p.konta.pdvPrijenos : p.konta.pretporezPrijenos) : p.konta[koji]?.[stopa as Stopa];
  return k ?? odbij(`U podacima tvrtke odaberite konto za ${koji === "pdv" ? "obvezu PDV-a" : "pretporez"}${VRSTE_PDV[vrsta].obrnuto ? " kod prijenosa porezne obveze" : ` od ${stopa} %`}`);
}

const nastavakVeze = (oznaka: string, datum: string) => `${oznaka}/${datum.slice(0, 4)}`;

type Izvorni = Pick<Racun, "oznaka" | "datum" | "veza" | "poNaplati" | "iznos" | "ispravci" | "sadrzaj"> | null;
export type Sastavljen = Omit<NoviRacun, "predlozioId" | "odobrioId">;

function provjeriIznos(p: Postavke | null, i: Izracun, izvorni: Izvorni): asserts p is Postavke {
  if (!p) odbij("Prije prvog računa ispunite podatke tvrtke");
  if (!i.iznos) odbij("Ukupan iznos računa ne može biti nula");
  if (i.iznos < 0 && !izvorni) odbij("Negativan račun mora biti ispravak postojećeg računa");
}

function rasporediPredujmove(partner: Partner, n: Omit<NoviIzlazni, "partnerId">, iznosRacuna: Centi, racuni: Racun[]): { r: Racun; iznos: Centi }[] {
  if (!n.predujmovi?.length) return [];
  if (n.predujam || n.ispravlja) odbij("Predujam se zatvara samo običnim računom");
  if (new Set(n.predujmovi.map((u) => u.racunId)).size !== n.predujmovi.length) odbij("Isti predujam naveden je dvaput");
  let ostaje = iznosRacuna;
  return n.predujmovi.map((u) => {
    const r = racuni.find((x) => x.id === u.racunId && x.partnerId === partner.id && x.predujam && !x.ispravlja) ?? odbij("Račun za predujam ne postoji kod tog kupca");
    const ima = preostalo(r), iznos = u.iznos ?? Math.min(ima, ostaje);
    if (u.iznos === undefined ? !ima : iznos <= 0 || iznos > ima) odbij(`Od predujma ${r.oznaka} preostalo je ${ispisi(ima)}`);
    if (iznos <= 0 || iznos > ostaje) odbij("Predujmovi ne smiju biti veći od računa");
    ostaje -= iznos;
    return { r, iznos };
  });
}

export function sastaviIzlazni(p: Postavke | null, partner: Partner, izvorni: Izvorni, n: Omit<NoviIzlazni, "partnerId">, racuniPredujma: Racun[] = []): Sastavljen {
  const { porezNaPotrosnju, povratnaNaknada }: Pristojbe = (izvorni ? izvorni.sadrzaj.izdavatelj : p) ?? {}, stara = izvorni?.sadrzaj.stavke[0];
  if (izvorni && !!izvorni.sadrzaj.predujam !== !!n.predujam) odbij(n.predujam ? "Izvorni račun nije račun za predujam" : "Ispravlja se račun za predujam: označite predujam, a cijenu upišite s PDV-om");
  if (n.predujam && n.stavke.length !== 1) odbij("Račun za predujam ima jednu stavku. Za drugu stopu PDV-a izdajte još jedan");
  if (n.predujam && stara?.pdv !== undefined && stara.pdv !== n.stavke[0]!.pdv) odbij("Ispravak predujma mora imati istu vrstu PDV-a kao izvorni račun");
  const i = izracunajRacun(n, { porezNaPotrosnju, povratnaNaknada }, izvorni);
  provjeriIznos(p, i, izvorni);
  if (n.predujam) n = {
    ...n, dospijece: n.datum,
    stavke: n.stavke.map(({ popust: _, konto: __, artiklId: ___, pnp: ____, povratnih: _____, ...s }) => ({ ...s, kolicina: i.iznos < 0 ? -1000 : 1000, cijena: Math.abs(i.osnovica) * 100 })),
  };
  if (n.dospijece < n.datum) odbij("Dospijeće ne može biti prije datuma računa");
  for (const s of n.stavke) {
    if (VRSTE_PDV[s.pdv].smjer === "ulazni") odbij("Ta vrsta PDV-a nije za izlazni račun");
    if (!p.uSustavuPdv && s.pdv !== "izvan") odbij("Tvrtka nije u sustavu PDV-a, pa na računu ne smije biti PDV-a");
    if (p.uSustavuPdv && s.pdv === "izvan") odbij("Tvrtka je u sustavu PDV-a, pa svaka stavka mora imati vrstu PDV-a");
    if (VRSTE_PDV[s.pdv].uzOdredbu && !s.razlog) odbij("Uz oslobođenje i stopu 0 % upišite odredbu zakona");
    if (n.predujam && s.pdv === "eu-dobra") odbij("Za isporuku dobara unutar EU ne izdaje se račun za predujam");
    if (s.pnp && !porezNaPotrosnju) odbij("U podacima tvrtke upišite stopu poreza na potrošnju");
    if (s.povratnih && !povratnaNaknada) odbij("U podacima tvrtke upišite iznos povratne naknade");
  }
  if (n.stavke.some((s) => s.pdv.startsWith("eu-")) && !partner.straniPorezniBroj) odbij("Kupcu iz EU prvo upišite PDV broj");
  if (n.stavke.some((s) => s.pdv === "prijenos") && !partner.oib) odbij("Kod prijenosa porezne obveze kupac mora imati OIB");
  const predujmovi = rasporediPredujmove(partner, n, i.iznos, racuniPredujma), placeno = zbroj(predujmovi.map((x) => x.iznos));
  const gotovina = prevelikaGotovina(partner, n.nacinPlacanja ?? "T", i.iznos - placeno);
  if (gotovina) odbij(gotovina);
  const s = new Strane(), konto = (k: "predujmovi" | "porezNaPotrosnju" | "povratnaNaknada", za: string) => p.konta[k] ?? odbij(`U podacima tvrtke odaberite konto za ${za}`);
  n.stavke.forEach((x, k) => s.potrazuje(n.predujam ? konto("predujmovi", "predujmove kupaca") : x.konto ?? p.konta.prihod, i.stavke[k]!));
  for (const x of i.porezi) if (x.pdv) s.potrazuje(kontoPdv(p, "pdv", x.vrsta, x.stopa), x.pdv);
  if (i.pnp) s.potrazuje(konto("porezNaPotrosnju", "porez na potrošnju"), i.pnp.iznos);
  if (i.povratnaNaknada) s.potrazuje(konto("povratnaNaknada", "povratnu naknadu"), i.povratnaNaknada);
  const datumPdv = izvorni ? n.datum : n.datumIsporuke ?? n.datum;
  const { konta, prviBroj, napomena, rokPlacanja, blagajnickiMaksimum, ...izdavatelj } = p;
  return {
    smjer: "izlazni", prostor: p.prostor, uredaj: p.uredaj, partnerId: partner.id, datum: n.datum, datumKnjizenja: n.datum, dospijece: n.dospijece,
    osnovica: i.osnovica, pdv: i.pdv, iznos: i.iznos, porezi: i.porezi, ispravlja: n.ispravlja,
    predujam: !!n.predujam, placenoPredujmom: placeno,
    prije: predujmovi.map(({ r, iznos }) => {
      const [x] = r.sadrzaj.stavke as StavkaIzlaznog[];
      return {
        ...sastaviIzlazni(p, partner, r, {
          datum: n.datum, dospijece: n.datum, predujam: true, ispravlja: r.id, nacinPlacanja: r.sadrzaj.nacinPlacanja, narudzba: r.sadrzaj.narudzba, ugovor: r.sadrzaj.ugovor,
          stavke: [{ ...x!, kolicina: -1000, cijena: iznos * 100, kpd: x!.kpd ?? n.stavke.find((y) => y.kpd)?.kpd }],
        }),
        datumPdv: datumPdv > r.datumPdv ? datumPdv : r.datumPdv,
      };
    }),
    datumPdv, poNaplati: izvorni?.poNaplati ?? (p.uSustavuPdv && p.poNaplati),
    sadrzaj: {
      stavke: n.stavke, iznosi: i.stavke, napomena: n.napomena, datumIsporuke: n.datumIsporuke, nacinPlacanja: n.nacinPlacanja, narudzba: n.narudzba, ugovor: n.ugovor, partner,
      izdavatelj: { ...izdavatelj, porezNaPotrosnju, povratnaNaknada, opcina: izvorni ? izvorni.sadrzaj.izdavatelj?.opcina ?? p.opcina : p.opcina }, ispravljaOznaku: izvorni?.oznaka, ispravljaDatum: izvorni?.datum, pnp: i.pnp, povratnaNaknada: i.povratnaNaknada, predujam: n.predujam || undefined,
      predujmovi: predujmovi.length ? predujmovi.map(({ r, iznos }) => ({ id: r.id, oznaka: r.oznaka, datum: r.datum, iznos })) : undefined,
    },
    temeljnica: (oznaka) => {
      const veza = izvorni?.veza ?? nastavakVeze(oznaka, n.datum), kupac = { konto: p.konta.kupci, partnerId: partner.id };
      const t = zaPartnera(partner.id, n, p.konta.kupci, oznaka, veza, i.iznos, s, `${izvorni ? "Ispravak računa" : "Račun"}${n.predujam ? " za predujam" : ""} ${oznaka}, ${partner.naziv}`, n.datum);
      t.stavke.push(...predujmovi.map(({ r, iznos }) => ({ ...kupac, veza: r.veza, duguje: iznos, datumRacuna: r.datum, dospijece: r.dospijece })), ...(placeno ? [{ ...kupac, veza, potrazuje: placeno, datumRacuna: n.datum, dospijece: n.dospijece }] : []));
      return { veza, ...t };
    },
  };
}

export function sastaviUlazni(p: Postavke | null, partner: Partner, izvorni: Izvorni, n: Omit<NoviUlazni, "partnerId">): Sastavljen {
  const i = izracunajUlazni(n.stavke);
  provjeriIznos(p, i, izvorni);
  if (n.datumKnjizenja < n.datum) odbij("Datum knjiženja ne može biti prije datuma računa");
  if (n.datumPdv && n.datumPdv < n.datum.slice(0, 8) + "01") odbij("Pretporez se ne može odbiti prije mjeseca u kojem je račun izdan");
  const s = new Strane();
  for (const x of n.stavke) {
    const v = VRSTE_PDV[x.pdv];
    if (v.smjer === "izlazni") odbij("Ta vrsta PDV-a nije za ulazni račun");
    if (v.obrnuto && !p.uSustavuPdv) odbij("Prijenos porezne obveze za tvrtku izvan sustava PDV-a zasad nije podržan");
    if (!p.uSustavuPdv && x.odbitakPosto) odbij("Tvrtka izvan sustava PDV-a ne može odbiti pretporez");
    if (!v.obrnuto && !v.stopa && x.pdvIznos) odbij("Stavka bez PDV-a ne može imati iznos PDV-a");
    if (!v.obrnuto && v.stopa && Math.abs(x.pdvIznos - omjer(x.osnovica, v.stopa, 100)) > 100) odbij(`PDV stavke „${x.opis}” ne odgovara stopi od ${v.stopa} %`);
    const { stopa, pdv, odbitak, trosak } = trosakStavke(x);
    s.duguje(x.konto, trosak);
    if (odbitak) s.duguje(kontoPdv(p, "pretporez", x.pdv, stopa), odbitak);
    if (v.obrnuto && pdv) s.potrazuje(kontoPdv(p, "pdv", x.pdv, stopa), pdv);
  }
  return {
    smjer: "ulazni", oznaka: n.oznaka, partnerId: partner.id, datum: n.datum, datumKnjizenja: n.datumKnjizenja, dospijece: n.dospijece,
    osnovica: i.osnovica, pdv: i.pdv, iznos: i.iznos, porezi: i.porezi, ispravlja: n.ispravlja,
    datumPdv: n.datumPdv ?? n.datumKnjizenja, poNaplati: izvorni?.poNaplati ?? (p.uSustavuPdv && (p.poNaplati || !!n.poNaplati)),
    sadrzaj: { stavke: n.stavke, iznosi: i.stavke, napomena: n.napomena, partner, ispravljaOznaku: izvorni?.oznaka },
    temeljnica: () => {
      const veza = izvorni?.veza ?? nastavakVeze(n.oznaka, n.datum);
      return { veza, ...zaPartnera(partner.id, n, p.konta.dobavljaci, n.oznaka, veza, -i.iznos, s, `${izvorni ? "Ispravak ulaznog računa" : "Ulazni račun"} ${n.oznaka}, ${partner.naziv}`, n.datumKnjizenja) };
    },
  };
}

export async function postavkeZaRacune(knjige: Knjige): Promise<Postavke | null> {
  const p = await knjige.postavke();
  if (!p) return null;
  const { predujmovi, porezNaPotrosnju, povratnaNaknada, napojnice } = zadanaKonta(await knjige.konta(), ZADANA_TVRTKE);
  return { ...p, konta: { predujmovi, porezNaPotrosnju, povratnaNaknada, napojnice, ...p.konta } };
}
export const nadjiPredujmove = async (knjige: Knjige, n: Pick<NoviIzlazni, "predujmovi">): Promise<Racun[]> =>
  (await Promise.all((n.predujmovi ?? []).map((u) => knjige.racun(u.racunId)))).filter((r) => r !== null);

interface UzDokument { dokumentId?: string }

async function upisi<N extends { partnerId: string; ispravlja?: string; predujmovi?: NoviIzlazni["predujmovi"] }>(knjige: Knjige, osobaId: string, { dokumentId, ...ostalo }: N & UzDokument, sastavi: (p: Postavke | null, partner: Partner, izvorni: Izvorni, n: N, predujmovi: Racun[]) => Sastavljen, otprema?: Otprema) {
  const n = ostalo as unknown as N, partner = (await knjige.partneri()).find((x) => x.id === n.partnerId) ?? odbij("Partner ne postoji");
  const r = sastavi(await postavkeZaRacune(knjige), partner, n.ispravlja ? await knjige.racun(n.ispravlja) : null, n, await nadjiPredujmove(knjige, n));
  return knjige.upisiRacun({ ...uzOtpremu(r, otprema), predlozioId: osobaId, odobrioId: osobaId, dokumentId });
}
export type Otprema = (r: Sastavljen) => Pick<NoviRacun, "fiskaliziraj" | "eracun">;
export const uzOtpremu = <R extends Sastavljen>(r: R, otprema: Otprema | undefined): R => ({ ...r, ...otprema?.(r), prije: r.prije?.map((x) => uzOtpremu(x, otprema)) });
export const izdajRacun = (knjige: Knjige, osobaId: string, n: NoviIzlazni & UzDokument, otprema?: Otprema) => upisi(knjige, osobaId, n, sastaviIzlazni, otprema);
export const zaprimiRacun = (knjige: Knjige, osobaId: string, n: NoviUlazni & UzDokument) => upisi(knjige, osobaId, n, sastaviUlazni);

export async function upisiNapojnicu(knjige: Knjige, osobaId: string, n: { racunId: string; iznos: Centi; nacin: NacinPlacanja }, danas: string, rok: (datum: string) => string): Promise<void> {
  const r = await knjige.racun(n.racunId), p = await postavkeZaRacune(knjige);
  if (!r || !p) throw new Prekrsaj("KN007", "Račun ne postoji");
  if (!r.fiskalni) odbij("Napojnica se upisuje samo uz račun koji je fiskaliziran iz Alda");
  if (r.iznos < 0 || r.ispravlja) odbij("Napojnica ne ide uz ispravak računa");
  if (danas > rok(r.datum)) odbij("Napojnica se može prijaviti najkasnije dva dana nakon izdavanja računa");
  if (!n.iznos && !r.napojnica) odbij("Upišite iznos napojnice");
  const razlika = n.iznos - (r.napojnica?.iznos ?? 0), konto = p.konta.napojnice ?? odbij("U podacima tvrtke odaberite konto za napojnice"), s = new Strane();
  s.potrazuje(konto, razlika);
  await knjige.upisiNapojnicu(r.id, { iznos: n.iznos, nacin: n.nacin }, razlika ? {
    datum: danas, opis: `Napojnica uz račun ${r.oznaka}, ${r.partner}`.slice(0, 500), isprava: r.oznaka, vrstaIsprave: "racun", predlozioId: osobaId, odobrioId: osobaId,
    stavke: [{ konto: p.konta.kupci, partnerId: r.partnerId, veza: r.veza, datumRacuna: r.datum, dospijece: r.dospijece, ...(razlika > 0 ? { duguje: razlika } : { potrazuje: -razlika }) }, ...s.stavke()],
  } : null);
}

export interface NovaUplata {
  partnerId: string;
  datum: string;
  isprava: string;
  konto?: string;
  stavke: { konto: string; veza: string; iznos: Centi }[];
}

export async function proknjiziUplatu(knjige: Knjige, osobaId: string, n: NovaUplata) {
  const konto = n.konto ?? (await knjige.postavke())?.konta.banka ?? odbij("Odaberite konto na koji je stigao novac");
  const partner = (await knjige.partneri()).find((x) => x.id === n.partnerId) ?? odbij("Partner ne postoji");
  const otvorene = (await knjige.otvoreneStavke("9999-12-31")).filter((o) => o.partnerId === n.partnerId);
  for (const s of n.stavke) {
    const o = otvorene.find((x) => x.konto === s.konto && x.veza === s.veza) ?? odbij(`Račun ${s.veza} više nije otvoren`);
    if (!s.iznos || Math.sign(s.iznos) !== Math.sign(o.saldo) || Math.abs(s.iznos) > Math.abs(o.saldo)) odbij(`Iznos za račun ${s.veza} veći je od otvorenog ili ima krivi predznak`);
  }
  if (new Set(n.stavke.map((s) => `${s.konto}/${s.veza}`)).size !== n.stavke.length) odbij("Isti račun naveden je dvaput");
  const ukupno = zbroj(n.stavke.map((s) => s.iznos));
  if (!ukupno) odbij("Ukupan iznos uplate ne može biti nula");
  return knjige.proknjizi({
    datum: n.datum, isprava: n.isprava, vrstaIsprave: "izvod", opis: `${ukupno > 0 ? "Naplata" : "Plaćanje"}, ${partner.naziv}`.slice(0, 500), predlozioId: osobaId, odobrioId: osobaId,
    stavke: [
      { konto, ...(ukupno > 0 ? { duguje: ukupno } : { potrazuje: -ukupno }) },
      ...n.stavke.map((s): Stavka => ({ konto: s.konto, partnerId: n.partnerId, veza: s.veza, ...(s.iznos > 0 ? { potrazuje: s.iznos } : { duguje: -s.iznos }) })),
    ],
  });
}

function zaPartnera(partnerId: string, n: { datum: string; dospijece: string }, konto: string, isprava: string, veza: string, iznos: Centi, s: Strane, opis: string, datum: string): Prijedlog {
  const strana = iznos > 0 ? { duguje: iznos } : { potrazuje: -iznos };
  return {
    datum, datumDokumenta: n.datum, opis: opis.slice(0, 500), isprava, vrstaIsprave: "racun",
    stavke: [{ konto, ...strana, partnerId, veza, datumRacuna: n.datum, dospijece: n.dospijece }, ...s.stavke()],
  };
}
