import type { Centi, Knjige, RedBilance } from "./knjige.ts";
import { Prekrsaj } from "./knjige.ts";

export type Dio = "aktiva" | "pasiva" | "rdg";
export interface Pozicija { id: string; dio: Dio; oznaka: string; naziv: string; razina: number; zbroj: boolean }

const AKTIVA = `
A|POTRAŽIVANJA ZA UPISANI A NEUPLAĆENI KAPITAL
B|DUGOTRAJNA IMOVINA
I|NEMATERIJALNA IMOVINA
1.|Izdaci za razvoj
2.|Koncesije, patenti, licencije, robne i uslužne marke, softver i ostala prava
3.|Goodwill
4.|Predujmovi za nabavu nematerijalne imovine
5.|Nematerijalna imovina u pripremi
6.|Ostala nematerijalna imovina
II|MATERIJALNA IMOVINA
1.|Zemljište
2.|Građevinski objekti
3.|Postrojenja i oprema
4.|Alati, pogonski inventar i transportna imovina
5.|Biološka imovina
6.|Predujmovi za materijalnu imovinu
7.|Materijalna imovina u pripremi
8.|Ostala materijalna imovina
9.|Ulaganja u nekretnine
III|DUGOTRAJNA FINANCIJSKA IMOVINA
1.|Ulaganja u udjele (dionice) poduzetnika unutar grupe
2.|Ulaganja u ostale vrijednosne papire poduzetnika unutar grupe
3.|Dani zajmovi, depoziti i slično poduzetnicima unutar grupe
4.|Ulaganja u udjele (dionice) društava povezanih sudjelujućim interesom
5.|Ulaganja u ostale vrijednosne papire društava povezanih sudjelujućim interesom
6.|Dani zajmovi, depoziti i slično društvima povezanim sudjelujućim interesom
7.|Ulaganja u vrijednosne papire
8.|Dani zajmovi, depoziti i slično
9.|Ostala ulaganja koja se obračunavaju metodom udjela
10.|Ostala dugotrajna financijska imovina
IV|POTRAŽIVANJA
1.|Potraživanja od poduzetnika unutar grupe
2.|Potraživanja od društava povezanih sudjelujućim interesom
3.|Potraživanja od kupaca
4.|Ostala potraživanja
V|ODGOĐENA POREZNA IMOVINA
C|KRATKOTRAJNA IMOVINA
I|ZALIHE
1.|Sirovine i materijal
2.|Proizvodnja u tijeku
3.|Gotovi proizvodi
4.|Trgovačka roba
5.|Predujmovi za zalihe
6.|Dugotrajna imovina namijenjena prodaji
7.|Biološka imovina
II|POTRAŽIVANJA
1.|Potraživanja od poduzetnika unutar grupe
2.|Potraživanja od društava povezanih sudjelujućim interesom
3.|Potraživanja od kupaca
4.|Potraživanja od zaposlenika i članova poduzetnika
5.|Potraživanja od države i drugih institucija
6.|Ostala potraživanja
III|KRATKOTRAJNA FINANCIJSKA IMOVINA
1.|Ulaganja u udjele (dionice) poduzetnika unutar grupe
2.|Ulaganja u ostale vrijednosne papire poduzetnika unutar grupe
3.|Dani zajmovi, depoziti i slično poduzetnicima unutar grupe
4.|Ulaganja u udjele (dionice) društava povezanih sudjelujućim interesom
5.|Ulaganja u ostale vrijednosne papire društava povezanih sudjelujućim interesom
6.|Dani zajmovi, depoziti i slično društvima povezanim sudjelujućim interesom
7.|Ulaganja u vrijednosne papire
8.|Dani zajmovi, depoziti i slično
9.|Ostala financijska imovina
IV|NOVAC U BANCI I BLAGAJNI
D|PLAĆENI TROŠKOVI BUDUĆEG RAZDOBLJA I OBRAČUNATI PRIHODI
E|UKUPNO AKTIVA
F|IZVANBILANČNI ZAPISI`;
const PASIVA = `
A|KAPITAL I REZERVE
I|TEMELJNI (UPISANI) KAPITAL
II|KAPITALNE REZERVE
III|REZERVE IZ DOBITI
1.|Zakonske rezerve
2.|Rezerve za vlastite dionice
3.|Vlastite dionice i udjeli (odbitna stavka)
4.|Statutarne rezerve
5.|Ostale rezerve
IV|REVALORIZACIJSKE REZERVE
V|REZERVE FER VRIJEDNOSTI I OSTALO
1.|Fer vrijednost financijske imovine kroz ostalu sveobuhvatnu dobit (odnosno raspoložive za prodaju)
2.|Učinkoviti dio zaštite novčanih tokova
3.|Učinkoviti dio zaštite neto ulaganja u inozemstvu
4.|Ostale rezerve fer vrijednosti
5.|Tečajne razlike iz preračuna inozemnog poslovanja (konsolidacija)
6.|Tečajne razlike zbog preračuna u prezentacijsku valutu
VI|ZADRŽANA DOBIT ILI PRENESENI GUBITAK
1.|Zadržana dobit
2.|Preneseni gubitak
VII|DOBIT ILI GUBITAK POSLOVNE GODINE
1.|Dobit poslovne godine
2.|Gubitak poslovne godine
VIII|MANJINSKI (NEKONTROLIRAJUĆI) INTERES
B|REZERVIRANJA
1.|Rezerviranja za mirovine, otpremnine i slične obveze
2.|Rezerviranja za porezne obveze
3.|Rezerviranja za započete sudske sporove
4.|Rezerviranja za troškove obnavljanja prirodnih bogatstava
5.|Rezerviranja za troškove u jamstvenim rokovima
6.|Druga rezerviranja
C|DUGOROČNE OBVEZE
1.|Obveze prema poduzetnicima unutar grupe
2.|Obveze za zajmove, depozite i slično poduzetnika unutar grupe
3.|Obveze prema društvima povezanim sudjelujućim interesom
4.|Obveze za zajmove, depozite i slično društava povezanih sudjelujućim interesom
5.|Obveze za zajmove, depozite i slično
6.|Obveze prema bankama i drugim financijskim institucijama
7.|Obveze za predujmove
8.|Obveze prema dobavljačima
9.|Obveze po vrijednosnim papirima
10.|Ostale dugoročne obveze
11.|Odgođena porezna obveza
D|KRATKOROČNE OBVEZE
1.|Obveze prema poduzetnicima unutar grupe
2.|Obveze za zajmove, depozite i slično poduzetnika unutar grupe
3.|Obveze prema društvima povezanim sudjelujućim interesom
4.|Obveze za zajmove, depozite i slično društava povezanih sudjelujućim interesom
5.|Obveze za zajmove, depozite i slično
6.|Obveze prema bankama i drugim financijskim institucijama
7.|Obveze za predujmove
8.|Obveze prema dobavljačima
9.|Obveze po vrijednosnim papirima
10.|Obveze prema zaposlenicima
11.|Obveze za poreze, doprinose i slična davanja
12.|Obveze s osnove udjela u rezultatu
13.|Obveze po osnovi dugotrajne imovine namijenjene prodaji
14.|Ostale kratkoročne obveze
E|ODGOĐENO PLAĆANJE TROŠKOVA I PRIHOD BUDUĆEG RAZDOBLJA
F|UKUPNO – PASIVA
G|IZVANBILANČNI ZAPISI`;
const RDG = `
I|POSLOVNI PRIHODI
1.|Prihodi od prodaje s poduzetnicima unutar grupe
2.|Prihodi od prodaje
3.|Prihodi na temelju upotrebe vlastitih proizvoda, robe i usluga
4.|Ostali poslovni prihodi s poduzetnicima unutar grupe
5.|Ostali poslovni prihodi
II|POSLOVNI RASHODI
1.|Promjene vrijednosti zaliha proizvodnje u tijeku i gotovih proizvoda
2.|Materijalni troškovi
a)|Troškovi sirovina i materijala
b)|Troškovi prodane robe
c)|Ostali vanjski troškovi
3.|Troškovi osoblja
a)|Neto plaće i nadnice
b)|Troškovi poreza i doprinosa iz plaća
c)|Doprinosi na plaće
4.|Amortizacija
5.|Ostali troškovi
6.|Vrijednosna usklađenja
a)|dugotrajne imovine osim financijske imovine
b)|kratkotrajne imovine osim financijske imovine
7.|Rezerviranja
a)|Rezerviranja za mirovine, otpremnine i slične obveze
b)|Rezerviranja za porezne obveze
c)|Rezerviranja za započete sudske sporove
d)|Rezerviranja za troškove obnavljanja prirodnih bogatstava
e)|Rezerviranja za troškove u jamstvenim rokovima
f)|Druga rezerviranja
8.|Ostali poslovni rashodi
III|FINANCIJSKI PRIHODI
1.|Prihodi od ulaganja u udjele (dionice) poduzetnika unutar grupe
2.|Prihodi od ulaganja u udjele (dionice) društava povezanih sudjelujućim interesom
3.|Prihodi od ostalih dugotrajnih financijskih ulaganja i zajmova poduzetnicima unutar grupe
4.|Ostali prihodi s osnove kamata iz odnosa s poduzetnicima unutar grupe
5.|Tečajne razlike i ostali financijski prihodi iz odnosa s poduzetnicima unutar grupe
6.|Prihodi od ostalih dugotrajnih financijskih ulaganja i zajmova
7.|Ostali prihodi s osnove kamata
8.|Tečajne razlike i ostali financijski prihodi
9.|Nerealizirani dobici (prihodi) od financijske imovine
10.|Ostali financijski prihodi
IV|FINANCIJSKI RASHODI
1.|Rashodi s osnove kamata i slični rashodi s poduzetnicima unutar grupe
2.|Tečajne razlike i drugi rashodi s poduzetnicima unutar grupe
3.|Rashodi s osnove kamata i slični rashodi
4.|Tečajne razlike i drugi rashodi
5.|Nerealizirani gubici (rashodi) od financijske imovine
6.|Vrijednosna usklađenja financijske imovine (neto)
7.|Ostali financijski rashodi
V|UDIO U DOBITI OD DRUŠTAVA POVEZANIH SUDJELUJUĆIM INTERESOM
VI|UDIO U DOBITI OD ZAJEDNIČKIH POTHVATA
VII|UDIO U GUBITKU OD DRUŠTAVA POVEZANIH SUDJELUJUĆIM INTERESOM
VIII|UDIO U GUBITKU OD ZAJEDNIČKIH POTHVATA
IX|UKUPNI PRIHODI
X|UKUPNI RASHODI
XI|DOBIT ILI GUBITAK PRIJE OPOREZIVANJA
1.|Dobit prije oporezivanja
2.|Gubitak prije oporezivanja
XII|POREZ NA DOBIT
XIII|DOBIT ILI GUBITAK RAZDOBLJA
1.|Dobit razdoblja
2.|Gubitak razdoblja
|PREKINUTO POSLOVANJE (popunjava poduzetnik obveznik primjene MSFI-a samo ako ima prekinuto poslovanje)
XIV|DOBIT ILI GUBITAK PREKINUTOG POSLOVANJA PRIJE OPOREZIVANJA
1.|Dobit prekinutog poslovanja prije oporezivanja
2.|Gubitak prekinutog poslovanja prije oporezivanja
XV|POREZ NA DOBIT PREKINUTOG POSLOVANJA
1.|Dobit prekinutog poslovanja za razdoblje
2.|Gubitak prekinutog poslovanja za razdoblje
|UKUPNO POSLOVANJE (popunjava samo poduzetnik obveznik primjene MSFI-a koji ima prekinuto poslovanje)
XVI|DOBIT ILI GUBITAK PRIJE OPOREZIVANJA
1.|Dobit prije oporezivanja
2.|Gubitak prije oporezivanja
XVII|POREZ NA DOBIT
XVIII|DOBIT ILI GUBITAK RAZDOBLJA
1.|Dobit razdoblja
2.|Gubitak razdoblja
|DODATAK RDG-u (popunjava poduzetnik koji sastavlja godišnje konsolidirane financijske izvještaje)
XIX|DOBIT ILI GUBITAK RAZDOBLJA
1.|Pripisana imateljima kapitala matice
2.|Pripisana manjinskom (nekontrolirajućem) interesu`;

function procitaj(dio: Dio, popis: string): Pozicija[] {
  const put: string[] = [], r: Pozicija[] = popis.trim().split("\n").map((redak) => {
    const [oznaka, naziv] = redak.split("|") as [string, string], o = oznaka.replace(/[.)]$/, "");
    if (!o) return { id: `${dio}:${naziv}`, dio, oznaka, naziv, razina: 0, zbroj: true };
    const razina = dio !== "rdg" && /^[A-H]$/.test(o) ? 0 : /^[IVX]+$/.test(o) ? 1 : /^\d+$/.test(o) ? 2 : 3;
    put.length = razina; put[razina] = o;
    return { id: `${dio}:${put.filter(Boolean).join(".")}`, dio, oznaka, naziv, razina, zbroj: false };
  });
  return r.map((p) => ({ ...p, zbroj: p.zbroj || r.some((x) => x.id.startsWith(`${p.id}.`)) || IZRACUNANE.has(p.id) }));
}
const IZRACUNANE = new Set(["aktiva:E", "pasiva:F", "rdg:IX", "rdg:X", "rdg:XI.1", "rdg:XI.2", "rdg:XIII.1", "rdg:XIII.2"]);
const ODBITNE = new Set(["pasiva:A.III.3", "pasiva:A.VI.2", "pasiva:A.VII.2"]);
export const POZICIJE: Pozicija[] = [...procitaj("aktiva", AKTIVA), ...procitaj("pasiva", PASIVA), ...procitaj("rdg", RDG)];
const PO_ID = new Map(POZICIJE.map((p) => [p.id, p]));

export interface PozicijaKonta { konto: string; pozicija: string; suprotno?: string }
const raspored = (t: string): PozicijaKonta[] => t.trim().split(/\s+/).map((x) => { const [konto, pozicija, suprotno] = x.split("="); return { konto: konto!, pozicija: pozicija!, ...(suprotno && { suprotno }) }; });
export const UOBICAJENI: PozicijaKonta[] = [
  ...raspored(`00=aktiva:A 01=aktiva:B.I.6 010=aktiva:B.I.1 011=aktiva:B.I.2 012=aktiva:B.I.2 013=aktiva:B.I.3 015=aktiva:B.I.4 016=aktiva:B.I.5
    02=aktiva:B.II.2 020=aktiva:B.II.1 021=aktiva:B.II.1 026=aktiva:B.II.6 027=aktiva:B.II.7 03=aktiva:B.II.3 032=aktiva:B.II.4 033=aktiva:B.II.4 035=aktiva:B.II.8 036=aktiva:B.II.6 037=aktiva:B.II.7
    04=aktiva:B.II.5 05=aktiva:B.II.9 06=aktiva:B.III.10 060=aktiva:B.III.1 061=aktiva:B.III.2 062=aktiva:B.III.4 07=aktiva:B.IV.4 08=aktiva:B.V
    10=aktiva:C.IV=pasiva:D.6 11=aktiva:C.III.9 12=aktiva:C.II.3=pasiva:D.7 13=aktiva:C.II.4 14=aktiva:C.II.5=pasiva:D.11 15=aktiva:C.II.5 16=aktiva:C.II.6 17=aktiva:C.II.6 18=aktiva:C.II.6 19=aktiva:D
    20=pasiva:D.1 21=pasiva:D.5 22=pasiva:D.8=aktiva:C.II.6 23=pasiva:D.10=aktiva:C.II.4 24=pasiva:D.11=aktiva:C.II.5 25=pasiva:C.10 26=pasiva:C.11 28=pasiva:B.6 29=pasiva:E
    3=aktiva:C.I.1 37=aktiva:C.I.5 60=aktiva:C.I.2 62=aktiva:C.I.7 63=aktiva:C.I.3 64=aktiva:C.I.3 65=aktiva:C.I.4 66=aktiva:C.I.4 67=aktiva:C.I.5 68=aktiva:C.I.4 69=aktiva:C.I.6
    90=pasiva:A.I 91=pasiva:A.II 92=pasiva:A.III.5 921=pasiva:A.III.1 922=pasiva:A.III.2 93=pasiva:A.IV 94=pasiva:A.VI.1=pasiva:A.VI.2 95=pasiva:A.VII.1=pasiva:A.VII.2 96=pasiva:A.VIII 990=aktiva:F 991=aktiva:F 995=pasiva:G 996=pasiva:G`),
  ...raspored(`40=rdg:II.2.a 41=rdg:II.2.c 42=rdg:II.3.a 421=rdg:II.3.b 422=rdg:II.3.b 423=rdg:II.3.c 43=rdg:II.4 44=rdg:II.6.b 440=rdg:II.6.a 441=rdg:II.6.a 45=rdg:II.7.f 46=rdg:II.5 47=rdg:IV.3 48=rdg:II.8 49=rdg:II.1
    70=rdg:II.1 71=rdg:II.2.b 72=rdg:II.8 73=rdg:II.8 75=rdg:I.2 76=rdg:I.2 77=rdg:III.7 78=rdg:I.5 803=rdg:XII`),
];

export const pozicijaKonta = (konto: string, izmjene: PozicijaKonta[]): PozicijaKonta | undefined => {
  const najblizi = (r: PozicijaKonta[]) => r.filter((x) => konto.startsWith(x.konto)).sort((a, b) => b.konto.length - a.konto.length)[0];
  return najblizi(izmjene) ?? najblizi(UOBICAJENI);
};

export function provjeriRaspored(r: PozicijaKonta[]): void {
  if (new Set(r.map((x) => x.konto)).size !== r.length) throw new Prekrsaj("KN004", "Isti početak konta upisan je dvaput");
  for (const x of r) for (const id of [x.pozicija, x.suprotno]) if (id && (!PO_ID.has(id) || PO_ID.get(id)!.zbroj)) throw new Prekrsaj("KN004", `Na tu poziciju ne mogu se rasporediti konta: ${PO_ID.get(id)?.naziv ?? id}`);
}

export interface KontoPozicije { konto: string; naziv: string; pozicija: string; iznos: Centi }
export interface GodisnjiIzvjestaji {
  godina: number;
  naDan: string;
  tekuca: Record<string, Centi>;
  prethodna: Record<string, Centi>;
  konta: KontoPozicije[];
  kontaPrije: KontoPozicije[];
  nerasporedeno: { konto: string; naziv: string; saldo: Centi }[];
  upozorenja: string[];
}

export interface ZaGodinu { stanje: RedBilance[]; promet: RedBilance[]; izPlaca: Record<string, Centi> }

export function slozi(g: ZaGodinu, izmjene: PozicijaKonta[]): { iznosi: Record<string, Centi>; konta: KontoPozicije[]; nerasporedeno: GodisnjiIzvjestaji["nerasporedeno"] } {
  const izravno = new Map<string, Centi>(), konta: KontoPozicije[] = [], nerasporedeno = new Map<string, GodisnjiIzvjestaji["nerasporedeno"][number]>();
  const dodaj = (id: string, c: Centi) => izravno.set(id, (izravno.get(id) ?? 0) + c);
  const upisi = (z: RedBilance, id: string, c: Centi) => { if (c) { dodaj(id, c); konta.push({ konto: z.konto, naziv: z.naziv, pozicija: id, iznos: c }); } };
  let nezakljuceno = 0;
  for (const z of g.stanje) {
    const r = pozicijaKonta(z.konto, izmjene);
    if (!r) { if (z.saldo) nerasporedeno.set(z.konto, { konto: z.konto, naziv: z.naziv, saldo: z.saldo }); continue; }
    if (r.pozicija.startsWith("rdg:")) { nezakljuceno -= z.saldo; continue; }
    const id = r.suprotno && (r.pozicija.startsWith("aktiva:") ? z.saldo < 0 : z.saldo > 0) ? r.suprotno : r.pozicija;
    upisi(z, id, id.startsWith("aktiva:") || ODBITNE.has(id) ? z.saldo : -z.saldo);
  }
  let rezultat = 0;
  for (const z of g.promet) {
    const r = pozicijaKonta(z.konto, izmjene), c = z.potrazuje - z.duguje;
    if (!r) { if (c && !nerasporedeno.has(z.konto)) nerasporedeno.set(z.konto, { konto: z.konto, naziv: z.naziv, saldo: -c }); continue; }
    if (!r.pozicija.startsWith("rdg:")) continue;
    rezultat += c;
    const prihod = /^rdg:(I|III|V|VI)(\.|$)/.test(r.pozicija), porezi = r.pozicija === "rdg:II.3.a" ? Math.min(g.izPlaca[z.konto] ?? 0, Math.max(-c, 0)) : 0;
    upisi(z, r.pozicija, (prihod ? c : -c) - porezi);
    upisi(z, "rdg:II.3.b", porezi);
  }
  const ranije = nezakljuceno - rezultat, zakljuceno = !nezakljuceno && !!rezultat;
  if (!zakljuceno) {
    if (rezultat) dodaj(rezultat > 0 ? "pasiva:A.VII.1" : "pasiva:A.VII.2", Math.abs(rezultat));
    if (ranije) dodaj(ranije > 0 ? "pasiva:A.VI.1" : "pasiva:A.VI.2", Math.abs(ranije));
  }
  const v: Record<string, Centi> = {}, djeca = (id: string) => POZICIJE.filter((p) => p.id.startsWith(`${id}.`) && !p.id.slice(id.length + 1).includes("."));
  const zbroji = (id: string): Centi => {
    const d = djeca(id), c = d.length ? d.reduce((a, p) => a + (ODBITNE.has(p.id) ? -1 : 1) * zbroji(p.id), 0) : 0;
    return (v[id] = c + (izravno.get(id) ?? 0));
  };
  for (const p of POZICIJE) if (p.oznaka && !p.id.includes(".")) zbroji(p.id);
  const x = (...id: string[]) => id.reduce((a, i) => a + (v[i] ?? 0), 0), razdvoji = (id: string, c: Centi) => { v[id] = c; v[`${id}.1`] = Math.max(c, 0); v[`${id}.2`] = Math.max(-c, 0); };
  v["aktiva:E"] = x("aktiva:A", "aktiva:B", "aktiva:C", "aktiva:D");
  v["pasiva:F"] = x("pasiva:A", "pasiva:B", "pasiva:C", "pasiva:D", "pasiva:E");
  v["rdg:IX"] = x("rdg:I", "rdg:III", "rdg:V", "rdg:VI");
  v["rdg:X"] = x("rdg:II", "rdg:IV", "rdg:VII", "rdg:VIII");
  razdvoji("rdg:XI", v["rdg:IX"] - v["rdg:X"]);
  razdvoji("rdg:XIII", v["rdg:XI"]! - x("rdg:XII"));
  return { iznosi: v, konta, nerasporedeno: [...nerasporedeno.values()].sort((a, b) => a.konto.localeCompare(b.konto)) };
}

async function izPlaca(knjige: Knjige, godina: number): Promise<Record<string, Centi>> {
  const p = await knjige.postavkePlaca();
  if (!p) return {};
  const c = (await knjige.place()).filter((x) => x.redovi && !x.storniran && x.mjesec.startsWith(`${godina}`)).flatMap((x) => x.redovi!).reduce((a, r) => a + r.porez + r.mio1 + r.mio2, 0);
  return { [p.konta.bruto]: c };
}

export async function godisnjiIzvjestaji(knjige: Knjige, godina: number, danas: string): Promise<GodisnjiIzvjestaji> {
  const izmjene = await knjige.rasporedIzvjestaja(), kraj = `${godina}-12-31`, naDan = danas < kraj ? danas : kraj;
  const uzmi = async (g: number, do_: string) => {
    const r = { od: `${g}-01-01`, do: do_ };
    return slozi({ stanje: await knjige.brutoBilanca(r), promet: await knjige.brutoBilanca(r, true), izPlaca: await izPlaca(knjige, g) }, izmjene);
  };
  const t = await uzmi(godina, naDan), p = await uzmi(godina - 1, `${godina - 1}-12-31`), upozorenja: string[] = [];
  if (naDan < kraj) upozorenja.push("Godina još traje, pa su izvještaji privremeni.");
  if (t.nerasporedeno.length) upozorenja.push("Neka konta nemaju poziciju u izvještajima. Rasporedite ih da iznosi budu potpuni.");
  if (t.iznosi["aktiva:E"] !== t.iznosi["pasiva:F"]) upozorenja.push("Aktiva i pasiva nisu jednake.");
  return { godina, naDan, tekuca: t.iznosi, prethodna: p.iznosi, konta: t.konta, kontaPrije: p.konta, nerasporedeno: t.nerasporedeno, upozorenja };
}
