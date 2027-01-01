import { readdirSync } from "node:fs";
import { basename, join } from "node:path";
import { procitajTablicu, type Zapis } from "../../nexusdb.ts";
import type { Prepoznato, TvrtkaPrograma } from "../index.ts";
import { Necitljivo } from "../../tablica.ts";
import { t } from "./polja.ts";

export interface Saldakonti {
  dokumenti: Zapis[];
  stavke: Zapis[];
  zatvaranja: Zapis[];
}

export interface IposGodina {
  godina: number;
  temeljnice: Zapis[];
  stavke: Zapis[];
  kupci: Saldakonti;
  dobavljaci: Saldakonti;
  ira?: Zapis[];
  ura?: Zapis[];
  pdv?: Zapis[];
  imovina?: { dokumenti: Zapis[]; stavke: Zapis[] };
  neprocitano?: string[];
}

export interface IposPodaci {
  konta: Zapis[];
  partneri: Zapis[];
  vrste: Map<number, string>;
  godine: IposGodina[];
  tvrtka?: Zapis;
  imovina?: Zapis[];
  skupineImovine?: Zapis[];
  joppd?: { glave: Zapis[]; stavke: Zapis[] };
  neprocitano?: string[];
}

export function procitajIpos(data: string, tvrtka: string): IposPodaci {
  const skupne = nadji(data, "SKUPNE");
  const mapaTvrtke = nadji(data, tvrtka);
  const godine = readdirSync(mapaTvrtke)
    .flatMap((m) => {
      const g = /^godina(\d{4})$/i.exec(m)?.[1];
      return g ? [{ godina: Number(g), mapa: join(mapaTvrtke, m) }] : [];
    })
    .sort((a, b) => a.godina - b.godina);
  if (!godine.length) throw new Error(`U mapi ${basename(mapaTvrtke)} nema nijedne poslovne godine`);
  const partneri = tablica(skupne, "partneri"), firma = pokusaj(mapaTvrtke, "skupnepar"), sifra = Number(/\d+$/.exec(tvrtka)?.[0]), zajednicko = new Popratne(skupne), svoje = new Popratne(firma);
  const imovina = svoje.tablica("os"), glave = svoje.tablica("Joppd"), stavke = svoje.tablica("JoppdSt"), skupineImovine = zajednicko.tablica("amort");
  return {
    konta: tablica(skupne, "konta"),
    partneri, tvrtka: partneri.find((p) => Number(p.Sifra) === sifra), imovina, skupineImovine, joppd: { glave, stavke }, neprocitano: [...zajednicko.neprocitano, ...svoje.neprocitano],
    vrste: new Map(tablica(skupne, "vri_sif").filter((v) => v.Sifrarnik === "dokum_gk")
      .map((v) => [Number(v.Sifra), String(v.Naziv ?? "").replace(/[_\s]+/g, " ").trim()])),
    godine: godine.map(({ godina, mapa }) => {
      const p = new Popratne(mapa);
      return {
        godina, ira: p.tablica("ira"), ura: p.tablica("ura"), pdv: p.tablica("pdv"), imovina: { dokumenti: p.tablica("dneOs"), stavke: p.tablica("stavOs") }, neprocitano: p.neprocitano,
        temeljnice: tablica(mapa, "dnegk"),
        stavke: tablica(mapa, "stavgk"),
        kupci: { dokumenti: tablica(mapa, "dnekup"), stavke: tablica(mapa, "temkup"), zatvaranja: tablica(mapa, "zatkup") },
        dobavljaci: { dokumenti: tablica(mapa, "dnedob"), stavke: tablica(mapa, "temdob"), zatvaranja: tablica(mapa, "zatdob") },
      };
    }),
  };
}

const tablica = (mapa: string, naziv: string) => procitajTablicu(nadji(mapa, `${naziv}.nx1`));

class Popratne {
  readonly neprocitano: string[] = [];
  readonly #mapa: string | undefined;
  constructor(mapa: string | undefined) { this.#mapa = mapa; }
  tablica(naziv: string): Zapis[] {
    const put = this.#mapa && pokusaj(this.#mapa, `${naziv}.nx1`);
    if (!put) return [];
    try { return procitajTablicu(put); } catch { this.neprocitano.push(naziv); return []; }
  }
}

function pokusaj(mapa: string, naziv: string): string | undefined {
  const pravi = readdirSync(mapa).find((f) => f.toLowerCase() === naziv.toLowerCase());
  return pravi && join(mapa, pravi);
}
function nadji(mapa: string, naziv: string): string {
  const put = pokusaj(mapa, naziv);
  if (!put) throw new Error(`U mapi ${basename(mapa)} nema: ${naziv}`);
  return put;
}

export const iposTvrtke = (data: string): string[] =>
  readdirSync(data, { withFileTypes: true }).filter((d) => d.isDirectory() && readdirSync(join(data, d.name)).some((m) => /^godina\d{4}$/i.test(m))).map((d) => d.name);

const SKUPNE = "konta|partneri|vri_sif|amort", GODINA = "dnegk|stavgk|dnekup|temkup|zatkup|dnedob|temdob|zatdob|ira|ura|pdv|dneos|stavos";
const ZAJEDNICKA = new RegExp(`^(.*/)?(skupne/(?:${SKUPNE})\\.nx1)$`, "i"), TVRTKE = new RegExp(`^(.*/)?(([^/]+)/(?:skupnepar/(?:os|joppd|joppdst)|godina\\d{4}/(?:${GODINA}))\\.nx1)$`, "i");

export function prepoznajIpos(datoteke: string[], tvrtka?: string): Prepoznato | null {
  const mape = new Map<string, { izvor: string; cilj: string }[]>();
  for (const izvor of datoteke) {
    const m = ZAJEDNICKA.exec(izvor);
    if (m) mape.set(m[1] ?? "", [...(mape.get(m[1] ?? "") ?? []), { izvor, cilj: m[2]! }]);
  }
  const svoje = datoteke.flatMap((izvor) => { const m = TVRTKE.exec(izvor); return m && mape.has(m[1] ?? "") ? [{ izvor, cilj: m[2]!, mapa: m[1] ?? "", tvrtka: m[3]! }] : []; });
  const pune = new Set(svoje.map((d) => d.mapa));
  if (!pune.size) return null;
  if (pune.size > 1) throw new Necitljivo("U mapi je više kopija iPOS-ovih podataka. Odaberite samo jednu mapu DATA");
  const [mapa] = pune, tvrtke = [...new Set(svoje.filter((d) => /\/godina\d{4}\//i.test(d.cilj)).map((d) => d.tvrtka))].sort((a, b) => a.localeCompare(b, "hr", { numeric: true }));
  if (!tvrtke.length) return null;
  const odabrana = tvrtke.length === 1 ? tvrtke[0] : tvrtka;
  return { tvrtke, datoteke: [...mape.get(mapa!)!, ...svoje.filter((d) => d.tvrtka === odabrana).map(({ izvor, cilj }) => ({ izvor, cilj }))] };
}

export function iposNazivi(data: string, tvrtke: string[]): TvrtkaPrograma[] {
  const partneri = new Map(tablica(nadji(data, "SKUPNE"), "partneri").map((p) => [Number(p.Sifra), p]));
  return tvrtke.map((oznaka) => { const p = partneri.get(Number(/\d+$/.exec(oznaka)?.[0])); return { oznaka, naziv: (p && t(p, "Naziv")) || oznaka, oib: (p && t(p, "OIB")) || undefined }; });
}
