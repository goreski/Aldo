import { ispisi, omjer } from "./iznos.ts";
import type { Artikl, Centi, Knjige, NoviArtikl, Prijedlog } from "./knjige.ts";
import { Prekrsaj } from "./knjige.ts";
import { type StavkaIzlaznog, type StavkaUlaznog, Strane, trosakStavke } from "./racuni.ts";

export const VRSTE_ROBNIH = {
  pocetno: "Početno stanje", primka: "Primka", izdatnica: "Izdatnica", premjestaj: "Međuskladišnica", inventura: "Inventura",
} as const;
export type VrstaRobnog = keyof typeof VRSTE_ROBNIH;

export interface NovoSkladiste {
  naziv: string;
  konto: string;
  kontoNabave: string;
  kontoTroska: string;
  kontoManjka: string;
  kontoViska: string;
}
export interface Skladiste extends NovoSkladiste {
  id: string;
}

export interface NovaStavkaRobe {
  artiklId: string;
  kolicina: number;
  vrijednost?: Centi;
}

export interface NoviRobni {
  vrsta: VrstaRobnog;
  datum: string;
  skladisteId: string;
  uSkladisteId?: string;
  racunId?: string;
  zavisni?: Centi;
  zavisniRacunId?: string;
  konto?: string;
  opis?: string;
  stavke: NovaStavkaRobe[];
}

export interface NacrtRobe extends Omit<NoviRobni, "stavke"> {
  stavke: (Omit<NovaStavkaRobe, "artiklId"> & { artiklId?: string; novi?: Pick<NoviArtikl, "naziv" | "jm" | "cijena" | "pdv"> })[];
}
export interface SpremljeniNacrt extends NacrtRobe {
  id: string;
  predlozio: string;
}

export interface Kretanje {
  skladisteId: string;
  artiklId: string;
  kolicina: number;
  vrijednost: Centi;
}

export interface StanjeRobe extends Kretanje {
  zadnji: string;
}

export interface RedKarticeRobe extends Kretanje {
  dokumentId: string;
  vrsta: VrstaRobnog;
  oznaka: string;
  datum: string;
  stanjeKolicine: number;
  vrijednostStanja: Centi;
}

export interface RedRobnog {
  id: string;
  vrsta: VrstaRobnog;
  oznaka: string;
  datum: string;
  skladisteId: string;
  uSkladisteId: string | null;
  racunId: string | null;
  racun: string | null;
  partner: string | null;
  temeljnica: string | null;
  ponisten: boolean;
  vrijednost: Centi;
}

export interface Robni extends RedRobnog {
  podaci: Pick<NoviRobni, "zavisni" | "zavisniRacunId" | "konto" | "opis"> & { brojano?: { artiklId: string; kolicina: number }[] };
  operater: string;
  kada: string;
  stavke: Kretanje[];
}

export interface PripremljeniRobni extends NoviRobni {
  kretanja: Kretanje[];
  zadnji: number;
  temeljnica: ((oznaka: string) => Prijedlog) | null;
}

const odbij = (poruka: string): never => { throw new Prekrsaj("KN004", poruka); };
const kljuc = (skladisteId: string, artiklId: string) => `${skladisteId}/${artiklId}`;
export const komada = (k: number) => ispisi(k, 3, 0);

export async function pripremiRobni(knjige: Knjige, n: NoviRobni): Promise<PripremljeniRobni> {
  const zadnji = await knjige.zadnjiRobni(), skladista = new Map((await knjige.skladista()).map((s) => [s.id, s])), artikli = new Map((await knjige.artikli()).map((a) => [a.id, a]));
  const s = skladista.get(n.skladisteId) ?? odbij("Skladište ne postoji"), u = n.uSkladisteId ? skladista.get(n.uSkladisteId) ?? odbij("Skladište ne postoji") : null;
  if ((n.vrsta === "premjestaj") !== !!u) odbij("Odredišno skladište upisuje se samo kod premještaja");
  if (u?.id === s.id) odbij("Odaberite dva različita skladišta");
  if (n.zavisni && n.vrsta !== "primka") odbij("Zavisni troškovi upisuju se samo na primci");
  if (n.konto && n.vrsta !== "izdatnica") odbij("Drugi konto troška može imati samo izdatnica");
  if (n.zavisniRacunId) {
    const r = (await knjige.racun(n.zavisniRacunId)) ?? odbij("Račun ne postoji");
    if (!n.zavisni || r.storniran || r.smjer !== "ulazni" || r.id === n.racunId) odbij("Taj račun ne može biti račun zavisnih troškova");
  }
  if (n.racunId) {
    const r = (await knjige.racun(n.racunId)) ?? odbij("Račun ne postoji");
    if (r.storniran || (n.vrsta === "primka" ? r.smjer !== "ulazni" : n.vrsta !== "izdatnica" || r.smjer !== "izlazni")) odbij("Taj račun ne može ići uz ovaj dokument");
  }
  const stanje = new Map((await knjige.zalihe("9999-12-31")).map((z) => [kljuc(z.skladisteId, z.artiklId), { k: z.kolicina, v: z.vrijednost }])), kretanja: Kretanje[] = [];
  const pomakni = (skladisteId: string, artiklId: string, kolicina: number, vrijednost: Centi) => {
    const st = stanje.get(kljuc(skladisteId, artiklId)) ?? { k: 0, v: 0 }, a = artikli.get(artiklId)!;
    const novo = { k: st.k + kolicina, v: st.v + vrijednost };
    if (novo.k < 0) odbij(`${a.naziv}: na skladištu ${skladista.get(skladisteId)!.naziv} ima ${komada(st.k)} ${a.jm}, a treba ${komada(-kolicina)}`);
    if (novo.v < 0 || (!novo.k && novo.v)) odbij(`${a.naziv}: vrijednost ne odgovara količini na skladištu`);
    stanje.set(kljuc(skladisteId, artiklId), novo);
    if (kolicina || vrijednost) kretanja.push({ skladisteId, artiklId, kolicina, vrijednost });
  };
  const izlazna = async (artiklId: string, kolicina: number): Promise<Centi> => {
    const st = stanje.get(kljuc(s.id, artiklId));
    if (st?.k) return kolicina === st.k ? st.v : omjer(st.v, kolicina, st.k);
    if (kolicina > 0) return 0;
    const z = (await knjige.karticaRobe(artiklId)).filter((r) => r.kolicina).at(-1) ?? odbij(`${artikli.get(artiklId)!.naziv}: još nema nabavne cijene, pa prvo upišite primku ili početno stanje`);
    return omjer(Math.abs(z.vrijednost), kolicina, Math.abs(z.kolicina));
  };
  if (!n.stavke.length) odbij("Dokument nema stavki");
  if (n.vrsta === "inventura" && new Set(n.stavke.map((x) => x.artiklId)).size !== n.stavke.length) odbij("Isti artikl izbrojen je dvaput");
  const ulaz = n.vrsta === "primka" || n.vrsta === "pocetno", osnova = ulaz ? n.stavke.reduce((a, x) => a + (x.vrijednost ?? 0), 0) : 0;
  if (n.zavisni && osnova <= 0) odbij("Zavisni troškovi trebaju vrijednost robe po kojoj se dijele");
  let podijeljeno = 0, dosad = 0;
  for (const x of n.stavke) {
    const a = artikli.get(x.artiklId) ?? odbij("Artikl ne postoji");
    if (!a.zaliha) odbij(`${a.naziv} se ne vodi na zalihi. To se uključuje u cjeniku`);
    if (n.vrsta !== "inventura" && !x.kolicina) odbij(`${a.naziv}: upišite količinu`);
    if (!ulaz && x.vrijednost !== undefined) odbij("Vrijednost izlaza računa Aldo");
    if (ulaz) {
      const v = x.vrijednost ?? odbij(`${a.naziv}: upišite nabavnu vrijednost`);
      if ((v && Math.sign(v) !== Math.sign(x.kolicina)) || (n.vrsta === "pocetno" && x.kolicina < 0)) odbij(`${a.naziv}: količina i vrijednost moraju imati isti predznak`);
      dosad += v;
      const dio = n.zavisni ? omjer(n.zavisni, dosad, osnova) - podijeljeno : 0;
      podijeljeno += dio;
      pomakni(s.id, a.id, x.kolicina, v + dio);
    } else if (n.vrsta === "inventura") {
      if (x.kolicina < 0) odbij(`${a.naziv}: izbrojena količina ne može biti negativna`);
      const razlika = x.kolicina - (stanje.get(kljuc(s.id, a.id))?.k ?? 0);
      if (razlika) pomakni(s.id, a.id, razlika, -(await izlazna(a.id, -razlika)));
    } else {
      if (u && x.kolicina < 0) odbij(`${a.naziv}: količina mora biti veća od nule`);
      const v = await izlazna(a.id, x.kolicina);
      pomakni(s.id, a.id, -x.kolicina, -v);
      if (u) pomakni(u.id, a.id, x.kolicina, v);
    }
  }
  const strane = new Strane();
  for (const k of kretanja) {
    if (n.vrsta === "pocetno") break;
    strane.duguje(skladista.get(k.skladisteId)!.konto, k.vrijednost);
    if (!u) strane.potrazuje(n.vrsta === "primka" ? s.kontoNabave : n.vrsta === "izdatnica" ? n.konto ?? s.kontoTroska : k.vrijednost < 0 ? s.kontoManjka : s.kontoViska, k.vrijednost);
  }
  const stavke = strane.stavke();
  return {
    ...n, kretanja, zadnji, temeljnica: stavke.length < 2 ? null : (oznaka) => ({ datum: n.datum, isprava: `${VRSTE_ROBNIH[n.vrsta]} ${oznaka}`, vrstaIsprave: "roba", opis: `${VRSTE_ROBNIH[n.vrsta]} ${oznaka}, ${s.naziv}${n.opis ? `, ${n.opis}` : ""}`.slice(0, 500), stavke }),
  };
}

export const proknjiziRobni = async (knjige: Knjige, osobaId: string, n: NoviRobni) => knjige.upisiRobni(await pripremiRobni(knjige, n), osobaId);

export async function proknjiziNacrt(knjige: Knjige, osobaId: string, id: string): Promise<{ id: string; oznaka: string }> {
  const n = (await knjige.robniNacrti()).find((x) => x.id === id);
  if (!n) throw new Prekrsaj("KN007", "Prijedlog ne postoji");
  const { id: _, predlozio: __, stavke, ...ostalo } = n, artikli = await knjige.artikli(), spremne: NovaStavkaRobe[] = [];
  for (const { novi, artiklId, ...x } of stavke) {
    let a: string | undefined = artiklId;
    if (novi) {
      const isti = artikli.find((y) => y.naziv === novi.naziv && y.jm === novi.jm);
      a = isti?.zaliha ? isti.id : await knjige.spremiArtikl({ ...(isti ?? { ...novi, aktivan: true }), zaliha: true }, isti?.id);
      if (!isti) artikli.push({ ...novi, id: a, aktivan: true, zaliha: true });
      else isti.zaliha = true;
    }
    spremne.push({ ...x, artiklId: a! });
  }
  const r = await proknjiziRobni(knjige, osobaId, { ...ostalo, stavke: spremne });
  await knjige.obrisiRobniNacrt(id);
  return r;
}

export interface RedZalihe extends StanjeRobe {
  skladiste: string;
  naziv: string;
  jm: string;
  prosjecna: number;
}

export async function stanjeZaliha(knjige: Knjige, naDan: string): Promise<{ redovi: RedZalihe[]; upozorenja: string[] }> {
  const skladista = await knjige.skladista(), artikli = new Map((await knjige.artikli()).map((a) => [a.id, a])), naziv = new Map(skladista.map((s) => [s.id, s]));
  const redovi = (await knjige.zalihe(naDan)).map((z): RedZalihe => {
    const a = artikli.get(z.artiklId)!;
    return { ...z, skladiste: naziv.get(z.skladisteId)!.naziv, naziv: a.naziv, jm: a.jm, prosjecna: z.kolicina ? omjer(z.vrijednost, 100_000, z.kolicina) : 0 };
  });
  const popis = new Map<string, Centi>(skladista.map((s) => [s.konto, 0]));
  for (const z of redovi) popis.set(naziv.get(z.skladisteId)!.konto, popis.get(naziv.get(z.skladisteId)!.konto)! + z.vrijednost);
  const knjiga = new Map((await knjige.brutoBilanca({ od: naDan, do: naDan })).map((k) => [k.konto, k.saldo]));
  return {
    redovi, upozorenja: [...popis].filter(([k, c]) => c !== (knjiga.get(k) ?? 0)).map(([k, c]) => `Konto ${k}: u glavnoj knjizi je ${ispisi(knjiga.get(k) ?? 0)}, a na skladištu ${ispisi(c)}.`),
  };
}

export interface RacunZaRobu {
  racunId: string;
  smjer: "ulazni" | "izlazni";
  oznaka: string;
  datum: string;
  partner: string;
  vrijednost: Centi;
  stavke: { opis: string; artiklId?: string; kolicina?: number; vrijednost?: Centi }[];
}

export async function racuniBezRobe(knjige: Knjige): Promise<RacunZaRobu[]> {
  const nabava = new Set((await knjige.skladista()).map((s) => s.kontoNabave)), artikli = new Map((await knjige.artikli()).map((a): [string, Artikl] => [a.id, a])), racuni = new Map<string, RacunZaRobu>();
  for (const { stavka, zaprimljeno, imaDokument, ...r } of await knjige.stavkeZaRobu([...nabava])) {
    const x = racuni.get(r.racunId) ?? { ...r, vrijednost: -zaprimljeno, stavke: [] };
    if (r.smjer === "ulazni") {
      const u = stavka as StavkaUlaznog, trosak = trosakStavke(u).trosak;
      x.vrijednost += trosak;
      x.stavke.push({ opis: u.opis, vrijednost: trosak });
    } else {
      const i = stavka as StavkaIzlaznog;
      if (imaDokument || !artikli.get(i.artiklId!)?.zaliha) continue;
      x.stavke.push({ opis: i.naziv, artiklId: i.artiklId, kolicina: i.kolicina });
    }
    racuni.set(r.racunId, x);
  }
  return [...racuni.values()].filter((r) => r.smjer === "izlazni" || r.vrijednost * r.stavke.reduce((a, s) => a + s.vrijednost!, 0) > 0);
}
