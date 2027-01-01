import { ispisiDatum } from "./datum.ts";
import { type GodisnjiIzvjestaji, godisnjiIzvjestaji, POZICIJE } from "./izvjestaji.ts";
import { izlaz, SKUPINE, type Skupina, type Sredstvo } from "./imovina.ts";
import { ispisi, omjer } from "./iznos.ts";
import { type Centi, type Knjige, Prekrsaj } from "./knjige.ts";
import type { Postavke } from "./racuni.ts";

export const OBLICI_DRUSTVA = ["d.o.o.", "j.d.o.o.", "d.d.", "j.t.d.", "k.d."];
export const KATEGORIJE = { mikro: "Mikro poduzetnik", mali: "Mali poduzetnik", srednji: "Srednji poduzetnik", veliki: "Veliki poduzetnik" } as const;
export type Kategorija = keyof typeof KATEGORIJE;
const GRANICE: [Kategorija, Centi, Centi, number][] = [["mikro", 45_000_000, 90_000_000, 10], ["mali", 500_000_000, 1_000_000_000, 50], ["srednji", 2_500_000_000, 5_000_000_000, 250]];
const REVIZIJA = [250_000_000, 500_000_000, 25] as const;

export const STANJA_DRUSTVA = { redovno: "Redovno posluje", likvidacija: "U likvidaciji", stecaj: "U stečaju", skraceni: "Skraćeni postupak prestanka bez likvidacije" } as const;
export const DONOSI = { skupstina: "Skupština društva", glavna: "Glavna skupština", clan: "Jedini član društva" } as const;
export const SVRHE = { statistika: "Statistika", objava: "Javna objava", oboje: "Statistika i javna objava" } as const;
export type Svrha = keyof typeof SVRHE;
export const NAMJENE = {
  zakonske: { naziv: "Zakonske rezerve", za: "dobit" }, ostaleRezerve: { naziv: "Ostale rezerve", za: "dobit" }, preneseni: { naziv: "Pokriće prenesenog gubitka", za: "dobit" }, isplata: { naziv: "Isplata članovima društva", za: "dobit" }, zadrzana: { naziv: "Zadržana dobit", za: "dobit" },
  izDobiti: { naziv: "Pokriće iz zadržane dobiti", za: "gubitak" }, izRezervi: { naziv: "Pokriće iz rezervi", za: "gubitak" }, uplata: { naziv: "Uplata članova društva", za: "gubitak" }, prijenos: { naziv: "Prijenos gubitka u sljedeće razdoblje", za: "gubitak" },
} as const;
export type Namjena = keyof typeof NAMJENE;

export const SEKCIJE = {
  djelatnost: { naziv: "Opis djelatnosti", vrsta: "tekst", pitanje: "Čime se društvo bavi" },
  osnova: { naziv: "Osnova sastavljanja", vrsta: "tekst", pitanje: "Standardi i načela po kojima su izvještaji sastavljeni" },
  politike: { naziv: "Računovodstvene politike", vrsta: "tekst", pitanje: "Kako se vrednuju prihodi, imovina, potraživanja i obveze" },
  revalorizacija: { naziv: "Revalorizacija dugotrajne imovine", vrsta: "pitanje", pitanje: "Je li dugotrajna imovina revalorizirana?", nema: "Društvo nije revaloriziralo dugotrajnu imovinu." },
  fer: { naziv: "Imovina po fer vrijednosti", vrsta: "pitanje", pitanje: "Mjeri li se neka imovina po fer vrijednosti?", nema: "Društvo nema financijske instrumente ni drugu imovinu mjerenu po fer vrijednosti." },
  jamstva: { naziv: "Izvanbilančne obveze i jamstva", vrsta: "pitanje", pitanje: "Ima li društvo dana jamstva, mjenice, zadužnice ili druge obveze kojih nema u bilanci?", nema: "Društvo nema financijskih obveza, jamstava ni nepredviđenih izdataka koji nisu uključeni u bilancu." },
  zajmovi: { naziv: "Predujmovi i zajmovi članovima uprave i nadzora", vrsta: "pitanje", pitanje: "Jesu li članovima uprave ili nadzora dani predujmovi, zajmovi ili jamstva? Navedite iznose, kamatu i uvjete", nema: "Članovima uprave i nadzornog tijela nisu odobreni predujmovi ni zajmovi." },
  izuzetne: { naziv: "Izuzetni prihodi i rashodi", vrsta: "pitanje", pitanje: "Je li bilo prihoda ili rashoda izuzetne veličine ili pojave?", nema: "Nije bilo prihoda ni rashoda izuzetne veličine ili pojave." },
  dugovi: { naziv: "Dugovi dulji od pet godina i osigurani dugovi", vrsta: "pitanje", pitanje: "Ima li dugova koji dospijevaju nakon više od pet godina ili su osigurani, na primjer hipotekom? Navedite iznose i vrstu osiguranja", nema: "Društvo nema dugova koji dospijevaju nakon više od pet godina ni dugova osiguranih vrijednim osiguranjem." },
  kamate: { naziv: "Kapitalizirane kamate", vrsta: "pitanje", pitanje: "Jesu li kamate uključene u nabavnu vrijednost imovine?", nema: "Tijekom godine kamate nisu kapitalizirane." },
  matica: { naziv: "Konsolidirani izvještaji", vrsta: "pitanje", pitanje: "Uključuje li drugo društvo ovo društvo u svoje konsolidirane izvještaje? Navedite njegov naziv i sjedište", nema: "Društvo nije uključeno u konsolidirane financijske izvještaje drugog poduzetnika." },
  aranzmani: { naziv: "Aranžmani koji nisu u bilanci", vrsta: "pitanje", pitanje: "Postoje li ugovori ili dogovori koji nisu u bilanci, a bitni su za ocjenu položaja društva?", nema: "Društvo nema značajnih aranžmana koji nisu uključeni u bilancu." },
  dogadaji: { naziv: "Događaji nakon datuma bilance", vrsta: "pitanje", pitanje: "Je li se nakon kraja godine dogodilo nešto što bitno utječe na društvo?", nema: "Nakon datuma bilance nije bilo značajnih događaja koji nisu odraženi u izvještajima." },
  povezane: { naziv: "Transakcije s povezanim stranama", vrsta: "pitanje", pitanje: "Je li bilo poslova s članovima društva, upravom ili povezanim društvima izvan uobičajenih tržišnih uvjeta?", nema: "Nije bilo transakcija s povezanim stranama izvan uobičajenih tržišnih uvjeta." },
  vlastiti: { naziv: "Otkup vlastitih dionica i udjela", vrsta: "pitanje", pitanje: "Je li društvo stjecalo vlastite dionice ili udjele? Navedite razloge, broj, iznos i udio u kapitalu", nema: "Društvo tijekom godine nije stjecalo ni otpuštalo vlastite dionice ni udjele." },
  ostalo: { naziv: "Ostala objašnjenja", vrsta: "dodatno", pitanje: "Sve ostalo što čitatelju treba za razumijevanje izvještaja" },
} as const satisfies Record<string, { naziv: string; vrsta: "tekst" | "pitanje" | "dodatno"; pitanje: string; nema?: string }>;
export type Sekcija = keyof typeof SEKCIJE;
export const SVE_SEKCIJE = Object.keys(SEKCIJE) as Sekcija[];
const PITANJA = SVE_SEKCIJE.filter((s) => SEKCIJE[s].vrsta === "pitanje");
const PROTURJECNE: Sekcija[] = ["revalorizacija", "fer", "jamstva", "zajmovi", "vlastiti"];
const TRAJNE: Sekcija[] = ["djelatnost", "osnova", "politike"];

type Skupno = "izvjestaji" | "biljeske" | "odluke" | "neaktivnost" | "prilozi";
export const DOKUMENTI_RGFI = {
  bilanca: { naziv: "Bilanca", iz: "izvjestaji" }, rdg: { naziv: "Račun dobiti i gubitka", iz: "izvjestaji" }, biljeske: { naziv: "Bilješke uz financijske izvještaje", iz: "biljeske" },
  "odluka-gfi": { naziv: "Odluka o utvrđivanju financijskih izvještaja", iz: "odluke" }, "odluka-dobit": { naziv: "Odluka o upotrebi dobiti ili pokriću gubitka", iz: "odluke" }, neaktivnost: { naziv: "Izjava o neaktivnosti", iz: "neaktivnost" },
  "novcani-tok": { naziv: "Izvještaj o novčanim tokovima", iz: "prilozi" }, kapital: { naziv: "Izvještaj o promjenama kapitala", iz: "prilozi" }, godisnji: { naziv: "Godišnji izvještaj uprave", iz: "prilozi" }, revizija: { naziv: "Revizorski izvještaj", iz: "prilozi" },
  "gfi-pod": { naziv: "Obrazac GFI-POD s dodatnim podacima", iz: "prilozi" }, potvrda: { naziv: "Potvrda o predaji", iz: "prilozi", vise: true }, ostalo: { naziv: "Ostali dokumenti", iz: "prilozi", vise: true },
} as const satisfies Record<string, { naziv: string; iz: Skupno; vise?: boolean }>;
export type VrstaRgfi = keyof typeof DOKUMENTI_RGFI;
export const SVE_VRSTE = Object.keys(DOKUMENTI_RGFI) as VrstaRgfi[];
export const slazeAldo = (v: VrstaRgfi): boolean => DOKUMENTI_RGFI[v].iz !== "prilozi";
export const smijeVise = (v: VrstaRgfi): boolean => "vise" in DOKUMENTI_RGFI[v];

export interface UnosRgfi {
  drustvo: { pravniOblik?: string; drzava?: string; mb?: string; mbs?: string; sud?: string; stanje: keyof typeof STANJA_DRUSTVA };
  zastupnik?: string;
  sastavljeno?: string;
  zaposlenih: number | null;
  zaposlenihPrije: number | null;
  kategorija: Kategorija | null;
  revizija: boolean;
  neaktivan: boolean;
  rasclamba: boolean;
  biljeske: Partial<Record<Sekcija, string>>;
  nema: Sekcija[];
  odluka: { datum?: string; donosi: keyof typeof DONOSI; potpisuje?: string; prijedlog: boolean; raspodjela: { namjena: Namjena; iznos: Centi }[] };
}

export interface DokumentRgfi { id: string; godina: number; vrsta: VrstaRgfi; dokumentId: string; naziv: string; otisak: string | null; potpisao: string | null; dodao: string; kada: string }
export interface NovaPredaja { godina: number; svrha: Svrha; datum: string; oznaka?: string; stanje: { aktiva: Centi | null; rezultat: Centi | null; dokumenti: { vrsta: VrstaRgfi; dokumentId: string; naziv: string }[] } }
export interface PredajaRgfi extends NovaPredaja { id: string; upisao: string; kada: string }

export interface Pokazatelji { aktiva: Centi; netoprihod: Centi; radnika: number | null }
export interface PregledRgfi {
  godina: number;
  zavrsena: boolean;
  uKnjigama: boolean;
  spremljeno: boolean;
  unos: UnosRgfi;
  lani: Pick<UnosRgfi, "biljeske" | "nema"> | null;
  prijedlozi: Partial<Record<Sekcija, string>>;
  naznake: { sekcija: Sekcija; pozicija: string; iznos: Centi }[];
  kategorija: Kategorija;
  izracunata: Kategorija;
  pokazatelji: { tekuca: Pokazatelji; prethodna: Pokazatelji };
  revizija: boolean;
  aktiva: Centi;
  rezultat: Centi;
  rokovi: { statistika: string; objava: string };
  potrebno: VrstaRgfi[];
  nedostaje: { uz: Skupno; poruka: string }[];
  upozorenja: string[];
}

const v = (x: Record<string, Centi>, ...id: string[]) => id.reduce((a, i) => a + (x[i] ?? 0), 0);
const naziv = (id: string) => POZICIJE.find((p) => p.id === id)!.naziv;
const drugaca = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
export const rokoviRgfi = (godina: number) => ({ statistika: `${godina + 1}-04-30`, objava: `${godina + 1}-06-30` });

export function kategorija(p: Pokazatelji): Kategorija {
  return GRANICE.find(([, a, n, r]) => Number(p.aktiva > a) + Number(p.netoprihod > n) + Number((p.radnika ?? 0) > r) <= 1)?.[0] ?? "veliki";
}
const zaReviziju = (p: Pokazatelji) => Number(p.aktiva > REVIZIJA[0]) + Number(p.netoprihod > REVIZIJA[1]) + Number((p.radnika ?? 0) > REVIZIJA[2]) > 1;

async function izPlaca(knjige: Knjige, godina: number): Promise<number | null> {
  const poMjesecu = new Map<string, Set<string>>();
  for (const p of await knjige.place()) if (p.redovi && !p.storniran && p.mjesec.startsWith(`${godina}`)) for (const r of p.redovi) (poMjesecu.get(p.mjesec) ?? poMjesecu.set(p.mjesec, new Set()).get(p.mjesec)!).add(r.radnikId);
  return poMjesecu.size ? Math.round([...poMjesecu.values()].reduce((a, s) => a + s.size, 0) / 12) : null;
}

async function pocetni(knjige: Knjige, godina: number, p: Postavke | null, lani: UnosRgfi | null): Promise<UnosRgfi> {
  const oblik = /\bj\.?\s?d\.?\s?o\.?\s?o\b/i.test(p?.naziv ?? "") ? "j.d.o.o." : /\bd\.?\s?o\.?\s?o\b/i.test(p?.naziv ?? "") ? "d.o.o." : /\bd\.\s?d\b/i.test(p?.naziv ?? "") ? "d.d." : undefined;
  return {
    drustvo: lani?.drustvo ?? { pravniOblik: oblik, drzava: "Hrvatska", stanje: "redovno" }, zastupnik: lani?.zastupnik,
    zaposlenih: await izPlaca(knjige, godina), zaposlenihPrije: lani?.zaposlenih ?? await izPlaca(knjige, godina - 1),
    kategorija: null, revizija: false, neaktivan: false, rasclamba: lani?.rasclamba ?? false,
    biljeske: Object.fromEntries(TRAJNE.flatMap((s) => (lani?.biljeske[s] ? [[s, lani.biljeske[s]]] : []))), nema: [],
    odluka: { donosi: lani?.odluka.donosi ?? (oblik === "d.d." ? "glavna" : "skupstina"), potpisuje: lani?.odluka.potpisuje, prijedlog: false, raspodjela: [] },
  };
}

function prijedlozi(g: GodisnjiIzvjestaji, k: Kategorija, u: UnosRgfi, imovina: RedImovine[]): Partial<Record<Sekcija, string>> {
  const ima = (...id: string[]) => id.some((i) => g.tekuca[i] || g.prethodna[i]), stope = [...new Set(imovina.flatMap((r) => r.stope))].sort((a, b) => a - b).map((s) => `${ispisi(s).replace(/,00$/, "")} %`);
  const politike = [
    "Prihodi se priznaju kad su roba isporučena ili usluga obavljena, u iznosu naknade umanjenom za popuste i porez na dodanu vrijednost.",
    ...(ima("aktiva:B.I", "aktiva:B.II") ? [`Dugotrajna nematerijalna i materijalna imovina iskazuje se po nabavnoj vrijednosti umanjenoj za ispravak vrijednosti. Amortizira se linearnom metodom od prvog dana mjeseca nakon početka uporabe${stope.length ? `, po ${stope.length > 1 ? "godišnjim stopama" : "godišnjoj stopi od"} ${stope.join(", ")}` : ""}.`] : []),
    ...(ima("aktiva:C.I") ? ["Zalihe se iskazuju po trošku nabave ili neto utrživoj vrijednosti, ovisno o tome što je niže. Utrošak se obračunava po prosječnoj ponderiranoj cijeni."] : []),
    ...(ima("aktiva:C.II", "aktiva:B.IV") ? ["Potraživanja se iskazuju u nominalnom iznosu umanjenom za vrijednosna usklađenja zbog nenaplativosti."] : []),
    ...(ima("aktiva:C.IV") ? ["Novac obuhvaća stanja na računima u banci i u blagajni."] : []),
    ...(ima("pasiva:A") ? ["Kapital se sastoji od temeljnog kapitala, rezervi, zadržane dobiti ili prenesenog gubitka i rezultata godine."] : []),
    ...(ima("pasiva:C", "pasiva:D") ? ["Obveze se iskazuju u nominalnom iznosu. Zajmovi se iskazuju u iznosu neotplaćene glavnice, a kamate se priznaju kao rashod razdoblja u kojem su nastale."] : []),
    "Porez na dobit obračunava se prema važećim poreznim propisima, na osnovicu koja je utvrđena povećanjima i smanjenjima računovodstvenog rezultata.",
  ];
  return {
    ...(k !== "veliki" && { osnova: `Financijski izvještaji sastavljeni su u skladu sa Zakonom o računovodstvu i Hrvatskim standardima financijskog izvještavanja. Primijenjeno je načelo povijesnog troška${u.drustvo.stanje === "redovno" ? " i pretpostavka vremenske neograničenosti poslovanja" : ""}. Iznosi su iskazani u eurima, a poslovna godina jednaka je kalendarskoj.` }),
    politike: politike.join("\n"),
  };
}

function naznake(g: GodisnjiIzvjestaji): PregledRgfi["naznake"] {
  const GRUPA = ["aktiva:B.III.1", "aktiva:B.III.2", "aktiva:B.III.3", "aktiva:C.II.1", "aktiva:C.III.1", "aktiva:C.III.3", "pasiva:C.1", "pasiva:C.2", "pasiva:D.1", "pasiva:D.2", "rdg:I.1"];
  const popis: [Sekcija, string[]][] = [["revalorizacija", ["pasiva:A.IV"]], ["fer", ["pasiva:A.V", "rdg:III.9", "rdg:IV.5"]], ["jamstva", ["aktiva:F", "pasiva:G"]], ["zajmovi", ["aktiva:C.II.4"]], ["dugovi", ["pasiva:C"]], ["povezane", [...GRUPA, "aktiva:C.II.4"]], ["vlastiti", ["pasiva:A.III.3"]]];
  return popis.flatMap(([sekcija, id]) => id.filter((i) => g.tekuca[i]).map((i) => ({ sekcija, pozicija: naziv(i), iznos: g.tekuca[i]! })));
}

export function potrebno(u: UnosRgfi, k: Kategorija, revizija: boolean): VrstaRgfi[] {
  if (u.neaktivan) return ["neaktivnost"];
  const bezOdluka = u.drustvo.stanje === "likvidacija" || u.drustvo.stanje === "stecaj";
  return ["bilanca", "rdg", "biljeske", ...(bezOdluka ? [] : ["odluka-gfi", "odluka-dobit"] as const), ...(k === "srednji" || k === "veliki" ? ["novcani-tok", "kapital", "godisnji"] as const : []), ...(revizija ? ["revizija"] as const : [])];
}

export async function podaciZaRgfi(knjige: Knjige, godina: number, danas: string) {
  const g = await godisnjiIzvjestaji(knjige, godina, danas), postavke = await knjige.postavke(), lani = await knjige.unosRgfi(godina - 1), spremljen = await knjige.unosRgfi(godina);
  const unos = spremljen ?? await pocetni(knjige, godina, postavke, lani), imovina = dugotrajna(await knjige.sredstva(), godina);
  return { g, postavke, lani, unos, spremljeno: !!spremljen, imovina };
}

export async function pregledRgfi(knjige: Knjige, godina: number, danas: string): Promise<PregledRgfi> {
  return slozi(await podaciZaRgfi(knjige, godina, danas), godina, danas, new Set((await knjige.dokumentiRgfi()).filter((d) => d.godina === godina).map((d) => d.vrsta)));
}

export function slozi({ g, postavke, lani, unos: u, spremljeno, imovina }: Awaited<ReturnType<typeof podaciZaRgfi>>, godina: number, danas: string, prilozeno: Set<VrstaRgfi>): PregledRgfi {
  const pokazatelji = {
    tekuca: { aktiva: v(g.tekuca, "aktiva:E"), netoprihod: v(g.tekuca, "rdg:I.1", "rdg:I.2"), radnika: u.zaposlenih },
    prethodna: { aktiva: v(g.prethodna, "aktiva:E"), netoprihod: v(g.prethodna, "rdg:I.1", "rdg:I.2"), radnika: u.zaposlenihPrije },
  };
  const uKnjigama = g.konta.length > 0 || g.nerasporedeno.length > 0, zavrsena = danas > `${godina}-12-31`, imaPrethodnu = !!(pokazatelji.prethodna.aktiva || g.prethodna["rdg:IX"] || g.prethodna["rdg:X"]);
  const mjerodavni = imaPrethodnu ? pokazatelji.prethodna : pokazatelji.tekuca, izracunata = kategorija(mjerodavni), k = u.kategorija ?? izracunata, obvezna = k === "srednji" || k === "veliki" || zaReviziju(mjerodavni), revizija = obvezna || u.revizija;
  const rezultat = v(g.tekuca, "rdg:XIII"), nedostaje: PregledRgfi["nedostaje"] = [], upozorenja: string[] = [], treba = potrebno(u, k, revizija), znakovi = naznake(g);
  const arhiva = !uKnjigama && !u.neaktivan;

  if (!arhiva) {
    if (!postavke) nedostaje.push({ uz: "izvjestaji", poruka: "Ispunite podatke tvrtke" });
    if (u.neaktivan) {
      if (!zavrsena) nedostaje.push({ uz: "neaktivnost", poruka: "Godina još traje" });
      if (uKnjigama) nedostaje.push({ uz: "neaktivnost", poruka: "Izjava o neaktivnosti vrijedi samo bez poslovnih događaja, imovine i obveza, a u knjigama ih ima" });
      if (!u.zastupnik) nedostaje.push({ uz: "neaktivnost", poruka: "Upišite tko zastupa društvo" });
    } else {
      for (const poruka of g.upozorenja) nedostaje.push({ uz: "izvjestaji", poruka: poruka.replace(/\.$/, "") });
      if (!spremljeno) nedostaje.push({ uz: "biljeske", poruka: "Podaci za bilješke još nisu pregledani i spremljeni" });
      if (!u.drustvo.pravniOblik) nedostaje.push({ uz: "biljeske", poruka: "Upišite pravni oblik društva" });
      if (!u.drustvo.mb) nedostaje.push({ uz: "biljeske", poruka: "Upišite matični broj društva" });
      if (u.zaposlenih === null || u.zaposlenihPrije === null) nedostaje.push({ uz: "biljeske", poruka: "Upišite prosječan broj radnika za obje godine" });
      if (!u.zastupnik) nedostaje.push({ uz: "biljeske", poruka: "Upišite tko zastupa društvo" });
      if (!u.sastavljeno) nedostaje.push({ uz: "biljeske", poruka: "Upišite datum sastavljanja" });
      for (const s of SVE_SEKCIJE) if (!u.biljeske[s] && !u.nema.includes(s) && SEKCIJE[s].vrsta !== "dodatno") nedostaje.push({ uz: "biljeske", poruka: `Bilješka bez odgovora: ${SEKCIJE[s].naziv}` });
      if (treba.includes("odluka-gfi")) {
        const o = u.odluka, zbroj = o.raspodjela.reduce((a, r) => a + r.iznos, 0);
        if (!o.datum) nedostaje.push({ uz: "odluke", poruka: "Upišite datum odluka" });
        if (!o.potpisuje) nedostaje.push({ uz: "odluke", poruka: "Upišite tko potpisuje odluke" });
        if (rezultat && zbroj !== Math.abs(rezultat)) nedostaje.push({ uz: "odluke", poruka: rezultat > 0 ? `Raspodijelite cijelu dobit, ostaje ${ispisi(rezultat - zbroj)}` : `Odredite pokriće cijelog gubitka, ostaje ${ispisi(-rezultat - zbroj)}` });
        if (o.raspodjela.some((r) => NAMJENE[r.namjena].za !== (rezultat < 0 ? "gubitak" : "dobit"))) nedostaje.push({ uz: "odluke", poruka: "Raspodjela ne odgovara rezultatu godine" });
        const na = (n: Namjena) => o.raspodjela.filter((r) => r.namjena === n).reduce((a, r) => a + r.iznos, 0), gubitak = v(g.tekuca, "pasiva:A.VI.2");
        if (gubitak && na("isplata") && na("preneseni") < gubitak) upozorenja.push(`Dobit se isplaćuje, a preneseni gubitak od ${ispisi(gubitak)} nije pokriven. Provjerite smije li se isplatiti.`);
        const cetvrtina = omjer(Math.max(rezultat - gubitak, 0), 1, 4);
        if (u.drustvo.pravniOblik === "j.d.o.o." && o.raspodjela.length && na("zakonske") < cetvrtina) upozorenja.push(`Jednostavno društvo mora četvrtinu dobiti unijeti u zakonske rezerve, ovdje ${ispisi(cetvrtina)}.`);
        if (o.datum && o.datum <= `${godina}-12-31`) nedostaje.push({ uz: "odluke", poruka: "Datum odluka mora biti nakon kraja godine" });
      }
      for (const s of PROTURJECNE) if (u.nema.includes(s)) for (const z of znakovi.filter((x) => x.sekcija === s)) upozorenja.push(`Uz bilješku ${SEKCIJE[s].naziv} piše da toga nema, a na poziciji ${z.pozicija} je ${ispisi(z.iznos)}. Provjerite.`);
      const razlika = imovina.reduce((a, r) => a + r.neto, 0) - v(g.tekuca, "aktiva:B.I", "aktiva:B.II");
      if (razlika) upozorenja.push(`Popis dugotrajne imovine razlikuje se od bilance za ${ispisi(Math.abs(razlika))}. Provjerite je li sva imovina u popisu i je li amortizacija proknjižena.`);
      if (!imaPrethodnu) upozorenja.push("Za prethodnu godinu nema podataka u knjigama, pa je kategorija određena prema tekućoj. Provjerite je, osobito ako društvo nije novo.");
      if (k !== izracunata) upozorenja.push(`Odabrana je kategorija ${drugaca(KATEGORIJE[k])}, a prema pokazateljima je ${drugaca(KATEGORIJE[izracunata])}.`);
      for (const d of treba) if (!slazeAldo(d) && !prilozeno.has(d)) nedostaje.push({ uz: "prilozi", poruka: `Priložite dokument: ${DOKUMENTI_RGFI[d].naziv}` });
      if (u.odluka.prijedlog) upozorenja.push("Predaje se prijedlog odluka. Čim ih skupština donese, predajte i donesene odluke.");
    }
  }
  return {
    godina, zavrsena, uKnjigama, spremljeno, unos: u, lani: lani && { biljeske: lani.biljeske, nema: lani.nema }, prijedlozi: arhiva ? {} : prijedlozi(g, k, u, imovina), naznake: znakovi, kategorija: k, izracunata, pokazatelji, revizija,
    aktiva: pokazatelji.tekuca.aktiva, rezultat, rokovi: rokoviRgfi(godina), potrebno: arhiva ? [] : treba, nedostaje, upozorenja,
  };
}

export const gotov = (p: Pick<PregledRgfi, "nedostaje" | "uKnjigama" | "unos">, d: VrstaRgfi): boolean => {
  const ulazi: Skupno[] = DOKUMENTI_RGFI[d].iz === "neaktivnost" ? ["neaktivnost", "izvjestaji"] : ["izvjestaji", DOKUMENTI_RGFI[d].iz];
  return slazeAldo(d) && (p.uKnjigama || p.unos.neaktivan) && !p.nedostaje.some((n) => ulazi.includes(n.uz));
};

export function provjeriUnos(u: UnosRgfi, godina: number): void {
  const oba = u.nema.find((s) => u.biljeske[s]);
  if (oba) throw new Prekrsaj("KN004", `Uz bilješku ${SEKCIJE[oba].naziv} upisan je tekst i označeno da toga nema`);
  if (u.nema.some((s) => SEKCIJE[s].vrsta !== "pitanje")) throw new Prekrsaj("KN004", "Taj dio bilješki mora imati tekst");
  if (new Set(u.odluka.raspodjela.map((r) => r.namjena)).size !== u.odluka.raspodjela.length) throw new Prekrsaj("KN004", "Ista namjena upisana je dvaput");
  if (u.sastavljeno && u.sastavljeno <= `${godina}-12-31`) throw new Prekrsaj("KN004", "Datum sastavljanja mora biti nakon kraja godine");
}

export interface RedImovine { skupina: Skupina; stope: number[]; nabavnaPrije: Centi; povecanje: Centi; smanjenje: Centi; nabavna: Centi; ispravakPrije: Centi; amortizacija: Centi; ispravakIzlaza: Centi; ispravak: Centi; neto: Centi }

export function dugotrajna(sredstva: Sredstvo[], godina: number): RedImovine[] {
  const od = `${godina}-01-01`, do_ = `${godina}-12-31`, popis = new Map<Skupina, RedImovine>();
  for (const s of sredstva) {
    const x = izlaz(s);
    if (!s.potvrdeno || s.datumNabave > do_ || (x && x.datum < od)) continue;
    const r = popis.get(s.skupina) ?? { skupina: s.skupina, stope: [], nabavnaPrije: 0, povecanje: 0, smanjenje: 0, nabavna: 0, ispravakPrije: 0, amortizacija: 0, ispravakIzlaza: 0, ispravak: 0, neto: 0 };
    popis.set(s.skupina, r);
    if (s.godisnjaStopa && !r.stope.includes(s.godisnjaStopa)) r.stope.push(s.godisnjaStopa);
    const staro = s.datumNabave < od, otisao = !!x && x.datum <= do_, prije = (staro ? s.ranijeOtpisano ?? 0 : 0) + s.knjizenja.reduce((a, k) => a + (k.datum < od ? k.iznos : 0), 0);
    const uGodini = (staro ? 0 : s.ranijeOtpisano ?? 0) + s.knjizenja.reduce((a, k) => a + (k.datum >= od && k.datum <= do_ ? k.iznos : 0), 0);
    r[staro ? "nabavnaPrije" : "povecanje"] += s.nabavna; r.ispravakPrije += prije; r.amortizacija += uGodini;
    if (otisao) { r.smanjenje += s.nabavna; r.ispravakIzlaza += prije + uGodini; } else { r.nabavna += s.nabavna; r.ispravak += prije + uGodini; r.neto += s.nabavna - prije - uGodini; }
  }
  return [...popis.values()].sort((a, b) => Object.keys(SKUPINE).indexOf(a.skupina) - Object.keys(SKUPINE).indexOf(b.skupina));
}

export interface Odjeljak { naslov: string; odlomci: string[]; tablica?: { sirine: number[]; zaglavlje: string[]; redovi: string[][]; tekst: number[]; zbroj?: boolean } }
const DOPUNITE = (sto: string) => `[Dopunite: ${sto}]`;

export function odjeljciBiljeski(d: Awaited<ReturnType<typeof podaciZaRgfi>>, p: PregledRgfi): Odjeljak[] {
  const { unos: u, postavke: t, imovina, g } = d, o = u.drustvo, godina = p.godina, broj = (n: number | null) => (n === null ? DOPUNITE("broj radnika") : String(n));
  const tekst = (s: Sekcija) => (u.biljeske[s]?.split("\n") ?? (u.nema.includes(s) && "nema" in SEKCIJE[s] ? [(SEKCIJE[s] as { nema: string }).nema] : p.prijedlozi[s]?.split("\n") ?? [DOPUNITE(drugaca(SEKCIJE[s].naziv))])).filter((x) => x.trim());
  const c = (x: Centi) => ispisi(x), dio = (s: Sekcija): Odjeljak => ({ naslov: SEKCIJE[s].naziv, odlomci: tekst(s) });
  const opci = [
    ["Naziv", t?.naziv ?? DOPUNITE("naziv")], ["Sjedište", t ? `${t.adresa}, ${t.postanskiBroj} ${t.mjesto}` : DOPUNITE("sjedište")], ["Pravni oblik", o.pravniOblik ?? DOPUNITE("pravni oblik")], ["Država osnivanja", o.drzava ?? DOPUNITE("država")],
    ["Matični broj", o.mb ?? DOPUNITE("matični broj")], ...(o.mbs ? [["Matični broj subjekta (MBS)", o.sud ? `${o.mbs}, ${o.sud}` : o.mbs]] : []), ["OIB", t?.oib ?? DOPUNITE("OIB")], ["Osoba ovlaštena za zastupanje", u.zastupnik ?? DOPUNITE("zastupnik")],
    ["Likvidacija", o.stanje === "likvidacija" ? "Društvo je u likvidaciji" : "Društvo nije u likvidaciji"], ["Stečaj", o.stanje === "stecaj" ? "Društvo je u stečaju" : "Društvo nije u stečaju"], ["Skraćeni postupak prestanka bez likvidacije", o.stanje === "skraceni" ? "Postupak je u tijeku" : "Nije u tijeku"],
  ] as string[][];
  const konta = POZICIJE.flatMap((z) => g.konta.filter((k) => k.pozicija === z.id).map((k) => [`${z.dio === "rdg" ? "RDG" : z.dio === "aktiva" ? "Aktiva" : "Pasiva"} ${z.id.split(":")[1]}`, k.naziv, c(k.iznos)]));
  const zbroj = (kljuc: Exclude<keyof RedImovine, "skupina" | "stope">) => imovina.reduce((a, r) => a + r[kljuc], 0), redImovine = (ime: string, kljuc: Exclude<keyof RedImovine, "skupina" | "stope">) => [ime, ...imovina.map((r) => c(r[kljuc])), c(zbroj(kljuc))];
  return [
    { naslov: "Opći podaci o društvu", odlomci: tekst("djelatnost"), tablica: { sirine: [190, 325], zaglavlje: [], redovi: opci, tekst: [0, 1] } },
    dio("osnova"),
    {
      naslov: "Razvrstavanje poduzetnika", odlomci: [`Društvo je za ${godina}. razvrstano kao ${drugaca(KATEGORIJE[p.kategorija])}, prema pokazateljima iz Zakona o računovodstvu.`],
      tablica: { sirine: [265, 125, 125], zaglavlje: ["Pokazatelj", `${godina - 1}.`, `${godina}.`], redovi: [
        ["Ukupna aktiva, EUR", c(p.pokazatelji.prethodna.aktiva), c(p.pokazatelji.tekuca.aktiva)], ["Netoprihod, EUR", c(p.pokazatelji.prethodna.netoprihod), c(p.pokazatelji.tekuca.netoprihod)], ["Prosječan broj radnika", broj(u.zaposlenihPrije), broj(u.zaposlenih)]], tekst: [0] },
    },
    dio("politike"),
    ...(imovina.length ? [{
      naslov: "Dugotrajna nematerijalna i materijalna imovina", odlomci: ["Kretanje nabavne vrijednosti i ispravka vrijednosti tijekom godine, u eurima:"],
      tablica: { sirine: [139, ...Array(imovina.length + 1).fill(376 / (imovina.length + 1))], zaglavlje: ["", ...imovina.map((r) => SKUPINE[r.skupina].naziv), "Ukupno"], redovi: [
        redImovine(`Nabavna vrijednost 1.1.${godina}.`, "nabavnaPrije"), redImovine("Povećanja", "povecanje"), redImovine("Smanjenja", "smanjenje"), redImovine(`Nabavna vrijednost 31.12.${godina}.`, "nabavna"),
        redImovine(`Ispravak vrijednosti 1.1.${godina}.`, "ispravakPrije"), redImovine("Amortizacija", "amortizacija"), redImovine("Ispravak otuđene imovine", "ispravakIzlaza"), redImovine(`Ispravak vrijednosti 31.12.${godina}.`, "ispravak"), redImovine(`Neto vrijednost 31.12.${godina}.`, "neto")], tekst: [0], zbroj: true },
    }] : []),
    ...PITANJA.map(dio),
    { naslov: "Prosječan broj zaposlenih", odlomci: [`Prosječan broj zaposlenih tijekom ${godina}. bio je ${broj(u.zaposlenih)}, a tijekom ${godina - 1}. ${broj(u.zaposlenihPrije)}.`] },
    ...(u.rasclamba && konta.length ? [{ naslov: "Raščlamba pozicija", odlomci: [`Iznosi od kojih se sastoje pozicije bilance i računa dobiti i gubitka za ${godina}., u eurima:`], tablica: { sirine: [95, 320, 100], zaglavlje: ["Pozicija", "Opis", "Iznos"], redovi: konta, tekst: [0, 1] } }] : []),
    ...(u.biljeske.ostalo ? [dio("ostalo")] : []),
  ];
}

export interface Odluka { naslov: string; podnaslov: string; uvod: string; tocke: string[]; datum?: string; potpis: string; ime?: string }
const uloga = { skupstina: "Predsjednik skupštine", glavna: "Predsjednik glavne skupštine", clan: "Jedini član društva" } as const;

export function odluka(vrsta: "odluka-gfi" | "odluka-dobit" | "neaktivnost", { unos: u, postavke: t, g }: Awaited<ReturnType<typeof podaciZaRgfi>>, p: PregledRgfi): Odluka {
  const godina = p.godina, dan = (d: string) => `${ispisiDatum(d)}.`, o = u.odluka, naziv = t?.naziv ?? DOPUNITE("naziv društva"), eur = (c: Centi) => `${ispisi(c)} EUR`;
  if (vrsta === "neaktivnost") return {
    naslov: "IZJAVA O NEAKTIVNOSTI", podnaslov: `za ${godina}. godinu`, uvod: `Osoba ovlaštena za zastupanje društva ${naziv}, OIB ${t?.oib ?? DOPUNITE("OIB")}, izjavljuje:`,
    tocke: [`Društvo tijekom ${godina}. nije imalo poslovnih događaja.`, `Društvo na dan 31.12.${godina}. u poslovnim knjigama nema podataka o imovini i obvezama.`], datum: u.sastavljeno, potpis: "Osoba ovlaštena za zastupanje", ime: u.zastupnik,
  };
  const donosi = { skupstina: "skupština", glavna: "glavna skupština", clan: "jedini član" }[o.donosi], drustvo = `društva ${naziv}, OIB ${t?.oib ?? DOPUNITE("OIB")}`, temelj = "Na temelju Zakona o trgovačkim društvima i Zakona o računovodstvu";
  const uvod = o.prijedlog ? `${temelj}, uprava ${drustvo}, predlaže da ${donosi} društva donese sljedeću` : `${temelj}, ${donosi} ${drustvo}, ${o.donosi === "clan" ? "donio" : "donijela"} je dana ${o.datum ? dan(o.datum) : DOPUNITE("datum")} sljedeću`;
  const prijedlog = o.prijedlog ? "PRIJEDLOG " : "", kraj = { datum: o.datum, potpis: o.prijedlog ? "Osoba ovlaštena za zastupanje" : uloga[o.donosi], ime: o.prijedlog ? u.zastupnik ?? o.potpisuje : o.potpisuje };
  const izvod = p.rezultat > 0 ? `dobit od ${eur(p.rezultat)}` : p.rezultat < 0 ? `gubitak od ${eur(-p.rezultat)}` : "rezultat jednak nuli", novcani = p.potrebno.includes("novcani-tok");
  const potpisano = o.prijedlog ? "ODLUKE" : "ODLUKU";
  if (vrsta === "odluka-gfi") return {
    naslov: `${prijedlog}${potpisano}`, podnaslov: `o utvrđivanju godišnjih financijskih izvještaja za ${godina}. godinu`, uvod,
    tocke: [
      `Utvrđuju se godišnji financijski izvještaji društva za ${godina}. godinu: bilanca, račun dobiti i gubitka${novcani ? ", izvještaj o novčanim tokovima, izvještaj o promjenama kapitala" : ""} i bilješke uz financijske izvještaje.`,
      `Bilanca na dan 31.12.${godina}. iskazuje ukupnu aktivu i pasivu od ${eur(p.aktiva)}, a kapital i rezerve od ${eur(v(g.tekuca, "pasiva:A"))}.`,
      `Račun dobiti i gubitka za ${godina}. iskazuje ${izvod}.`,
    ], ...kraj,
  };
  const gubitak = v(g.tekuca, "pasiva:A.VI.2"), stavke = o.raspodjela.map((r) => `${drugaca(NAMJENE[r.namjena].naziv)}: ${eur(r.iznos)}`);
  return {
    naslov: `${prijedlog}${potpisano}`, podnaslov: p.rezultat < 0 ? `o pokriću gubitka za ${godina}. godinu` : `o upotrebi dobiti za ${godina}. godinu`, uvod,
    tocke: !p.rezultat ? [`Društvo je u ${godina}. ostvarilo rezultat jednak nuli, pa nema dobiti za raspodjelu ni gubitka za pokriće.`] : [
      `Društvo je u ${godina}. nakon oporezivanja ostvarilo ${izvod}.`,
      `${p.rezultat > 0 ? "Dobit se raspoređuje" : "Gubitak se rješava"} ovako:\n${(stavke.length ? stavke : [DOPUNITE("raspodjela")]).map((s) => `– ${s}`).join("\n")}`,
      ...(p.rezultat > 0 ? [gubitak ? `Preneseni gubitak iz ranijih godina prema bilanci iznosi ${eur(gubitak)}.` : "Prema bilanci društvo nema prenesenog gubitka iz ranijih godina."] : []),
    ], ...kraj,
  };
}
export const nazivOdluke = (d: VrstaRgfi, rezultat: Centi): string => (d === "odluka-dobit" ? (rezultat < 0 ? "Odluka o pokriću gubitka" : "Odluka o upotrebi dobiti") : DOKUMENTI_RGFI[d].naziv);

export interface GodinaRgfi {
  godina: number;
  zavrsena: boolean;
  uKnjigama: boolean;
  statistika: string | null;
  objava: string | null;
  dokumenata: number;
  rokovi: { statistika: string; objava: string };
  neaktivan: boolean;
}

export async function popisRgfi(knjige: Knjige, danas: string): Promise<GodinaRgfi[]> {
  const dokumenti = await knjige.dokumentiRgfi(), predaje = await knjige.predajeRgfi(), unosi = await knjige.godineRgfi(), { prviDatum } = await knjige.stanje(), ova = Number(danas.slice(0, 4)), prva = prviDatum ? Number(prviDatum.slice(0, 4)) : ova - 1;
  const godine = new Set([...dokumenti.map((d) => d.godina), ...predaje.map((p) => p.godina), ...unosi]);
  for (let g = Math.min(prva, ova - 1); g <= ova; g++) godine.add(g);
  return Promise.all([...godine].sort((a, b) => b - a).map(async (godina) => {
    const zadnja = (s: Svrha) => predaje.filter((p) => p.godina === godina && (p.svrha === s || p.svrha === "oboje")).map((p) => p.datum).sort().at(-1) ?? null;
    return { godina, zavrsena: danas > `${godina}-12-31`, uKnjigama: !!prviDatum && godina >= prva, statistika: zadnja("statistika"), objava: zadnja("objava"), dokumenata: dokumenti.filter((d) => d.godina === godina).length, rokovi: rokoviRgfi(godina), neaktivan: (await knjige.unosRgfi(godina))?.neaktivan ?? false };
  }));
}

export function provjeriPredaju(p: Pick<NovaPredaja, "godina" | "datum">, danas: string): void {
  if (p.datum > danas) throw new Prekrsaj("KN004", "Datum predaje ne može biti u budućnosti");
  if (p.datum <= `${p.godina}-12-31`) throw new Prekrsaj("KN004", "Izvještaji se predaju nakon kraja godine");
}
