import { omjer } from "./iznos.ts";
import { type Centi, Prekrsaj } from "./knjige.ts";
import { dvijeGodine, izracunajGodinu, STOPE_KAPITALNIH, type Ulaganje } from "./ulaganja.ts";

export interface ZamisljenaProdaja { oznaka: string; komada: number; iznos: Centi }

export interface DanProdaje {
  dan: string;
  dobitak: Centi;
  neoporezivo: Centi;
  porez: Centi;
  ostaje: Centi;
  rok: string;
}
export interface Savjet {
  oznaka: string;
  dani: DanProdaje[];
  najpovoljnije: string | null;
  usteda: Centi;
  gubitakDo: string | null;
}

const sutra = (dan: string) => new Date(Date.parse(dan) + 86_400_000).toISOString().slice(0, 10);
const stopa = (godina: string) => STOPE_KAPITALNIH[godina] ?? STOPE_KAPITALNIH[Object.keys(STOPE_KAPITALNIH).sort().at(-1)!]!;

export function savjet(sva: Ulaganje[], p: ZamisljenaProdaja, danas: string): Savjet {
  const polozaj = izracunajGodinu(sva, Number(danas.slice(0, 4)), danas).polozaji.find((x) => x.oznaka === p.oznaka);
  if (!polozaj) throw new Prekrsaj("KN007", `${p.oznaka} nemate`);
  if (p.komada <= 0 || p.komada > polozaj.komada) throw new Prekrsaj("KN004", "Upišite najviše onoliko komada koliko imate");
  const na = (dan: string): DanProdaje => {
    const g = dan.slice(0, 4), prije = izracunajGodinu(sva, Number(g)), prodaja: Ulaganje = { id: "", datum: dan, vrsta: "prodaja", oznaka: p.oznaka, komada: p.komada, valuta: "EUR", iznos: p.iznos, trosak: 0, tecaj: 1_000_000, predlozio: "", potvrdeno: true };
    const poslije = izracunajGodinu([...sva, prodaja], Number(g)), dijelovi = poslije.prodaje.filter((x) => x.ulaganjeId === ""), dobitak = dijelovi.reduce((a, x) => a + x.dobitak, 0), porez = omjer(poslije.osnovica, stopa(g), 10_000) - omjer(prije.osnovica, stopa(g), 10_000);
    return { dan, dobitak, neoporezivo: dijelovi.reduce((a, x) => a + (x.neoporezivo ? x.dobitak : 0), 0), porez, ostaje: p.iznos - porez, rok: new Date(Date.UTC(Number(g) + 1, 2, 0)).toISOString().slice(0, 10) };
  };
  let ostalo = p.komada;
  const rokovi = new Set<string>();
  for (const x of polozaj.paketi) {
    if (ostalo <= 0) break;
    ostalo -= x.komada;
    const zadnji = dvijeGodine(x.stecenoDana);
    if (!x.izuzeto && zadnji >= danas) rokovi.add(sutra(zadnji));
  }
  const dani = [...new Set([danas, `${Number(danas.slice(0, 4)) + 1}-01-01`, ...rokovi])].sort().map(na), najmanji = dani.reduce((a, d) => (d.porez < a.porez ? d : a));
  const uGubitku = dani[0]!.dobitak - dani[0]!.neoporezivo < 0, prvi = [...rokovi].sort()[0];
  return { oznaka: p.oznaka, dani, najpovoljnije: najmanji.porez < dani[0]!.porez ? najmanji.dan : null, usteda: dani[0]!.porez - najmanji.porez, gubitakDo: uGubitku && prvi ? new Date(Date.parse(prvi) - 86_400_000).toISOString().slice(0, 10) : null };
}
