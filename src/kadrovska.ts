import { ispisiDatum } from "./datum.ts";
import { zadnjiDan } from "./imovina.ts";
import type { Knjige } from "./knjige.ts";
import { Prekrsaj } from "./knjige.ts";
import { blagdani, type PodaciRadnika, radniDani, uMjesecu } from "./place.ts";

export const VRSTE_UGOVORA = { neodredeno: "Na neodređeno", odredeno: "Na određeno", ostalo: "Drugo" } as const;
export type VrstaUgovora = keyof typeof VRSTE_UGOVORA;

export const ODSUTNOSTI = {
  godisnji: { naziv: "Godišnji odmor", placeno: true }, placeni: { naziv: "Plaćeni dopust", placeno: true }, bolovanje: { naziv: "Bolovanje na teret poslodavca", placeno: true },
  "bolovanje-hzzo": { naziv: "Bolovanje na teret HZZO-a", placeno: false }, rodiljni: { naziv: "Rodiljni ili roditeljski dopust", placeno: false }, ocinski: { naziv: "Očinski dopust", placeno: false },
  skrb: { naziv: "Dopust za osobnu skrb", placeno: false }, neplaceni: { naziv: "Neplaćeni dopust", placeno: false }, ostalo: { naziv: "Druga neplaćena odsutnost", placeno: false },
} as const;
export type VrstaOdsutnosti = keyof typeof ODSUTNOSTI;

export const NAJMANJE_ODMORA = 20;
export const NAJVISE_PREKOVREMENIH = 180;

export interface Uvjerenje {
  naziv: string;
  datum?: string;
  vrijediDo?: string;
}

export interface KadrovskiPodaci {
  spol?: "M" | "Ž";
  drzavljanstvo?: string;
  dozvola?: string;
  dozvolaDo?: string;
  obrazovanje?: string;
  mjestoRada?: string;
  ugovor: VrstaUgovora;
  datumUgovora?: string;
  ugovorDo?: string;
  probniDo?: string;
  prijavaMirovinsko?: string;
  prijavaZdravstveno?: string;
  odjava?: string;
  razlogPrestanka?: string;
  odmorDana: number;
  prijenos: Record<string, number>;
  uvjerenja: Uvjerenje[];
  napomena?: string;
}
export const PRAZNI: KadrovskiPodaci = { ugovor: "neodredeno", odmorDana: NAJMANJE_ODMORA, prijenos: {}, uvjerenja: [] };

export interface NovaOdsutnost {
  radnikId: string;
  vrsta: VrstaOdsutnosti;
  od: string;
  do: string;
  napomena?: string;
}
export interface Odsutnost extends NovaOdsutnost {
  id: string;
  potvrdena: boolean;
  predlozio: string;
}

export interface SatiDana {
  dan: string;
  pocetak?: string;
  kraj?: string;
  redovni: number;
  prekovremeni: number;
  nocni: number;
  teren: number;
  pripravnost: number;
  zastoj: number;
}
export const VRSTE_SATI = { redovni: "Redovno", prekovremeni: "Prekovremeno", nocni: "Noću", teren: "Teren", pripravnost: "Pripravnost", zastoj: "Zastoj" } as const;
export type VrstaSati = keyof typeof VRSTE_SATI;
const SATI = Object.keys(VRSTE_SATI) as VrstaSati[];

export interface DanEvidencije extends SatiDana {
  vrsta: "radni" | "vikend" | "blagdan";
  zaposlen: boolean;
  upisan: boolean;
  odsutnost: VrstaOdsutnosti | null;
  bezRada: number;
}
export type ZbrojSati = Record<VrstaSati | "nedjeljom" | "blagdanom" | "blagdan", number> & { odsutnosti: Partial<Record<VrstaOdsutnosti, number>> };
export interface PotvrdeniMjesec {
  radnikId: string;
  dani: DanEvidencije[];
  potvrdio: string;
  kada: string;
}

const odbij = (poruka: string): never => { throw new Prekrsaj("KN004", poruka); };
const dvije = (x: number) => Math.round(x * 100) / 100;
const DAN = 86_400_000;
export const plusDana = (dan: string, n: number) => new Date(Date.parse(dan) + n * DAN).toISOString().slice(0, 10);
const plusMjeseci = (dan: string, n: number) => {
  const m = Number(dan.slice(0, 4)) * 12 + Number(dan.slice(5, 7)) - 1 + n, prvi = `${Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, "0")}`, zadnji = zadnjiDan(prvi), isti = `${prvi}-${dan.slice(8)}`;
  return isti < zadnji ? isti : zadnji;
};
const kasniji = (a: string, b: string) => (a > b ? a : b), raniji = (a: string, b: string) => (a < b ? a : b);

export function danaOdsutnosti(od: string, doDatuma: string): number {
  let zbroj = 0;
  for (let g = Number(od.slice(0, 4)); g <= Number(doDatuma.slice(0, 4)); g++) {
    const { dana, blagdana } = radniDani(kasniji(od, `${g}-01-01`), raniji(doDatuma, `${g}-12-31`));
    zbroj += dana - blagdana;
  }
  return zbroj;
}

export interface StanjeOdmora {
  godina: number;
  pravo: number;
  razmjerno: boolean;
  preneseno: number;
  iskoristeno: number;
  propalo: number;
  ostalo: number;
}

export function stanjeOdmora(r: Pick<PodaciRadnika, "zaposlenOd" | "zaposlenDo">, k: Pick<KadrovskiPodaci, "odmorDana" | "prijenos">, odsutnosti: Pick<Odsutnost, "vrsta" | "od" | "do" | "potvrdena">[], godina: number, danas: string): StanjeOdmora {
  const prvi = `${godina}-01-01`, zadnji = `${godina}-12-31`, od = kasniji(r.zaposlenOd, prvi), d = raniji(r.zaposlenDo ?? zadnji, zadnji);
  const razmjerno = od <= d && (d < zadnji || plusMjeseci(r.zaposlenOd, 6) > zadnji);
  let mjeseci = 0;
  for (let m = 1; m <= 12; m++) {
    const mjesec = `${godina}-${String(m).padStart(2, "0")}`, kraj = zadnjiDan(mjesec), radio = (Date.parse(raniji(d, kraj)) - Date.parse(kasniji(od, `${mjesec}-01`))) / DAN + 1;
    if (radio * 2 >= Number(kraj.slice(8))) mjeseci++;
  }
  const pravo = od > d ? 0 : razmjerno ? Math.round((k.odmorDana * mjeseci) / 12) : k.odmorDana, preneseno = k.prijenos[godina] ?? 0;
  const koristeno = (doDana: string) => odsutnosti.filter((o) => o.potvrdena && o.vrsta === "godisnji" && o.od <= doDana && o.do >= prvi).reduce((a, o) => a + danaOdsutnosti(kasniji(o.od, prvi), raniji(o.do, doDana)), 0);
  const iskoristeno = koristeno(zadnji), propalo = danas > `${godina}-06-30` ? Math.max(0, preneseno - koristeno(`${godina}-06-30`)) : 0;
  return { godina, pravo, razmjerno, preneseno, iskoristeno, propalo, ostalo: pravo + preneseno - iskoristeno - propalo };
}

export function evidencijaMjeseca(r: PodaciRadnika, mjesec: string, upisani: SatiDana[], odsutnosti: Pick<Odsutnost, "vrsta" | "od" | "do" | "potvrdena">[]): DanEvidencije[] {
  const zaposlen = uMjesecu(r, mjesec), praznici = blagdani(Number(mjesec.slice(0, 4))), norma = dvije(r.tjedniSati / 5), poDanu = new Map(upisani.map((u) => [u.dan, u]));
  return Array.from({ length: Number(zadnjiDan(mjesec).slice(8)) }, (_, i) => {
    const dan = `${mjesec}-${String(i + 1).padStart(2, "0")}`, tjedan = new Date(dan).getUTCDay(), u = poDanu.get(dan), radi = !!zaposlen && dan >= zaposlen.od && dan <= zaposlen.do;
    const vrsta = praznici.has(dan) ? "blagdan" : tjedan % 6 ? "radni" : "vikend", odsutnost = radi ? odsutnosti.find((o) => o.potvrdena && o.od <= dan && o.do >= dan)?.vrsta ?? null : null;
    const osnovno = { dan, redovni: 0, prekovremeni: 0, nocni: 0, teren: 0, pripravnost: 0, zastoj: 0, vrsta, zaposlen: radi, upisan: !!u, odsutnost, bezRada: 0 } as const;
    if (!radi) return osnovno;
    if (u) return { ...osnovno, ...u };
    if (odsutnost && tjedan % 6) return { ...osnovno, odsutnost: vrsta === "blagdan" && ODSUTNOSTI[odsutnost].placeno ? null : odsutnost, bezRada: norma };
    return vrsta === "blagdan" && tjedan % 6 ? { ...osnovno, bezRada: norma } : { ...osnovno, redovni: vrsta === "radni" ? norma : 0 };
  });
}

export type VrstaDana = "nema" | "r1" | "r2" | "r3" | "r4" | "plan" | "godisnji" | "odsutan" | "blagdan" | "slobodno";
export function vrstaDana(d: DanEvidencije, danas: string): VrstaDana {
  const rad = d.redovni + d.prekovremeni;
  if (!d.zaposlen) return "nema";
  if (rad > 0) return d.dan > danas && !d.upisan ? "plan" : rad <= 4 ? "r1" : rad <= 8 ? "r2" : rad <= 10 ? "r3" : "r4";
  if (d.odsutnost && (d.bezRada > 0 || d.upisan)) return d.odsutnost === "godisnji" ? "godisnji" : "odsutan";
  return d.vrsta === "blagdan" ? "blagdan" : "slobodno";
}

export function zbrojiSate(dani: DanEvidencije[]): ZbrojSati {
  const zbroj = (f: (d: DanEvidencije) => number) => dvije(dani.reduce((a, d) => a + f(d), 0)), rad = (d: DanEvidencije) => d.redovni + d.prekovremeni;
  const odsutnosti: ZbrojSati["odsutnosti"] = {};
  for (const d of dani) if (d.odsutnost && d.bezRada) odsutnosti[d.odsutnost] = dvije((odsutnosti[d.odsutnost] ?? 0) + d.bezRada);
  return {
    ...(Object.fromEntries(SATI.map((s) => [s, zbroj((d) => d[s])])) as Record<VrstaSati, number>),
    nedjeljom: zbroj((d) => (new Date(d.dan).getUTCDay() === 0 ? rad(d) : 0)), blagdanom: zbroj((d) => (d.vrsta === "blagdan" ? rad(d) : 0)), blagdan: zbroj((d) => (d.odsutnost ? 0 : d.bezRada)), odsutnosti,
  };
}

export function upozorenjaSati(dani: DanEvidencije[], prekovremeniPrije: number): string[] {
  const upozorenja: string[] = [], tjedni = new Map<string, number>(), godisnje = dvije(prekovremeniPrije + zbrojiSate(dani).prekovremeni);
  for (const d of dani) {
    const ponedjeljak = plusDana(d.dan, -((new Date(d.dan).getUTCDay() + 6) % 7));
    tjedni.set(ponedjeljak, (tjedni.get(ponedjeljak) ?? 0) + d.redovni + d.prekovremeni);
  }
  if ([...tjedni.values()].some((s) => s > 50)) upozorenja.push("U nekom je tjednu više od 50 sati rada.");
  if (godisnje > NAJVISE_PREKOVREMENIH) upozorenja.push(`Prekovremenih je ove godine ${String(godisnje).replace(".", ",")} sati. Bez kolektivnog ugovora smije ih biti najviše ${NAJVISE_PREKOVREMENIH}.`);
  if (dani.some((d) => d.upisan && d.odsutnost && d.redovni + d.prekovremeni > 0)) upozorenja.push("Upisan je rad na dan odsutnosti.");
  return upozorenja;
}

export function provjeriDan(d: SatiDana): void {
  const naziv = `Dan ${ispisiDatum(d.dan)}`, rad = d.redovni + d.prekovremeni;
  if (rad > 24 || rad + d.pripravnost + d.zastoj > 24) odbij(`${naziv}: dan ima 24 sata`);
  if (d.nocni > rad || d.teren > rad) odbij(`${naziv}: noćni sati i sati na terenu dio su redovnih i prekovremenih, pa ih ne može biti više`);
}

export function provjeriKadrovske(k: KadrovskiPodaci, r: PodaciRadnika): void {
  if (k.ugovor === "odredeno" && !k.ugovorDo) odbij("Uz ugovor na određeno upišite do kada traje");
  if (k.ugovorDo && k.ugovorDo < r.zaposlenOd) odbij("Ugovor ne može isteći prije početka rada");
  if (k.probniDo && k.probniDo > plusMjeseci(r.zaposlenOd, 6)) odbij("Probni rad može trajati najviše šest mjeseci");
  if (k.odmorDana < NAJMANJE_ODMORA) odbij(`Godišnji odmor ne može biti kraći od četiri tjedna, odnosno ${NAJMANJE_ODMORA} radnih dana`);
}

export function nedostaje(r: PodaciRadnika, k: KadrovskiPodaci): string[] {
  const treba: [string, unknown][] = [
    ["spol", k.spol], ["datum rođenja", r.datumRodenja], ["državljanstvo", k.drzavljanstvo], ["adresa", r.adresa], ["obrazovanje", k.obrazovanje], ["radno mjesto", r.radnoMjesto],
    ["prijava na mirovinsko", k.prijavaMirovinsko], ["prijava na zdravstveno", k.prijavaZdravstveno], ...(r.zaposlenDo ? [["razlog prestanka", k.razlogPrestanka] as [string, unknown]] : []),
  ];
  return treba.filter(([, v]) => !v).map(([n]) => n);
}

export interface Rok {
  naziv: string;
  datum: string;
}
export function rokovi(r: PodaciRadnika, k: KadrovskiPodaci, danas: string): Rok[] {
  if (r.zaposlenDo && r.zaposlenDo < danas) return [];
  const svi: [string, string | undefined][] = [["Ugovor na određeno", k.ugovor === "odredeno" ? k.ugovorDo : undefined], ["Dozvola za boravak i rad", k.dozvolaDo], ...k.uvjerenja.map((u): [string, string | undefined] => [u.naziv, u.vrijediDo])];
  const uskoro = plusDana(danas, 60), probni = k.probniDo && k.probniDo >= danas ? k.probniDo : undefined;
  return [["Probni rad", probni] as [string, string | undefined], ...svi].flatMap(([naziv, datum]) => (datum && datum <= uskoro ? [{ naziv, datum }] : [])).sort((a, b) => a.datum.localeCompare(b.datum));
}

export async function provjeriOdsutnosti(knjige: Knjige, nove: NovaOdsutnost[]): Promise<void> {
  const radnici = new Map((await knjige.radnici()).map((r) => [r.id, r]));
  for (const o of nove) {
    const r = radnici.get(o.radnikId);
    if (!r) throw new Prekrsaj("KN007", "Radnik ne postoji");
    if (!r.potvrden) odbij(`Radnik ${r.sifra} još nije potvrđen`);
    if (o.do < o.od) odbij(`Radnik ${r.sifra}: kraj odsutnosti ne može biti prije početka`);
    if (o.od < r.zaposlenOd || (r.zaposlenDo && o.do > r.zaposlenDo)) odbij(`Radnik ${r.sifra}: tada nije zaposlen`);
    if (Date.parse(o.do) - Date.parse(o.od) > 4 * 366 * DAN) odbij(`Radnik ${r.sifra}: provjerite datume odsutnosti`);
  }
}

export async function potvrdiMjesec(knjige: Knjige, osobaId: string, mjesec: string, radnici: { radnikId: string; sati: number }[], danas: string): Promise<void> {
  if (zadnjiDan(mjesec) >= danas) odbij("Mjesec se može potvrditi tek kad završi");
  const [svi, upisani, odsutnosti] = [await knjige.radnici(), await knjige.upisaniDani(mjesec), await knjige.odsutnosti()];
  await knjige.potvrdiRadniMjesec(mjesec, radnici.map(({ radnikId, sati }) => {
    const r = svi.find((y) => y.id === radnikId);
    if (!r) throw new Prekrsaj("KN007", "Radnik ne postoji");
    const dani = evidencijaMjeseca(r, mjesec, upisani.filter((u) => u.radnikId === radnikId), odsutnosti.filter((o) => o.radnikId === radnikId)), z = zbrojiSate(dani);
    if (dvije(z.redovni + z.prekovremeni) !== sati) throw new Prekrsaj("KN009", "Evidencija se u međuvremenu promijenila. Osvježite prikaz");
    return { radnikId, dani };
  }), osobaId);
}
