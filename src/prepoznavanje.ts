import type { StavkaIzvoda } from "./izvodi.ts";
import type { Centi } from "./knjige.ts";

export interface Temeljnica { id: string; oznaka: string }

export interface KnjizenjeRacuna extends Temeljnica { datum: string; iznosi: Centi[] }

export interface RijesenaStavka extends Pick<StavkaIzvoda, "datum" | "iznos" | "partner" | "opis" | "poziv" | "referenca"> {
  izvod: { id: string; od: string; do: string; pocetno: Centi; zavrsno: Centi };
  temeljnica: Temeljnica;
}

export interface Prepoznato { temeljnica: Temeljnica; provjeri: boolean; razlog: string }

interface ZaPrepoznati { od: string; do: string; pocetno: Centi; zavrsno: Centi; stavke: StavkaIzvoda[] }

export const DANA_RAZLIKE = 5;
export const pomakni = (datum: string, dana: number): string => new Date(Date.parse(datum) + dana * 86_400_000).toISOString().slice(0, 10);

const zbroj = (x: Centi[]) => x.reduce((a, y) => a + y, 0);
const tekst = (s: { partner?: string; opis?: string; poziv?: string }) => [s.partner, s.opis, s.poziv].join("|");
const nastavlja = (a: Omit<ZaPrepoznati, "stavke">, b: Omit<ZaPrepoznati, "stavke">) => a.do <= b.od && a.zavrsno === b.pocetno;

function poKljucu<T>(x: Iterable<T>, kljuc: (y: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const y of x) {
    const k = kljuc(y), skupina = m.get(k);
    if (skupina) skupina.push(y);
    else m.set(k, [y]);
  }
  return m;
}

function slobodno(knjizenja: KnjizenjeRacuna[], zauzeto: { temeljnica: string; iznos: Centi }[]): KnjizenjeRacuna[] {
  const poTemeljnici = poKljucu(zauzeto, (z) => z.temeljnica);
  return knjizenja.map((k) => {
    let iznosi = [...k.iznosi];
    for (const { iznos } of poTemeljnici.get(k.id) ?? []) {
      const n = iznosi.indexOf(iznos);
      iznosi = n >= 0 ? iznosi.toSpliced(n, 1) : iznosi.filter((x) => Math.sign(x) !== Math.sign(iznos));
    }
    return { ...k, iznosi };
  });
}

function bezPonavljanja(rijesene: RijesenaStavka[]): RijesenaStavka[] {
  const najvise = new Map<string, RijesenaStavka[]>();
  for (const izvoda of poKljucu(rijesene, (r) => r.izvod.id).values())
    for (const [k, r] of poKljucu(izvoda, (x) => `${x.temeljnica.id}/${x.datum}/${x.iznos}`)) if (r.length > (najvise.get(k)?.length ?? 0)) najvise.set(k, r);
  return [...najvise.values()].flat();
}

export function prepoznaj(i: ZaPrepoznati, knjizenja: KnjizenjeRacuna[], rijesene: RijesenaStavka[]): Map<number, Prepoznato> {
  const nadeno = new Map<number, Prepoznato>(), trazi = i.stavke.filter((s) => !s.raspored?.temeljnica && !s.raspored?.novo);
  const ostale = () => trazi.filter((s) => !nadeno.has(s.rb));
  const oznaci = (s: StavkaIzvoda, { id, oznaka }: Temeljnica, provjeri: boolean, razlog: string) => nadeno.set(s.rb, { temeljnica: { id, oznaka }, provjeri, razlog });

  const poznate = bezPonavljanja(rijesene.filter((r) => !nastavlja(r.izvod, i) && !nastavlja(i, r.izvod)));
  const uzmi = (isto: (s: StavkaIzvoda, r: RijesenaStavka) => boolean, provjeri: boolean, stavke: StavkaIzvoda[]) => {
    for (const s of stavke) {
      const n = poznate.findIndex((r) => r.datum === s.datum && r.iznos === s.iznos && isto(s, r));
      if (n >= 0) oznaci(s, poznate.splice(n, 1)[0]!.temeljnica, provjeri, provjeri ? "Isti datum i iznos već su na drugom izvodu" : "Ista stavka već je na drugom izvodu");
    }
  };
  const bezOznake = (s: StavkaIzvoda, r: RijesenaStavka) => !s.referenca || !r.referenca;
  uzmi((s, r) => !!s.referenca && s.referenca === r.referenca, false, ostale());
  uzmi((s, r) => bezOznake(s, r) && tekst(s) === tekst(r), false, ostale());
  uzmi(bezOznake, true, ostale().filter((s) => !s.raspored));

  const knjige = slobodno(knjizenja, [
    ...bezPonavljanja(rijesene).map((r) => ({ temeljnica: r.temeljnica.id, iznos: r.iznos })),
    ...i.stavke.flatMap((s) => (s.raspored?.temeljnica ? [{ temeljnica: s.raspored.temeljnica.id, iznos: s.iznos }] : [])),
  ]);
  for (const iste of poKljucu(ostale(), (s) => `${s.datum}/${s.iznos}`).values()) {
    const { datum, iznos } = iste[0]!, kandidati = knjige.flatMap((k) => (k.datum === datum ? k.iznosi.filter((x) => x === iznos).map(() => k) : []));
    const nejasno = kandidati.length < iste.length;
    for (const [n, k] of kandidati.slice(0, iste.length).entries()) {
      oznaci(iste[n]!, k, nejasno, nejasno ? "U knjigama je manje ovakvih stavki nego na izvodu" : "Isti datum i iznos već su u knjigama");
      k.iznosi.splice(k.iznosi.indexOf(iznos), 1);
    }
  }
  const zbirno = (od: string, kraj: string) => {
    for (const smjer of [1, -1]) {
      const stavke = ostale().filter((s) => s.datum >= od && s.datum <= kraj && Math.sign(s.iznos) === smjer);
      if (stavke.length < 2) continue;
      const k = knjige.find((x) => x.datum >= od && x.datum <= kraj && x.iznosi.some((y) => Math.sign(y) === smjer) && zbroj(x.iznosi.filter((y) => Math.sign(y) === smjer)) === zbroj(stavke.map((s) => s.iznos)));
      if (!k) continue;
      for (const s of stavke) oznaci(s, k, false, "Zbroj stavki već je u knjigama");
      k.iznosi = k.iznosi.filter((y) => Math.sign(y) !== smjer);
    }
  };
  for (const dan of new Set(ostale().map((s) => s.datum))) zbirno(dan, dan);
  zbirno(i.od, i.do);

  const bezKonta = ostale().filter((s) => !s.raspored), blizu = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) <= DANA_RAZLIKE * 86_400_000;
  for (const s of bezKonta) {
    const k = knjige.filter((x) => blizu(x.datum, s.datum) && x.iznosi.includes(s.iznos));
    if (k.length !== 1 || bezKonta.filter((x) => x.iznos === s.iznos && blizu(x.datum, k[0]!.datum)).length > 1) continue;
    oznaci(s, k[0]!, true, "Isti iznos već je u knjigama, a datum je drukčiji");
    k[0]!.iznosi.splice(k[0]!.iznosi.indexOf(s.iznos), 1);
  }
  return nadeno;
}
