import { ispisi } from "./iznos.ts";
import { kljucStavke, type NovaStavkaIzvoda } from "./izvodi.ts";
import type { Centi, Knjige } from "./knjige.ts";
import { Prekrsaj } from "./knjige.ts";
import { plusDana } from "./rokovi.ts";

export const VRSTE_KATEGORIJA = { prihod: "Prihod", trosak: "Trošak", prijenos: "Prijenos, ne računa se" } as const;
export type VrstaKategorije = keyof typeof VRSTE_KATEGORIJA;
export interface Kategorija {
  id: string;
  naziv: string;
  vrsta: VrstaKategorije;
  plan?: Centi;
}
export interface PraviloBudzeta { tekst: string; kategorija: string }
export interface PostavkeBudzeta { kategorije: Kategorija[]; pravila: PraviloBudzeta[] }

const k = (id: string, naziv: string, vrsta: VrstaKategorije = "trosak"): Kategorija => ({ id, naziv, vrsta });
export const ZADANE_KATEGORIJE: Kategorija[] = [
  k("placa", "Plaća i mirovina", "prihod"), k("ostali-prihodi", "Ostali prihodi", "prihod"),
  k("namirnice", "Namirnice"), k("rezije", "Stanovanje i režije"), k("krediti", "Otplata kredita"), k("prijevoz", "Prijevoz"), k("telefon", "Telefon, internet i pretplate"), k("restorani", "Restorani i kafići"),
  k("zdravlje", "Zdravlje i njega"), k("odjeca", "Odjeća i obuća"), k("djeca", "Djeca i obrazovanje"), k("slobodno", "Slobodno vrijeme i putovanja"), k("osiguranje", "Osiguranja"), k("porezi", "Porezi i naknade"), k("gotovina", "Podignuta gotovina"), k("ostalo", "Ostali troškovi"),
  k("prijenos", "Prijenosi i štednja", "prijenos"),
];
const POZNATO: [string, RegExp][] = [
  ["krediti", /\b(anuitet|otplata kredita|rata kredita)/], ["gotovina", /\b(bankomat|atm|podizanje gotovine|isplata gotovine|cash withdrawal)\b/],
  ["namirnice", /\b(konzum|lidl|kaufland|spar|interspar|plodine|studenac|tommy|eurospin|ribola|ntl|boso|pekar\w*|mlinar|pan-pek|bakery)\b/],
  ["prijevoz", /\b(ina (d\.? ?d|bp|bs|benzinska)|petrol|tifon|crodux|shell|lukoil|zet|hz putnicki|uber|bolt|taxi|hac|enc|parking|zagrebparking)\b/],
  ["rezije", /\b(hep|vodoopskrba|vodovod|cistoca|gradska plinara|toplinarstvo|stambena pricuva|pricuva|zagrebacki holding|najamnina)\b/],
  ["telefon", /\b(hrvatski telekom|t-com|a1 hrvatska|telemach|netflix|spotify|hbo|max\.com|disney|youtube|icloud|google one|hrt|pristojba)\b/],
  ["zdravlje", /\b(ljekarna|ljekarne|dm|bipa|muller|poliklinika|stomatolo\w*|dental)\b/], ["odjeca", /\b(zara|h&m|c&a|deichmann|new yorker|about you|zalando|peek)\b/],
  ["djeca", /\b(vrtic|skola|fakultet|skolarina|produzeni boravak)\b/], ["slobodno", /\b(booking\.com|airbnb|cinestar|kino|decathlon|ryanair|croatia airlines|steam)\b/],
  ["restorani", /\b(restoran\w*|pizzeria|pizza|caffe|cafe|kavana|bistro|mcdonald\w*|glovo|wolt)\b/], ["osiguranje", /\b(osiguranje|allianz|triglav|generali|uniqa|wiener)\b/],
  ["porezi", /\b(porez\w*|drzavni proracun|naknada za|bankovna naknada|naknada)\b/],
];
const PRIMICI: [string, RegExp][] = [["placa", /\b(placa|salary|mirovina|mirovine|osobni dohodak)\b/]];

export interface RacunBudzeta { id: string; naziv: string; iban: string | null }
export interface IzvodBudzeta { id: string; racunId: string; od: string; do: string; pocetno: Centi | null; zavrsno: Centi | null; dokumentId: string | null; stavaka: number }
export interface StavkaBudzeta extends NovaStavkaIzvoda {
  id: string;
  racunId: string;
  izvodId: string | null;
  kategorija: string | null;
  izvor: "aldo" | "agent" | "osoba" | null;
}
export interface ProcitanIzvod { iban?: string; od: string; do: string; pocetno: Centi | null; zavrsno: Centi | null; stavke: NovaStavkaIzvoda[] }

const odbij = (poruka: string): never => { throw new Prekrsaj("KN004", poruka); };
const cisto = (t: string) => t.toLowerCase().replace(/đ/g, "d").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const tekstStavke = (s: NovaStavkaIzvoda) => cisto(`${s.partner ?? ""} ${s.opis ?? ""}`).replace(/\s+/g, " ").trim();

export const postavkeBudzeta = async (knjige: Knjige): Promise<PostavkeBudzeta> => (await knjige.postavkeBudzeta()) ?? { kategorije: ZADANE_KATEGORIJE, pravila: [] };

type Izbor = { kategorija: string; izvor: "aldo" } | { kategorija: null; izvor: null };
export function odaberiKategoriju(s: NovaStavkaIzvoda, p: PostavkeBudzeta, ranije: Map<string, string>, vlastiti: Set<string>): Izbor {
  const t = tekstStavke(s), ima = (id: string | undefined) => (id !== undefined && p.kategorije.some((x) => x.id === id) ? id : undefined);
  const poRijeci = (popis: [string, RegExp][]) => popis.find(([id, r]) => r.test(t) && ima(id))?.[0];
  const pravilo = p.pravila.find((x) => t.includes(cisto(x.tekst).replace(/\s+/g, " ").trim()))?.kategorija;
  const kategorija = ima(pravilo) ?? ima(ranije.get(kljucStavke(s))) ?? (s.iban && vlastiti.has(s.iban) ? ima("prijenos") : undefined) ?? (s.iznos > 0 ? poRijeci(PRIMICI) : undefined) ?? poRijeci(POZNATO);
  return kategorija ? { kategorija, izvor: "aldo" } : { kategorija: null, izvor: null };
}

function nauceno(stavke: StavkaBudzeta[]): Map<string, string> {
  const m = new Map<string, string>(), redom = [...stavke].sort((a, b) => a.datum.localeCompare(b.datum));
  for (const izvor of ["agent", "osoba"] as const) for (const s of redom) if (s.izvor === izvor && kljucStavke(s).length > 1) m.set(kljucStavke(s), s.kategorija!);
  return m;
}

export async function rasporediPonovno(knjige: Knjige): Promise<number> {
  const [p, stavke, racuni] = [await postavkeBudzeta(knjige), await knjige.stavkeBudzeta(), await knjige.racuniBudzeta()], ranije = nauceno(stavke), vlastiti = new Set(racuni.flatMap((r) => (r.iban ? [r.iban] : [])));
  const novo = stavke.filter((s) => !s.izvor || s.izvor === "aldo").map((s) => ({ id: s.id, prije: s.kategorija, ...odaberiKategoriju(s, p, ranije, vlastiti) })).filter((s) => s.prije !== s.kategorija);
  if (novo.length) await knjige.rasporediBudzet(novo);
  return novo.length;
}

export async function rasporediBudzet(knjige: Knjige, izvor: "agent" | "osoba", izbor: { id: string; kategorija: string | null }[]): Promise<{ rasporedeno: number; preskoceno: number; jos: number }> {
  const p = await postavkeBudzeta(knjige), sve = new Map((await knjige.stavkeBudzeta()).map((s) => [s.id, s]));
  for (const i of izbor) {
    if (!sve.has(i.id)) throw new Prekrsaj("KN007", "Stavka ne postoji");
    if (i.kategorija !== null && !p.kategorije.some((x) => x.id === i.kategorija)) throw new Prekrsaj("KN007", `Kategorija ${i.kategorija} ne postoji`);
  }
  const smije = izbor.filter((i) => izvor === "osoba" || sve.get(i.id)!.izvor !== "osoba");
  await knjige.rasporediBudzet(smije.map((i) => ({ ...i, izvor: i.kategorija === null ? null : izvor })));
  return { rasporedeno: smije.length, preskoceno: izbor.length - smije.length, jos: await rasporediPonovno(knjige) };
}

export function provjeriPostavkeBudzeta(p: PostavkeBudzeta): void {
  const id = new Set(p.kategorije.map((x) => x.id)), nazivi = new Set(p.kategorije.map((x) => cisto(x.naziv.trim())));
  if (id.size !== p.kategorije.length || nazivi.size !== p.kategorije.length) odbij("Dvije kategorije imaju isti naziv");
  if (p.pravila.some((x) => !id.has(x.kategorija))) odbij("Pravilo vodi na kategoriju koje nema");
}

export interface IshodIzvoda { trebaRacun: boolean; izvodId: string | null; racunId: string | null; dodano: number; vecPostoji: number; bezKategorije: number }

export async function dodajIzvodBudzeta(knjige: Knjige, korisnikId: string, n: ProcitanIzvod, uz: { racunId?: string; noviRacun?: string; dokumentId?: string }): Promise<IshodIzvoda> {
  if (n.od > n.do || n.stavke.some((s) => s.datum < n.od || s.datum > n.do)) odbij("Datumi stavki nisu unutar razdoblja izvoda");
  if (n.stavke.some((s) => !s.iznos)) odbij("Na izvodu ima stavka bez iznosa");
  if (n.pocetno !== null && n.zavrsno !== null) {
    const promet = n.stavke.reduce((a, s) => a + s.iznos, 0);
    if (n.pocetno + promet !== n.zavrsno) odbij(`Izvod nije potpun: početno stanje ${ispisi(n.pocetno)} i promet ${ispisi(promet)} ne daju završno ${ispisi(n.zavrsno)}`);
  }
  const racuni = await knjige.racuniBudzeta(), poIbanu = n.iban ? racuni.find((r) => r.iban === n.iban) : undefined, zadani = uz.racunId ? racuni.find((r) => r.id === uz.racunId) ?? odbij("Račun ne postoji") : undefined;
  if (zadani && n.iban && zadani.iban && zadani.iban !== n.iban) odbij(`Izvod je za račun ${n.iban}, a odabran je drugi`);
  let racun = poIbanu ?? zadani;
  if (!racun && !n.iban && !uz.noviRacun) return { trebaRacun: true, izvodId: null, racunId: null, dodano: 0, vecPostoji: 0, bezKategorije: 0 };
  if (!racun || (n.iban && !racun.iban)) {
    const r = { id: racun?.id, naziv: racun?.naziv ?? uz.noviRacun ?? `Račun …${n.iban!.slice(-4)}`, iban: n.iban ?? null };
    racun = { ...r, id: await knjige.spremiRacunBudzeta(r) };
  }
  const racunId = racun.id, sve = await knjige.stavkeBudzeta(), par = (s: NovaStavkaIzvoda) => `${s.datum}/${s.iznos}`;
  const postoje = new Map<string, string[]>();
  for (const s of sve) if (s.racunId === racunId) postoje.set(par(s), [...(postoje.get(par(s)) ?? []), tekstStavke(s)]);
  const visak = n.stavke.filter((s) => { const p = postoje.get(par(s)), i = p?.indexOf(tekstStavke(s)) ?? -1; if (i < 0) return true; p!.splice(i, 1); return false; });
  const nove = visak.filter((s) => postoje.get(par(s))?.shift() === undefined);
  const p = await postavkeBudzeta(knjige), ranije = nauceno(sve), vlastiti = new Set([...racuni.flatMap((r) => (r.iban ? [r.iban] : [])), ...(n.iban ? [n.iban] : [])]);
  const izbor = nove.map((s) => ({ ...s, ...odaberiKategoriju(s, p, ranije, vlastiti) }));
  const isti = (await knjige.izvodiBudzeta()).find((i) => i.racunId === racunId && i.od === n.od && i.do === n.do && i.zavrsno === n.zavrsno);
  const izvodId = isti && !nove.length ? isti.id : await knjige.spremiIzvodBudzeta({ racunId, od: n.od, do: n.do, pocetno: n.pocetno, zavrsno: n.zavrsno, dokumentId: uz.dokumentId }, izbor, korisnikId);
  await rasporediPonovno(knjige);
  return { trebaRacun: false, izvodId, racunId, dodano: nove.length, vecPostoji: n.stavke.length - nove.length, bezKategorije: izbor.filter((s) => !s.kategorija).length };
}

export function stanjeRacuna(izvodi: IzvodBudzeta[], stavke: Pick<StavkaBudzeta, "datum" | "iznos">[], naDan: string): { iznos: Centi; datum: string } | null {
  let sidro: { datum: string; iznos: Centi } | null = null;
  const tocke = [...izvodi.flatMap((i) => (i.pocetno === null ? [] : [{ datum: plusDana(i.od, -1), iznos: i.pocetno }])), ...izvodi.flatMap((i) => (i.zavrsno === null ? [] : [{ datum: i.do, iznos: i.zavrsno }]))];
  for (const t of tocke) if (t.datum <= naDan && (!sidro || t.datum >= sidro.datum)) sidro = t;
  if (!sidro) return null;
  const poslije = stavke.filter((s) => s.datum > sidro!.datum && s.datum <= naDan);
  return { iznos: poslije.reduce((a, s) => a + s.iznos, sidro.iznos), datum: poslije.reduce((a, s) => (s.datum > a ? s.datum : a), sidro.datum) };
}

export interface RedBudzeta { id: string | null; naziv: string; vrsta: VrstaKategorije; koliko: number; iznos: Centi; plan: Centi | null; prosjek: Centi | null }
export interface MjesecBudzeta { mjesec: string; primljeno: Centi; potroseno: Centi; ustedeno: Centi }
export interface PregledBudzeta extends MjesecBudzeta {
  redovi: RedBudzeta[];
  planirano: Centi | null;
  mjeseci: MjesecBudzeta[];
}

export const pomakniMjesec = (m: string, n: number) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + n, 1)).toISOString().slice(0, 7);

export function pregledBudzeta(stavke: Pick<StavkaBudzeta, "datum" | "iznos" | "kategorija">[], p: PostavkeBudzeta, mjesec: string): PregledBudzeta {
  const vrsta = new Map(p.kategorije.map((x) => [x.id, x.vrsta])), prvi = stavke.reduce((a, s) => (s.datum < a ? s.datum : a), "9999-12").slice(0, 7);
  const vrstaStavke = (s: { iznos: Centi; kategorija: string | null }): VrstaKategorije => (s.kategorija !== null ? vrsta.get(s.kategorija) : undefined) ?? (s.iznos > 0 ? "prihod" : "trosak");
  const poMjesecu = new Map<string, typeof stavke>();
  for (const s of stavke) { const m = s.datum.slice(0, 7); if (!poMjesecu.has(m)) poMjesecu.set(m, []); poMjesecu.get(m)!.push(s); }
  const zbroj = (x: typeof stavke) => x.reduce((a, s) => a + s.iznos, 0);
  const uMjesecu = (m: string): MjesecBudzeta => {
    const s = poMjesecu.get(m) ?? [], primljeno = zbroj(s.filter((y) => vrstaStavke(y) === "prihod")), potroseno = -zbroj(s.filter((y) => vrstaStavke(y) === "trosak")) || 0;
    return { mjesec: m, primljeno, potroseno, ustedeno: primljeno - potroseno };
  };
  const ove = poMjesecu.get(mjesec) ?? [], prosli = [-3, -2, -1].map((n) => pomakniMjesec(mjesec, n)).filter((m) => m >= prvi);
  const red = (id: string | null, naziv: string, v: VrstaKategorije, plan: Centi | null): RedBudzeta => {
    const moje = (m: string) => (poMjesecu.get(m) ?? []).filter((s) => (id === null ? (s.kategorija === null || !vrsta.has(s.kategorija)) && vrstaStavke(s) === v : s.kategorija === id)), znak = v === "trosak" ? -1 : 1, svoje = moje(mjesec);
    return { id, naziv, vrsta: v, koliko: svoje.length, iznos: znak * zbroj(svoje) || 0, plan, prosjek: prosli.length ? Math.round((znak * prosli.reduce((a, m) => a + zbroj(moje(m)), 0)) / prosli.length) || 0 : null };
  };
  const planovi = p.kategorije.filter((x) => x.vrsta === "trosak" && x.plan !== undefined);
  return {
    ...uMjesecu(mjesec), planirano: planovi.length ? planovi.reduce((a, x) => a + x.plan!, 0) : null,
    redovi: [...p.kategorije.map((x) => red(x.id, x.naziv, x.vrsta, x.plan ?? null)), ...(["prihod", "trosak"] as const).filter((v) => ove.some((s) => (s.kategorija === null || !vrsta.has(s.kategorija)) && vrstaStavke(s) === v)).map((v) => red(null, "Bez kategorije", v, null))]
      .filter((r) => r.koliko || r.plan !== null || r.prosjek),
    mjeseci: Array.from({ length: 12 }, (_, i) => pomakniMjesec(mjesec, i - 11)).filter((m) => m >= prvi).map(uMjesecu),
  };
}
