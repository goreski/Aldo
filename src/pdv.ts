import { ispisi, omjer } from "./iznos.ts";
import type { Centi, Knjige, Razdoblje, Smjer, Stavka } from "./knjige.ts";
import { Prekrsaj } from "./knjige.ts";
import { kontoPdv, type Porez, type Postavke, Strane, VRSTE_PDV, type VrstaPdv } from "./racuni.ts";

export interface RazdobljePdv extends Razdoblje {
  oznaka: string;
  rok: string;
}

interface OpisRetka {
  naziv: string;
  dva?: boolean;
  zbroj?: boolean;
}

export const REDCI: Record<string, OpisRetka> = {
  I: { naziv: "Transakcije koje ne podliježu oporezivanju, oslobođene su ili su po stopi 0 %", zbroj: true },
  "I.1": { naziv: "Isporuke u RH za koje PDV obračunava primatelj" },
  "I.2": { naziv: "Isporuke dobara obavljene u drugim državama članicama" },
  "I.3": { naziv: "Isporuke dobara unutar EU" },
  "I.4": { naziv: "Obavljene usluge unutar EU" },
  "I.5": { naziv: "Obavljene isporuke osobama bez sjedišta u RH" },
  "I.6": { naziv: "Sastavljanje i postavljanje dobara u drugoj državi članici" },
  "I.7": { naziv: "Isporuke novih prijevoznih sredstava u EU" },
  "I.8": { naziv: "Tuzemne isporuke, oslobođene" },
  "I.9": { naziv: "Izvozne isporuke" },
  "I.10": { naziv: "Ostala oslobođenja" },
  "I.11": { naziv: "Isporuke po stopi 0 %" },
  II: { naziv: "Oporezive transakcije", dva: true, zbroj: true },
  "II.1": { naziv: "Isporuke u RH, 5 %", dva: true },
  "II.2": { naziv: "Isporuke u RH, 13 %", dva: true },
  "II.3": { naziv: "Isporuke u RH, 25 %", dva: true },
  "II.4": { naziv: "Primljene isporuke u RH za koje PDV obračunava primatelj", dva: true },
  "II.5": { naziv: "Stjecanje dobara unutar EU, 5 %", dva: true },
  "II.6": { naziv: "Stjecanje dobara unutar EU, 13 %", dva: true },
  "II.7": { naziv: "Stjecanje dobara unutar EU, 25 %", dva: true },
  "II.8": { naziv: "Primljene usluge iz EU, 5 %", dva: true },
  "II.9": { naziv: "Primljene usluge iz EU, 13 %", dva: true },
  "II.10": { naziv: "Primljene usluge iz EU, 25 %", dva: true },
  "II.11": { naziv: "Primljeno od poreznih obveznika bez sjedišta u RH, 5 %", dva: true },
  "II.12": { naziv: "Primljeno od poreznih obveznika bez sjedišta u RH, 13 %", dva: true },
  "II.13": { naziv: "Primljeno od poreznih obveznika bez sjedišta u RH, 25 %", dva: true },
  "II.14": { naziv: "Naknadno oslobođenje izvoza u putničkom prometu", dva: true },
  "II.15": { naziv: "Obračunani PDV pri uvozu", dva: true },
  III: { naziv: "Obračunani pretporez", dva: true, zbroj: true },
  "III.1": { naziv: "Primljene isporuke u tuzemstvu, 5 %", dva: true },
  "III.2": { naziv: "Primljene isporuke u tuzemstvu, 13 %", dva: true },
  "III.3": { naziv: "Primljene isporuke u tuzemstvu, 25 %", dva: true },
  "III.4": { naziv: "Primljene isporuke u RH za koje PDV obračunava primatelj", dva: true },
  "III.5": { naziv: "Stjecanje dobara unutar EU, 5 %", dva: true },
  "III.6": { naziv: "Stjecanje dobara unutar EU, 13 %", dva: true },
  "III.7": { naziv: "Stjecanje dobara unutar EU, 25 %", dva: true },
  "III.8": { naziv: "Primljene usluge iz EU, 5 %", dva: true },
  "III.9": { naziv: "Primljene usluge iz EU, 13 %", dva: true },
  "III.10": { naziv: "Primljene usluge iz EU, 25 %", dva: true },
  "III.11": { naziv: "Primljeno od poreznih obveznika bez sjedišta u RH, 5 %", dva: true },
  "III.12": { naziv: "Primljeno od poreznih obveznika bez sjedišta u RH, 13 %", dva: true },
  "III.13": { naziv: "Primljeno od poreznih obveznika bez sjedišta u RH, 25 %", dva: true },
  "III.14": { naziv: "Pretporez pri uvozu", dva: true },
  "III.15": { naziv: "Ispravci pretporeza", dva: true },
  "VI.1": { naziv: "Za ispravak pretporeza", zbroj: true },
  "VI.1.1": { naziv: "Nabava nekretnina" },
  "VI.1.2": { naziv: "Nabava osobnih automobila i drugih sredstava za osobni prijevoz" },
  "VI.1.3": { naziv: "Prodaja osobnih automobila i drugih sredstava za osobni prijevoz" },
  "VI.1.4": { naziv: "Nabava ostale dugotrajne imovine" },
  "VI.1.5": { naziv: "Prodaja ostale dugotrajne imovine" },
  "VI.2": { naziv: "Otuđenje ili stjecanje gospodarske cjeline ili pogona" },
  "VI.3": { naziv: "Ukupno primljene usluge od poreznih obveznika bez sjedišta u RH" },
  "VI.4": { naziv: "Ukupno obavljene usluge poreznim obveznicima bez sjedišta u RH" },
  "VI.5": { naziv: "Primljena dobra iz EU u okviru trostranog posla" },
  VII: { naziv: "Donacije hrane", dva: true, zbroj: true },
  "VII.1": { naziv: "Donacije hrane, 5 %", dva: true },
  "VII.2": { naziv: "Donacije hrane, 13 %", dva: true },
  "VII.3": { naziv: "Donacije hrane, 25 %", dva: true },
};
const nosiPorez = (redak: string) => redak.startsWith("II.") || redak.startsWith("III.");

export interface RacunZaPdv {
  id: string;
  smjer: Smjer;
  oznaka: string;
  veza: string;
  datum: string;
  datumPdv: string;
  poNaplati: boolean;
  partnerId: string;
  partner: string;
  porezniBroj: string | null;
  drzava: string;
  iznos: Centi;
  porezi: Porez[];
}
export interface UplataZaPdv {
  smjer: Smjer;
  partnerId: string;
  veza: string;
  datum: string;
  iznos: Centi;
}

export interface ZapisPdv {
  racunId: string;
  smjer: Smjer;
  oznaka: string;
  datum: string;
  partner: string;
  porezniBroj: string | null;
  drzava: string;
  vrsta: VrstaPdv;
  stopa: number;
  osnovica: Centi;
  pdv: Centi;
  odbitak: Centi;
  poNaplati: boolean;
}

export interface RucniPodatak {
  redak: string;
  vrijednost: Centi;
  porez: Centi;
  konto?: string;
  opis: string;
}

export interface RedakObrasca {
  redak: string;
  vrijednost: Centi;
  porez: Centi;
}

export interface Obrazac {
  redci: RedakObrasca[];
  ukupno: Centi;
  neto: Centi;
}

export interface PodaciPrijave {
  obrazac: Obrazac;
  zapisi: ZapisPdv[];
  rucno: RucniPodatak[];
  poNaplati: boolean;
  knjizenje: Record<string, Centi>;
}

export interface NovaPrijava extends RazdobljePdv {
  verzija: number;
  podaci: PodaciPrijave;
  odobrioId: string;
  datumKnjizenja: string;
  opis: string;
  stavke: Stavka[];
}

export interface ZakljucenaPrijava {
  razdoblje: string;
  verzija: number;
  podaci: PodaciPrijave;
  temeljnica: string | null;
  odobrio: string;
  kada: string;
}

export interface RucnoZaRazdoblje {
  podaci: RucniPodatak[];
  izmijenio: string;
  kada: string;
}

export interface RucnoKnjizenje {
  temeljnica: string;
  datum: string;
  opis: string;
  konto: string;
  iznos: Centi;
}

const iso = (g: number, m: number, d: number) => new Date(Date.UTC(g, m, d)).toISOString().slice(0, 10);
const plusDana = (dan: string, n: number) => new Date(Date.parse(dan) + n * 86_400_000).toISOString().slice(0, 10);

function uskrs(g: number): string {
  const a = g % 19, b = Math.floor(g / 100), c = g % 100, d = b >> 2, e = b % 4, f = Math.floor((b + 8) / 25), h = (19 * a + b - d - Math.floor((b - f + 1) / 3) + 15) % 30;
  const l = (32 + 2 * e + 2 * (c >> 2) - h - (c % 4)) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return iso(g, Math.floor(n / 31) - 1, (n % 31) + 1);
}
const PRAZNICI = new Set(["01-01", "01-06", "05-01", "05-30", "06-22", "08-05", "08-15", "11-01", "11-18", "12-25", "12-26"]);
export function radniDan(dan: string): string {
  const u = uskrs(Number(dan.slice(0, 4))), tjedan = new Date(dan).getUTCDay();
  return tjedan === 0 || tjedan === 6 || PRAZNICI.has(dan.slice(5)) || dan === plusDana(u, 1) || dan === plusDana(u, 60) ? radniDan(plusDana(dan, 1)) : dan;
}

export function razdobljePdv(oznaka: string): RazdobljePdv {
  const m = /^(\d{4})-(?:(0[1-9]|1[0-2])|T([1-4]))$/.exec(oznaka);
  if (!m) throw new Prekrsaj("KN004", "Razdoblje pišite kao 2026-11 za mjesec ili 2026-T4 za tromjesečje");
  const g = Number(m[1]), prvi = m[2] ? Number(m[2]) - 1 : (Number(m[3]) - 1) * 3, iduci = prvi + (m[2] ? 1 : 3);
  return { oznaka, od: iso(g, prvi, 1), do: iso(g, iduci, 0), rok: radniDan(iso(g, iduci + 1, 0)) };
}

export const razdobljaGodine = (godina: number, p: Pick<Postavke, "razdobljePdv">): RazdobljePdv[] =>
  p.razdobljePdv === "tromjesecje"
    ? [1, 2, 3, 4].map((t) => razdobljePdv(`${godina}-T${t}`))
    : Array.from({ length: 12 }, (_, i) => razdobljePdv(`${godina}-${String(i + 1).padStart(2, "0")}`));

const kljucNiza = (x: { smjer: Smjer; partnerId: string; veza: string }) => `${x.smjer}/${x.partnerId}/${x.veza}`;

const cekaNaplatu = (r: RacunZaPdv, p: Porez) => r.poNaplati && ["25", "13", "5"].includes(p.vrsta);

export function zapisiPdv(racuni: RacunZaPdv[], uplate: UplataZaPdv[], r: Razdoblje): ZapisPdv[] {
  const ishod: ZapisPdv[] = [], nizovi = new Map<string, RacunZaPdv[]>();
  const zapis = (x: RacunZaPdv, p: Pick<Porez, "vrsta" | "stopa" | "osnovica" | "pdv" | "odbitak">, poNaplati: boolean) => ishod.push({
    racunId: x.id, smjer: x.smjer, oznaka: x.oznaka, datum: x.datum, partner: x.partner, porezniBroj: x.porezniBroj, drzava: x.drzava,
    vrsta: p.vrsta, stopa: p.stopa, osnovica: p.osnovica, pdv: p.pdv, odbitak: p.odbitak ?? 0, poNaplati,
  });
  for (const x of racuni) {
    if (x.datumPdv >= r.od && x.datumPdv <= r.do) for (const p of x.porezi) if (!cekaNaplatu(x, p)) zapis(x, p, false);
    if (x.poNaplati) nizovi.set(kljucNiza(x), [...(nizovi.get(kljucNiza(x)) ?? []), x]);
  }
  const placeno = new Map<string, UplataZaPdv[]>();
  for (const u of uplate) placeno.set(kljucNiza(u), [...(placeno.get(kljucNiza(u)) ?? []), u]);
  for (const [k, niz] of nizovi) {
    const vrste = new Map(niz.flatMap((x) => x.porezi.filter((p) => cekaNaplatu(x, p)).map((p) => [`${p.vrsta}/${p.stopa}`, p] as const)));
    const stanje = (dan: string) => {
      const do_ = niz.filter((x) => x.datumPdv <= dan), iznos = do_.reduce((a, x) => a + x.iznos, 0);
      const uplaceno = Math.min(Math.max((placeno.get(k) ?? []).reduce((a, u) => a + (u.datum <= dan ? u.iznos : 0), 0), 0), Math.max(iznos, 0));
      return (kljuc: string, sto: "osnovica" | "pdv" | "odbitak") => !uplaceno ? 0
        : omjer(do_.flatMap((x) => x.porezi).reduce((a, p) => a + (`${p.vrsta}/${p.stopa}` === kljuc ? p[sto] ?? 0 : 0), 0), uplaceno, iznos);
    };
    const prije = stanje(plusDana(r.od, -1)), poslije = stanje(r.do);
    for (const [kljuc, p] of vrste) {
      const razlika = (sto: "osnovica" | "pdv" | "odbitak") => poslije(kljuc, sto) - prije(kljuc, sto);
      const x = { vrsta: p.vrsta, stopa: p.stopa, osnovica: razlika("osnovica"), pdv: razlika("pdv"), odbitak: razlika("odbitak") };
      if (x.osnovica || x.pdv) zapis(niz[0]!, x, true);
    }
  }
  return ishod.sort((a, b) => a.smjer.localeCompare(b.smjer) || a.datum.localeCompare(b.datum) || a.oznaka.localeCompare(b.oznaka, "hr", { numeric: true }));
}

const IZLAZNI: Record<VrstaPdv, string | null> = {
  "25": "II.3", "13": "II.2", "5": "II.1", prijenos: "I.1", "eu-dobra": "I.3", "eu-usluge": "I.4", "strane-usluge": "I.5", izvoz: "I.9",
  oslobodeno: "I.8", "oslobodeno-odbitak": "I.10", nula: "I.11", izvan: null,
};
const poStopi = (prvi: number, stopa: number) => prvi + [5, 13, 25].indexOf(stopa);

export function redciZapisa(z: ZapisPdv): RedakObrasca[] {
  const { osnovica: vrijednost, pdv, odbitak } = z;
  if (z.smjer === "izlazni") {
    const redak = IZLAZNI[z.vrsta];
    return [
      ...(redak ? [{ redak, vrijednost, porez: pdv }] : []),
      ...(z.vrsta === "eu-usluge" || z.vrsta === "strane-usluge" ? [{ redak: "VI.4", vrijednost, porez: 0 }] : []),
    ];
  }
  if (!VRSTE_PDV[z.vrsta].obrnuto) return z.stopa ? [{ redak: `III.${poStopi(1, z.stopa)}`, vrijednost, porez: odbitak }] : [];
  const n = z.vrsta === "prijenos" ? 4 : poStopi(z.vrsta === "eu-dobra" ? 5 : z.vrsta === "eu-usluge" ? 8 : 11, z.stopa);
  return [
    { redak: `II.${n}`, vrijednost, porez: pdv }, { redak: `III.${n}`, vrijednost, porez: odbitak },
    ...(z.vrsta === "eu-usluge" || z.vrsta === "strane-usluge" ? [{ redak: "VI.3", vrijednost, porez: 0 }] : []),
  ];
}

export function sastaviObrazac(zapisi: ZapisPdv[], rucno: RucniPodatak[]): Obrazac {
  const r = new Map(Object.keys(REDCI).map((redak) => [redak, { redak, vrijednost: 0, porez: 0 }]));
  for (const x of [...zapisi.flatMap(redciZapisa), ...rucno])
    for (const [k, red] of r) if (k === x.redak || (REDCI[k]!.zbroj && x.redak.startsWith(`${k}.`))) { red.vrijednost += x.vrijednost; red.porez += x.porez; }
  return { redci: [...r.values()], ukupno: r.get("I")!.vrijednost + r.get("II")!.vrijednost, neto: r.get("II")!.porez - r.get("III")!.porez };
}

function knjizenje(p: Postavke, zapisi: ZapisPdv[], rucno: RucniPodatak[], neto: Centi): Record<string, Centi> {
  const s = new Strane();
  for (const z of zapisi) {
    if (z.pdv && (z.smjer === "izlazni" || VRSTE_PDV[z.vrsta].obrnuto)) s.duguje(kontoPdv(p, "pdv", z.vrsta, z.stopa), z.pdv);
    if (z.odbitak) s.potrazuje(kontoPdv(p, "pretporez", z.vrsta, z.stopa), z.odbitak);
  }
  for (const x of rucno) if (x.porez && nosiPorez(x.redak)) x.redak.startsWith("II.") ? s.duguje(x.konto!, x.porez) : s.potrazuje(x.konto!, x.porez);
  if (neto) s.potrazuje(p.konta.pdvObracun ?? odbij("U podacima tvrtke odaberite konto za obračun PDV-a"), neto);
  return Object.fromEntries(s.salda());
}

const odbij = (poruka: string): never => { throw new Prekrsaj("KN004", poruka); };

export function provjeriRucno(rucno: RucniPodatak[], konta: Set<string>): void {
  for (const x of rucno) {
    const r = REDCI[x.redak];
    if (!r || r.zbroj) odbij(`Redak ${x.redak} ne postoji ili se sam zbraja`);
    if (!r!.dva && x.porez) odbij(`Redak ${x.redak} nema iznos poreza`);
    if (!x.vrijednost && !x.porez) odbij(`Uz redak ${x.redak} upišite iznos`);
    if (nosiPorez(x.redak) && x.porez && !x.konto) odbij(`Uz redak ${x.redak} odaberite konto na kojem je porez knjižen`);
    if (x.konto && !konta.has(x.konto)) throw new Prekrsaj("KN007", `Konto ${x.konto} ne postoji`);
  }
}

export interface PregledPrijave {
  razdoblje: RazdobljePdv;
  obrazac: Obrazac;
  poNaplati: boolean;
  rucno: RucnoZaRazdoblje | null;
  upozorenja: string[];
  rucnaKnjizenja: RucnoKnjizenje[];
  zakljucene: { verzija: number; kada: string; odobrio: string; temeljnica: string | null; neto: Centi }[];
  promjene: { redak: string; vrijednost: Centi; porez: Centi; prijeVrijednost: Centi; prijePorez: Centi }[];
}

async function uPdvu(knjige: Knjige): Promise<Postavke> {
  const p = (await knjige.postavke()) ?? odbij("Prvo ispunite podatke tvrtke");
  return p.uSustavuPdv ? p : odbij("Tvrtka nije u sustavu PDV-a");
}

export async function evidencija(knjige: Knjige, r: Razdoblje): Promise<ZapisPdv[]> {
  const { racuni, uplate } = await knjige.racuniZaPdv(r);
  return zapisiPdv(racuni, uplate, r);
}

export const kontaPoreza = ({ konta: { pdvObracun, ...k } }: Postavke): string[] =>
  [...new Set([...Object.values(k.pdv ?? {}), ...Object.values(k.pretporez ?? {}), k.pdvPrijenos, k.pretporezPrijenos].filter((x) => x !== undefined && x !== pdvObracun))] as string[];

export async function pregledajPrijavu(knjige: Knjige, oznaka: string, danas: string): Promise<PregledPrijave> {
  const p = await uPdvu(knjige), r = razdobljePdv(oznaka);
  const zapisi = await evidencija(knjige, r), rucno = await knjige.pdvRucno(oznaka), podaci = rucno?.podaci ?? [];
  const obrazac = sastaviObrazac(zapisi, podaci), prije = await knjige.pdvPrijave(oznaka), zadnja = prije[0]?.podaci.obrazac;
  const kontaPdv = kontaPoreza(p);
  const rucnaKnjizenja = await knjige.rucnaKnjizenja(r, kontaPdv), knjizeno = new Map<string, Centi>(), upisano = new Map<string, Centi>();
  for (const x of rucnaKnjizenja) knjizeno.set(x.konto, (knjizeno.get(x.konto) ?? 0) + x.iznos);
  for (const x of podaci) if (x.konto && nosiPorez(x.redak)) upisano.set(x.konto, (upisano.get(x.konto) ?? 0) + (x.redak.startsWith("II.") ? -x.porez : x.porez));
  const upozorenja: string[] = [];
  if (r.do >= danas) upozorenja.push("Razdoblje još traje, pa se iznosi mogu promijeniti.");
  const paketa = (await knjige.paketi()).filter((x) => x.racuna && (x.stanje === "predan" || x.stanje === "priprema")).length;
  if (paketa) upozorenja.push(`Na provjeri su računi koji još nisu u knjigama. Paketa: ${paketa}.`);
  const bezBroja = new Set(zapisi.filter((z) => z.vrsta.startsWith("eu-") && !/^[A-Z]{2}/i.test(z.porezniBroj ?? "")).map((z) => z.partner));
  if (bezBroja.size) upozorenja.push(`Bez PDV broja s oznakom države: ${[...bezBroja].join(", ")}. Treba za zbirnu prijavu i PDV-S.`);
  for (const konto of kontaPdv) {
    const a = knjizeno.get(konto) ?? 0, b = upisano.get(konto) ?? 0;
    if (a !== b) upozorenja.push(`Konto ${konto}: temeljnicama je knjiženo ${ispisi(a)}, a u ručnim podacima prijave je ${ispisi(b)}.`);
  }
  return {
    razdoblje: r, obrazac, poNaplati: p.poNaplati, rucno, upozorenja, rucnaKnjizenja,
    zakljucene: prije.map((x) => ({ verzija: x.verzija, kada: x.kada, odobrio: x.odobrio, temeljnica: x.temeljnica, neto: x.podaci.obrazac.neto })),
    promjene: zadnja ? obrazac.redci.flatMap((x) => {
      const s = zadnja.redci.find((y) => y.redak === x.redak) ?? { vrijednost: 0, porez: 0 };
      return s.vrijednost === x.vrijednost && s.porez === x.porez ? [] : [{ ...x, prijeVrijednost: s.vrijednost, prijePorez: s.porez }];
    }) : [],
  };
}

export async function zakljuciPrijavu(knjige: Knjige, osobaId: string, n: { razdoblje: string; datumKnjizenja: string; neto: Centi; verzija: number }, danas: string) {
  const p = await uPdvu(knjige), r = razdobljePdv(n.razdoblje);
  if (r.do >= danas) odbij("Prijava se može zaključiti tek kad razdoblje završi");
  if (n.datumKnjizenja < r.do) odbij("Obračun se ne može knjižiti prije kraja razdoblja");
  const zapisi = await evidencija(knjige, r), rucno = (await knjige.pdvRucno(r.oznaka))?.podaci ?? [];
  provjeriRucno(rucno, new Set((await knjige.konta()).map((k) => k.broj)));
  const obrazac = sastaviObrazac(zapisi, rucno), prije = (await knjige.pdvPrijave(r.oznaka))[0];
  if (obrazac.neto !== n.neto || (prije?.verzija ?? 0) + 1 !== n.verzija) throw new Prekrsaj("KN008", "Prijava se u međuvremenu promijenila. Osvježite prikaz i provjerite iznose");
  if (prije && JSON.stringify([prije.podaci.obrazac, prije.podaci.zapisi, prije.podaci.rucno]) === JSON.stringify([obrazac, zapisi, rucno])) odbij("Od zadnje zaključene prijave ništa se nije promijenilo");
  const novo = knjizenje(p, zapisi, rucno, obrazac.neto), s = new Strane();
  for (const [konto, c] of Object.entries(novo)) s.duguje(konto, c);
  for (const [konto, c] of Object.entries(prije?.podaci.knjizenje ?? {})) s.potrazuje(konto, c);
  await knjige.zakljuciPdvPrijavu({
    ...r, verzija: n.verzija, odobrioId: osobaId, datumKnjizenja: n.datumKnjizenja, opis: `${prije ? "Ispravak obračuna" : "Obračun"} PDV-a za ${r.oznaka}`, stavke: s.stavke().sort((a, b) => Number(!!b.duguje) - Number(!!a.duguje)),
    podaci: { obrazac, zapisi, rucno, poNaplati: p.poNaplati, knjizenje: novo },
  });
}

export interface RedZbirne {
  partner: string;
  porezniBroj: string | null;
  drzava: string;
  dobra: Centi;
  usluge: Centi;
}
export function zbirne(zapisi: ZapisPdv[]): { zp: RedZbirne[]; pdvS: RedZbirne[] } {
  const skupi = (smjer: Smjer) => {
    const m = new Map<string, RedZbirne>();
    for (const z of zapisi) {
      if (z.smjer !== smjer || (z.vrsta !== "eu-dobra" && z.vrsta !== "eu-usluge")) continue;
      const k = z.porezniBroj ?? z.partner, r = m.get(k) ?? { partner: z.partner, porezniBroj: z.porezniBroj, drzava: z.drzava, dobra: 0, usluge: 0 };
      r[z.vrsta === "eu-dobra" ? "dobra" : "usluge"] += z.osnovica;
      m.set(k, r);
    }
    return [...m.values()].sort((a, b) => a.partner.localeCompare(b.partner, "hr"));
  };
  return { zp: skupi("izlazni"), pdvS: skupi("ulazni") };
}
