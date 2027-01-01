import { type GodisnjiIzvjestaji, type PozicijaKonta, pozicijaKonta, POZICIJE } from "./izvjestaji.ts";
import type { Sredstvo } from "./imovina.ts";
import { ispisi } from "./iznos.ts";
import { type Centi, Prekrsaj } from "./knjige.ts";
import type { Postavke } from "./racuni.ts";
import type { PregledRgfi, Svrha } from "./rgfi.ts";

export const PRVI_POD = 2025;

export const AOP: ReadonlyMap<string, number> = new Map(POZICIJE.filter((p) => p.oznaka).map((p, i) => [p.id, i + 1]));
const MANJE_OD_NULE = (aop: number) => (aop >= 69 && aop <= 84) || [67, 87, 90, 135, 174, 182, 185, 186].includes(aop) || (aop >= 146 && aop <= 155);
const GRUPA_RDG = ["rdg:I.1", "rdg:I.4", "rdg:III.1", "rdg:III.3", "rdg:III.4", "rdg:III.5", "rdg:IV.1", "rdg:IV.2"];

export const DODATNI: { naslov: string; redci: [number, string][] }[] = [
  { naslov: "Aktiva", redci: [
    [230, "Zalihe energetskih proizvoda za gorivo, bruto"], [231, "Zajmovi dani kućanstvima i obrtima"], [232, "Zajmovi dani nefinancijskim poduzećima"], [233, "Zajmovi dani nerezidentima"],
    [234, "Trgovački krediti i predujmovi dani kućanstvima i obrtima"], [235, "Trgovački krediti i predujmovi dani nefinancijskim poduzećima"], [236, "Trgovački krediti i predujmovi dani nerezidentima"]] },
  { naslov: "Pasiva", redci: [
    [237, "Krediti i zajmovi primljeni od nerezidenata"], [238, "Zajmovi primljeni od kućanstva i obrta"], [239, "Zajmovi primljeni od nefinancijskih poduzeća"],
    [240, "Trgovački krediti i predujmovi primljeni od kućanstva i obrta"], [241, "Trgovački krediti i predujmovi primljeni od nefinancijskih poduzeća"]] },
  { naslov: "Prihodi od prodaje prema djelatnostima", redci: [
    [242, "Prihodi od prodaje unutar grupe, rezidentima RH"], [243, "Prihod od industrijskih djelatnosti"], [244, "Prihod od trgovine, ukupni"], [245, "Prihod od trgovine unutar grupe, rezidentima RH"], [246, "Od toga prihod od posredništva"],
    [247, "Prihod od građevinskih radova na zgradama"], [248, "Prihod od građevinskih radova na ostalim građevinama"], [249, "Od toga građevinski prihod kao podizvođač"], [250, "Prihod od poljoprivrede, šumarstva i ribarstva"],
    [251, "Prihod od smještaja te pripreme hrane i pića"], [252, "Prihod od prijevoza, izdavaštva, telekomunikacija i računalnog programiranja"], [253, "Prihod od ostalih djelatnosti"]] },
  { naslov: "Prihodi od prodaje prema rezidentnosti kupca", redci: [[254, "Prihodi od prodaje u zemlji"], [255, "Prihodi od prodaje u inozemstvu"]] },
  { naslov: "Ostali prihodi", redci: [
    [256, "Kapitalizirana proizvodnja za vlastite potrebe"], [257, "Ostali poslovni prihodi unutar grupe, od rezidenata RH"], [258, "Prihodi od subvencija, ukupno"], [259, "Od toga subvencije na proizvode"],
    [260, "Prihodi od poslovnog najma nekretnina, opreme i slično"], [261, "Prihodi od najma zemljišta i iskorištavanja prirodnih dobara"], [262, "Prihodi od ukidanja dugoročnih rezerviranja"]] },
  { naslov: "Poslovni rashodi", redci: [
    [263, "Troškovi prodane robe unutar grupe, od rezidenata RH"], [264, "Troškovi energije"], [265, "Izdaci za otpad, otpadne vode i zaštitu okoliša"], [266, "Troškovi robe za prodaju uključene u vlastite proizvode i usluge"],
    [267, "Podugovaratelji za industrijsku robu i usluge"], [268, "Podizvođači za građevinske radove"], [269, "Investicijsko održavanje"], [270, "Dugoročni najam i operativni leasing materijalne imovine"],
    [271, "Autorski honorari i ugovori o djelu, bruto"], [272, "Rad preko studentskih i učeničkih servisa"], [273, "Agencijski radnici"], [274, "Premije osiguranja, bruto"], [275, "Od toga premije neživotnog osiguranja"],
    [276, "Porezi koji ne ovise o dobitku i pristojbe"], [277, "Stipendije i nagrade učenicima i studentima"], [278, "Nadoknade članovima uprave i nadzornog odbora"], [279, "Nadoknade troškova, darovi i potpore zaposlenicima"], [280, "Od toga otpremnine"],
    [281, "Najam zemljišta i iskorištavanje prirodnih dobara"], [282, "Vrijednosno usklađivanje sirovina i materijala"], [283, "Vrijednosno usklađivanje predujmova za zalihe"], [284, "Vrijednosno usklađivanje trgovačke robe"], [285, "Uvoz robe i usluga, uz stjecanje iz EU-a"]] },
  { naslov: "Financijski prihodi i rashodi", redci: [[286, "Prihodi s osnove kamata"], [287, "Prihodi od dividendi"], [288, "Prihodi od udjela u dobiti"], [289, "Rashodi s osnove kamata"]] },
  { naslov: "Ulaganja u dugotrajnu imovinu tijekom godine", redci: [
    [291, "Ulaganja u građevine"], [292, "Ulaganja u strojeve i opremu"], [293, "Ulaganja u prijevozna sredstva"], [294, "Ulaganja u ostalu materijalnu i nematerijalnu imovinu"], [295, "Nabava zemljišta"],
    [296, "Od toga ulaganja u novu imovinu"], [297, "Od toga ulaganja u zaštitu okoliša"], [298, "Od toga imovina stečena unutar grupe, od rezidenata RH"]] },
];
export const NEPLACENI = 299;
export const DODATNI_GRUPE = [242, 245, 257, 263, 298];
export const NAZIV_DODATNOG: ReadonlyMap<number, string> = new Map(DODATNI.flatMap((d) => d.redci));

const VRSTE_SUBJEKTA: Record<string, number> = { "j.t.d.": 1, "k.d.": 2, "d.d.": 4, "d.o.o.": 5, "j.d.o.o.": 6 };
export const VLASNISTVO = {
  "21": "Privatno od osnivanja", "22": "Privatno nakon pretvorbe", "41": "Mješovito, više od 50 % privatnog kapitala", "42": "Mješovito, više od 50 % državnog kapitala", "31": "Zadružno",
  "11": "Državno (javno, komunalno i slično)", "12": "Državno, pretvorba u tijeku", "13": "Državno, pretvorba nije započela", "14": "Lokalna i područna samouprava",
} as const;
export const AUTONOMNOST = {
  "1": "Samostalno društvo, cijelu godinu izvan grupe", "2": "Ovisno društvo, matica je u Hrvatskoj", "3": "Ovisno društvo, matica je u inozemstvu", "5": "Matično društvo pod kontrolom matice iz Hrvatske",
  "6": "Matično društvo pod kontrolom inozemne matice", "7": "Krajnje matično društvo grupe", "9": "Samostalno društvo koje je dio godine bilo u grupi",
} as const;
export const MISLJENJA = { "2": "Pozitivno", "3": "S rezervom", "4": "Suzdržano", "5": "Negativno" } as const;
export const STANDARDI = { HSFI: "HSFI", MSFI: "MSFI" } as const;

type Dodatni = Record<string, number>;
export interface UnosPod {
  nkd?: string;
  grad: number | null;
  autonomnost: keyof typeof AUTONOMNOST | null;
  matica?: string;
  zemljaMatice: number | null;
  vlasnistvo: keyof typeof VLASNISTVO | null;
  domaci: number | null;
  standard: keyof typeof STANDARDI;
  pocetak?: string;
  mjeseciPrije: number | null;
  sati: number | null;
  satiPrije: number | null;
  neplacenih: number | null;
  neplacenihPrije: number | null;
  oibRevizora?: string;
  misljenje: keyof typeof MISLJENJA | null;
  web?: string;
  kontakt: { osoba?: string; telefon?: string; email?: string };
  servis: { mb?: string; naziv?: string };
  dodatni: Dodatni;
  dodatniPrije: Dodatni;
}

export interface Sifra { id: string; naziv: string }
export interface SifrePod { gradovi: Sifra[]; nkd: Sifra[]; zemlje: Sifra[] }

export interface PregledPod {
  dostupan: boolean;
  spremljeno: boolean;
  unos: UnosPod;
  izKnjiga: Dodatni;
  izKnjigaPrije: Dodatni;
  svrha: Svrha;
  nedostaje: string[];
  upozorenja: string[];
}

export function provjeriPod(u: UnosPod, godina: number): void {
  const odbij = (t: string) => { throw new Prekrsaj("KN004", t); };
  for (const d of [u.dodatni, u.dodatniPrije]) for (const [aop, c] of Object.entries(d)) {
    if (!NAZIV_DODATNOG.has(Number(aop))) odbij(`U obrascu nema dodatnog podatka ${aop}`);
    if (c < 0 && !["282", "283", "284"].includes(aop)) odbij(`Iznos ne može biti negativan: ${NAZIV_DODATNOG.get(Number(aop))}`);
  }
  if (u.pocetak && !u.pocetak.startsWith(`${godina}-`)) odbij("Početak poslovanja upisuje se samo kad je u toj godini");
}

const IZ_KONTA: [string, number[]][] = [
  ["402", [264]], ["4171", [265]], ["4120", [270]], ["4121", [270]], ["4122", [270]], ["4124", [270]], ["4620", [271]], ["4621", [271]], ["4113", [272]], ["4112", [273]], ["464", [274, 275]], ["466", [276]], ["4691", [276]],
  ["4623", [277]], ["4622", [278]], ["461", [279]], ["4605", [279]], ["4615", [280]], ["4430", [282]], ["4432", [283]], ["772", [286]], ["7702", [286]], ["470", [289]], ["472", [289]],
  ["7540", [256]], ["7810", [258]], ["7811", [258]], ["7812", [258]], ["7840", [262]],
];
const bezKvacica = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").trim().toLowerCase();
const korijeni = (t: string) => bezKvacica(t).split(/[^a-z0-9]+/).filter((r) => r.length > 3).map((r) => r.slice(0, 5));
function istiKonto(k: { konto: string; naziv: string }, aldovPlan: ReadonlyMap<string, string>): boolean {
  let n = k.konto.length;
  while (n > 2 && !aldovPlan.has(k.konto.slice(0, n))) n--;
  const nase = korijeni(aldovPlan.get(k.konto.slice(0, n)) ?? "");
  return korijeni(k.naziv).some((r) => nase.includes(r));
}
const NAZIV = { inozemstvo: /inozem|izvan|europsk|\beu\b|trec/, trgovina: /\brob|trgov|proviz|posred/, posredovanje: /proviz|posred/, ugostiteljstvo: /smjest|ugostit|nocen/, gradevina: /gradevin/, najam: /\bnajam|najma|zakup/ };
function djelatnost(nkd?: string): number | null {
  const o = Number(nkd?.slice(0, 2) ?? 0);
  return !o ? null : o <= 3 ? 250 : o <= 39 ? 243 : o <= 43 ? 247 : o <= 47 ? 244 : o <= 53 ? 252 : o <= 56 ? 251 : o <= 63 ? 252 : o <= 82 || (o >= 85 && o <= 96) ? 253 : null;
}

export function izKnjiga(konta: GodisnjiIzvjestaji["konta"], sredstva: Sredstvo[], raspored: PozicijaKonta[], aldovPlan: ReadonlyMap<string, string>, godina: number, nkd?: string): Dodatni {
  const r: Dodatni = {}, dodaj = (aop: number, c: number) => { if (c) r[aop] = (r[aop] ?? 0) + c; };
  const uspjeh = konta.filter((k) => k.pozicija.startsWith("rdg:")), glavna = djelatnost(nkd);
  for (const k of uspjeh) {
    const naziv = bezKvacica(k.naziv), poznat = istiKonto(k, aldovPlan);
    if (poznat) for (const [pocetak, aop] of IZ_KONTA) if (k.konto.startsWith(pocetak)) for (const a of aop) dodaj(a, k.iznos);
    if (poznat && k.konto.startsWith("4110") && (glavna === 243 || glavna === 247)) dodaj(glavna === 243 ? 267 : 268, k.iznos);
    if (k.pozicija !== "rdg:I.1" && k.pozicija !== "rdg:I.2") continue;
    if (k.pozicija === "rdg:I.2") dodaj(NAZIV.inozemstvo.test(naziv) ? 255 : 254, k.iznos);
    if (NAZIV.posredovanje.test(naziv)) dodaj(246, k.iznos);
    if (NAZIV.najam.test(naziv)) dodaj(260, k.iznos);
    if (glavna) dodaj(NAZIV.trgovina.test(naziv) ? 244 : NAZIV.ugostiteljstvo.test(naziv) ? 251 : NAZIV.gradevina.test(naziv) ? 247 : NAZIV.najam.test(naziv) ? 253 : glavna, k.iznos);
  }
  for (const s of sredstva) {
    if (!s.potvrdeno || !s.datumNabave.startsWith(`${godina}-`)) continue;
    const p = pozicijaKonta(s.konto, raspored)?.pozicija ?? "";
    dodaj(p === "aktiva:B.II.1" ? 295 : p === "aktiva:B.II.2" || p === "aktiva:B.II.9" ? 291 : p.startsWith("aktiva:B.I.") || p === "aktiva:B.II.5" || p === "aktiva:B.II.8" ? 294 : s.skupina === "auto" || /vozil/i.test(aldovPlan.get(s.konto) ?? "") ? 293 : 292, s.nabavna);
  }
  return Object.fromEntries(Object.entries(r).filter(([aop, c]) => c > 0 || aop === "282" || aop === "283"));
}

export function gradPoMjestu(mjesto: string | undefined, gradovi: Sifra[]): number | null {
  const isti = mjesto ? gradovi.filter((g) => bezKvacica(g.naziv) === bezKvacica(mjesto)) : [];
  return isti.length === 1 ? Number(isti[0]!.id) : null;
}

export function pocetniPod(lani: UnosPod | null, imaPrethodnu: boolean, grad: number | null, izPd: { nkd?: string; sati: number | null }): UnosPod {
  const { nkd = izPd.nkd, autonomnost = null, vlasnistvo = null, domaci = null, standard = "HSFI", zemljaMatice = null } = lani ?? {};
  return {
    nkd, grad: lani?.grad ?? grad, autonomnost, matica: lani?.matica, zemljaMatice, vlasnistvo, domaci, standard, mjeseciPrije: lani?.pocetak ? mjeseci(lani.pocetak) : imaPrethodnu ? 12 : 0, sati: izPd.sati, satiPrije: lani?.sati ?? null, neplacenih: null, neplacenihPrije: lani?.neplacenih ?? null,
    misljenje: null, web: lani?.web, kontakt: lani?.kontakt ?? {}, servis: lani?.servis ?? {}, dodatni: {}, dodatniPrije: lani?.dodatni ?? {},
  };
}

export function mjeseci(od: string): number {
  const x = (Date.parse(`${od.slice(0, 4)}-12-31`) - Date.parse(od)) / 86_400_000 / (365.25 / 12), n = Math.floor(x);
  return Math.max(x - n > 0.4 ? n + 1 : n, 1);
}
export const telefonPod = (t?: string) => (t ?? "").replace(/^\s*(\+|00)385\s*(\(0\))?\s*0?/, "0").replace(/[^\d/-]/g, "");
export const imaMaticu = (u: Pick<UnosPod, "autonomnost">) => ["2", "3", "5", "6"].includes(u.autonomnost ?? "");
export const maticaIzvana = (u: Pick<UnosPod, "autonomnost">) => ["3", "6"].includes(u.autonomnost ?? "");
export const znamenke = (t: string | undefined, n: number) => { const z = (t ?? "").replace(/\s/g, ""); return /^\d+$/.test(z) && z.length <= n ? z.padStart(n, "0") : ""; };
export const vrstaSubjekta = (oblik?: string): number | null => VRSTE_SUBJEKTA[(oblik ?? "").toLowerCase().replace(/\s/g, "")] ?? null;
const eposta = (t?: string) => /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(t ?? "");

const aktivan = (x: Record<string, Centi>) => Object.entries(x).some(([id, c]) => id.startsWith("rdg:") && c !== 0);
export const poslovao = (g: GodisnjiIzvjestaji) => ({ tekuca: aktivan(g.tekuca), prethodna: aktivan(g.prethodna) });

export function provjere(u: UnosPod, spremljeno: boolean, p: Pick<PregledRgfi, "godina" | "unos" | "kategorija" | "revizija" | "zavrsena" | "nedostaje">, g: GodisnjiIzvjestaji, t: Postavke | null, svrha: Svrha): Pick<PregledPod, "nedostaje" | "upozorenja"> {
  const nedostaje: string[] = [], upozorenja: string[] = [], treba = (ok: unknown, poruka: string) => { if (!ok) nedostaje.push(poruka); }, r = p.unos, statistika = svrha !== "objava", objava = svrha !== "statistika";
  for (const n of p.nedostaje) if (n.uz === "izvjestaji") nedostaje.push(n.poruka);
  treba(p.zavrsena, "Godina još traje");
  treba(spremljeno, "Podaci za obrazac GFI-POD još nisu pregledani i spremljeni");
  treba(vrstaSubjekta(r.drustvo.pravniOblik), "Upišite pravni oblik društva kako je u popisu, na primjer d.o.o.");
  treba(znamenke(r.drustvo.mb, 8), "Upišite matični broj društva od 8 znamenki");
  treba(znamenke(r.drustvo.mbs, 9), "Upišite matični broj subjekta (MBS) od 9 znamenki");
  treba((r.zastupnik ?? "").length >= 5, "Upišite tko zastupa društvo");
  const prije = (u.mjeseciPrije ?? 0) > 0;
  treba(r.zaposlenih !== null && (!prije || r.zaposlenihPrije !== null), "Upišite prosječan broj radnika za obje godine");
  if (t) {
    const broj = telefonPod(t.telefon);
    treba(/^\d{5}$/.test(t.postanskiBroj) && Number(t.postanskiBroj) >= 10_000 && Number(t.postanskiBroj) <= 54_000, "Poštanski broj u podacima tvrtke mora biti hrvatski");
    treba(broj.length >= 9 && broj.length <= 14, "U podatke tvrtke upišite telefon s pozivnim brojem");
    treba(eposta(t.email), "U podatke tvrtke upišite ispravnu e-adresu");
  }
  treba(u.nkd, "Odaberite glavnu djelatnost prema NKD-u 2025.");
  treba(u.grad, "Odaberite grad ili općinu");
  treba(u.autonomnost, "Odaberite je li društvo u grupi");
  if (imaMaticu(u)) treba(u.matica, "Upišite matični broj nadređenog društva");
  if (maticaIzvana(u)) treba(u.zemljaMatice, "Odaberite zemlju nadređenog društva");
  treba(u.vlasnistvo, "Odaberite vrstu vlasništva");
  treba(u.domaci !== null, "Upišite postotak domaćeg kapitala");
  treba(u.sati !== null && (!prije || u.satiPrije !== null), "Upišite broj zaposlenih prema satima rada za obje godine");
  treba(u.mjeseciPrije !== null, "Upišite koliko je mjeseci društvo poslovalo prethodne godine");
  treba(u.kontakt.osoba && u.kontakt.osoba.length >= 5, "Upišite osobu za kontakt");
  const kontakt = telefonPod(u.kontakt.telefon || t?.telefon);
  if (u.kontakt.telefon) treba(kontakt.length >= 9 && kontakt.length <= 14, "Telefon osobe za kontakt upišite s pozivnim brojem");
  if (u.kontakt.email) treba(eposta(u.kontakt.email), "E-adresa osobe za kontakt nije ispravna");
  if (u.servis.mb || u.servis.naziv) {
    treba(znamenke(u.servis.mb, 8) && u.servis.naziv, "Za vanjsko računovodstvo upišite i naziv i matični broj");
    treba(u.kontakt.email && u.kontakt.email.toLowerCase() !== t?.email?.toLowerCase(), "Uz vanjsko računovodstvo e-adresa za kontakt mora biti drukčija od e-adrese tvrtke");
  }
  if (p.kategorija === "veliki") treba(u.standard === "MSFI", "Veliki poduzetnici primjenjuju MSFI");
  if (p.revizija && objava) { treba(znamenke(u.oibRevizora, 11), "Upišite OIB revizora"); treba(u.misljenje, "Odaberite mišljenje revizora"); }
  if (r.drustvo.stanje === "likvidacija" && objava) nedostaje.push("Društvo u likvidaciji ovim obrascem predaje samo statistiku");

  const iznosi = [[g.tekuca, u.dodatni], [g.prethodna, u.dodatniPrije]] as const, dirano = [true, prije];
  if (u.autonomnost === "1") {
    for (const id of GRUPA_RDG) if (g.tekuca[id]) nedostaje.push(`Društvo nije u grupi, a na poziciji ${POZICIJE.find((x) => x.id === id)!.naziv} ima ${ispisi(g.tekuca[id])}`);
    for (const a of DODATNI_GRUPE) if (statistika && u.dodatni[a]) nedostaje.push(`Društvo nije u grupi, a upisano je: ${NAZIV_DODATNOG.get(a)}`);
  }
  iznosi.forEach(([x, d], i) => {
    if (!dirano[i]) return;
    const godina = p.godina - i, a = (n: number) => d[n] ?? 0, z = (...n: number[]) => n.reduce((s, y) => s + a(y), 0), v = (...id: string[]) => id.reduce((s, y) => s + (x[y] ?? 0), 0);
    for (const [id, c] of Object.entries(x)) if (c < 0 && !MANJE_OD_NULE(AOP.get(id) ?? 0)) nedostaje.push(`Fina ne prima negativan iznos: ${POZICIJE.find((y) => y.id === id)?.naziv ?? id}, ${godina}.`);
    if (!statistika || !aktivan(x)) return;
    const prodaja = v("rdg:I.1", "rdg:I.2"), poDjelatnosti = z(243, 244, 247, 248, 250, 251, 252, 253), poKupcu = z(254, 255);
    if (poDjelatnosti < prodaja) nedostaje.push(`Prihode ${godina}. rasporedite po djelatnostima, ostaje ${ispisi(prodaja - poDjelatnosti)}`);
    else if (poDjelatnosti > prodaja) upozorenja.push(`Prihodi ${godina}. po djelatnostima veći su od prihoda od prodaje za ${ispisi(poDjelatnosti - prodaja)}. Provjerite.`);
    if (poKupcu !== prodaja) nedostaje.push(`Prihodi ${godina}. u zemlji i inozemstvu razlikuju se od prihoda od prodaje za ${ispisi(Math.abs(poKupcu - prodaja))}`);
    const naziv = (n: number) => NAZIV_DODATNOG.get(n)!, najvise = (n: number, granica: Centi, od: string) => { if (a(n) > granica) nedostaje.push(`Prevelik iznos ${godina}.: ${naziv(n)}. Najviše može biti ${ispisi(granica)}, koliko je ${od}`); };
    for (const [dio, cjelina] of [[246, [244]], [249, [247, 248]], [260, [253]], [245, [244]], [259, [258]], [275, [274]], [280, [279]], [296, [291, 292, 293, 294]]] as [number, number[]][]) najvise(dio, z(...cjelina), cjelina.map(naziv).join(" + "));
    for (const [n, id] of [[242, "rdg:I.1"], [256, "rdg:I.3"], [257, "rdg:I.4"], [263, "rdg:II.2.b"], [286, "rdg:III"], [289, "rdg:IV"]] as const) najvise(n, v(id), POZICIJE.find((y) => y.id === id)!.naziv);
    for (const n of [264, 265, 276]) if (!a(n)) upozorenja.push(`Obrazac očekuje iznos veći od nule za ${godina}.: ${naziv(n)}`);
  });
  if (p.kategorija === "srednji" || p.kategorija === "veliki") { if (objava) upozorenja.push("Izvještaj o novčanim tokovima i izvještaj o promjenama kapitala upišite u obrazac sami, na zasebne listove."); }
  if (u.standard === "MSFI") upozorenja.push("Uz MSFI u obrascu sami popunite izvještaj o ostaloj sveobuhvatnoj dobiti.");
  return { nedostaje: [...new Set(nedostaje)], upozorenja: [...new Set(upozorenja)] };
}
