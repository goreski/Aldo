import type { RazlogIzlaza, Skupina } from "./imovina.ts";
import type { Konto } from "./knjige.ts";
import type { OdabranaKonta } from "./isplate.ts";
import type { KontaPlace } from "./place.ts";
import type { KontaPutnih } from "./putni.ts";
import type { KontaVanjske } from "./vanjskePlace.ts";
import type { NovoSkladiste } from "./roba.ts";

interface Zadani { broj: string; pocetak: RegExp; naziv: RegExp[] }
const z = (broj: string, pocetak: RegExp, ...naziv: RegExp[]): Zadani => ({ broj, pocetak, naziv });

const pdv = (stopa: string, broj: string, pocetak: RegExp, opcenito: RegExp) => z(broj, pocetak, new RegExp(`(^|\\D)${stopa} ?(%|posto)`, "i"), opcenito);
export const ZADANA_TVRTKE = {
  kupci: z("1201", /^12/, /kup(ci|aca) u zemlji/i, /kup(ci|aca)/i),
  dobavljaci: z("2200", /^22/, /dobavljač.* u zemlji/i, /dobavljač/i),
  prihod: z("7510", /^75/, /prihod.*uslug/i, /prihod/i),
  banka: z("1000", /^10/, /(transakcijski|žiro)[ -]?račun/i, /račun/i),
  blagajna: z("1020", /^10/, /blagajna/i),
  pdv25: pdv("25", "2401", /^240/, /pdv/i), pdv13: pdv("13", "2402", /^240/, /pdv/i), pdv5: pdv("5", "2403", /^240/, /pdv/i),
  pretporez25: pdv("25", "1401", /^140/, /pretporez/i), pretporez13: pdv("13", "1402", /^140/, /pretporez/i), pretporez5: pdv("5", "1403", /^140/, /pretporez/i),
  pdvPrijenos: z("2405", /^240/, /prijenos porezne obveze/i),
  pretporezPrijenos: z("1405", /^140/, /prijenos porezne obveze/i),
  pdvObracun: z("2410", /^24/, /uplatu pdv/i, /razlik.*pretporez/i),
  predujmovi: z("2230", /^2/, /predujm.* kup(ci|aca).* zemlji/i, /predujm.* kup(ci|aca)/i, /primljen.* predujm/i),
  porezNaPotrosnju: z("2460", /^24/, /porez.* na potrošnju/i),
  povratnaNaknada: z("2474", /^2/, /povratn.* naknad/i, /naknad.* ambalaž/i),
  napojnice: z("2329", /^2/, /napojnic/i, /ostal.*zaposleni/i),
};

export const ZADANA_PLACE: Record<keyof KontaPlace, Zadani> = {
  bruto: z("4200", /^42/, /bruto plać/i),
  zdravstvenoTrosak: z("4230", /^42/, /zdravstven.*na plać/i, /doprinos.* na plać/i),
  neoporezivoTrosak: z("4619", /^4/, /neoporeziv/i),
  neto: z("2300", /^23/, /neto plać/i),
  mio1: z("2430", /^24/, /(^|[^I])I\. ?stup/i, /doprinos/i),
  mio2: z("2431", /^24/, /II\. ?stup/i, /doprinos/i),
  porez: z("2420", /^24/, /porez.* na dohodak.* plać/i, /porez.*doprinos/i),
  zdravstveno: z("2432", /^24/, /zdravstven.*na plać/i, /doprinos/i),
  neoporezivo: z("2329", /^23/, /ostal.*zaposleni/i, /neto plać/i),
  obustave: z("2310", /^23/, /obustav/i),
};

export const ZADANA_VANJSKE: Record<keyof KontaVanjske, Zadani> = {
  brutoTrosak: z("3111", /^311/, /redovan rad/i, /plać/i),
  doprinosiTrosak: z("3132", /^313/, /zdravstven/i, /doprinos/i),
  neoporezivoTrosak: z("3121", /^3(12|21)/, /ostal.*rashod.*zaposlen/i, /naknad/i),
  neto: z("2311", /^231/, /neto/i, /zaposlen/i),
  porez: z("2314", /^231/, /porez/i, /zaposlen/i),
  doprinosiIz: z("2315", /^231/, /doprinos.* iz plać/i, /zaposlen/i),
  doprinosiNa: z("2316", /^231/, /doprinos.* na plać/i, /zaposlen/i),
  neoporezivo: z("2317", /^231/, /ostal.*zaposlen/i, /zaposlen/i),
  obustave: z("2317", /^231/, /obustav/i, /neto/i, /zaposlen/i),
};

export const ZADANA_PUTNIH: Record<keyof KontaPutnih, Zadani> = {
  dnevnice: z("4600", /^4/, /dnevnic/i),
  kilometri: z("4604", /^4/, /(uporab|korišten).*privatn/i, /kilomet/i),
  prijevoz: z("4603", /^4/, /prijevoz.*služben/i, /služben.* put/i),
  nocenje: z("4602", /^4/, /noćenj/i, /služben.* put/i),
  ostalo: z("4609", /^4/, /(ostal|drug).*služben.* put/i, /služben.* put/i),
  obveza: z("2321", /^23/, /putn.* nalo/i, /neto plać/i),
  predujam: z("1300", /^1/, /(predujm|akontacij).*služben.* put/i),
};

export const ZADANA_ISPLATA: Record<keyof OdabranaKonta, Zadani> = {
  dobit: z("9400", /^94/, /zadržan.* dobit(?!.*ne smije)/i),
  predujam: z("1312", /^1/, /preduja?m.* dobit/i),
  djelo: z("4620", /^4/, /ugovor.* o djelu/i),
  autor: z("4621", /^4/, /autorsk/i),
  nadzor: z("4622", /^4/, /nadzorn/i),
  doprinosiTrosak: z("4624", /^4/, /doprinos.* na drugi dohodak/i, /doprinos/i),
  obvezaDobit: z("2040", /^2/, /obvez.* (isplat|udjel).* dobit/i, /dividend/i),
  obvezaDjelo: z("2330", /^2/, /ugovor.* o djelu/i),
  obvezaAutor: z("2331", /^2/, /autorsk/i),
  obvezaNadzor: z("2334", /^2/, /nadzorn/i),
  porezKapital: z("2422", /^24/, /porez.* na dohodak od kapitala/i),
  porezDrugi: z("2421", /^24/, /porez.* drug.* dohot/i),
  doprinosiIz: z("2433", /^24/, /doprinos.* iz drugog dohotka/i),
  doprinosiNa: z("2434", /^24/, /doprinos.* na drugi dohodak/i),
  obvezaNapojnice: z("2323", /^23/, /isplat.* napojnic/i, /nagrad/i),
};

export const ZADANA_ROBE: Record<Exclude<keyof NovoSkladiste, "naziv">, Zadani> = {
  konto: z("6600", /^66/, /skladišt/i),
  kontoNabave: z("6500", /^65/, /cijena|nabav/i),
  kontoTroska: z("7100", /^71/, /nabavna vrijednost/i),
  kontoManjka: z("7111", /^71/, /manjk/i),
  kontoViska: z("7830", /^78/, /višk/i),
};

export const ZADANA_ZAKLJUCKA = { dobit: z("9500", /^95/, /^dobit(?!.*gubit)/i), gubitak: z("9510", /^9[56]/, /^gubit/i) };

export const ZADANA_IMOVINE: Record<Skupina, Zadani> = {
  gradevine: z("0230", /^02/, /zgrad|građevinski objekt/i), auto: z("0320", /^03/, /osobn/i), stado: z("0410", /^04/, /goved|stado/i), oprema: z("0319", /^03/, /^ostala oprema/i, /oprem/i),
  racunala: z("0310", /^03/, /računal/i), ostalo: z("0359", /^03/, /druga materijalna|ostala materijalna/i), "bez-amortizacije": z("0200", /^02/, /zemljišt/i),
};
const AMORTIZACIJA: Record<string, [ispravak: string, trosak: string]> = {
  "010": ["0190", "4300"], "011": ["0191", "4301"], "012": ["0192", "4301"], "0124": ["0192", "4302"], "013": ["0193", "4303"], "014": ["0194", "4301"],
  "023": ["0291", "4310"], "024": ["0292", "4310"], "030": ["0390", "4311"], "031": ["0391", "4312"], "0316": ["0399", "4319"], "0317": ["0399", "4319"], "0318": ["0399", "4319"], "0319": ["0399", "4319"],
  "032": ["0392", "4314"], "0320": ["0392", "4313"], "0325": ["0392", "4315"], "0326": ["0392", "4315"], "033": ["0393", "4314"], "035": ["0394", "4319"],
  "040": ["0490", "4316"], "041": ["0491", "4316"], "05": ["0590", "4317"],
};
const najdulji = (konto: string) => Object.entries(AMORTIZACIJA).filter(([p]) => konto.startsWith(p)).sort(([a], [b]) => b.length - a.length)[0]?.[1];

export const ZADANA_IZLAZA: Record<RazlogIzlaza, Zadani> = {
  prodaja: z("4810", /^4/, /neotpisana.*prodan/i, /neotpisan/i), rashod: z("4811", /^4/, /neotpisana.*rashodovan/i, /neotpisan/i),
  darovanje: z("4852", /^4/, /ostala darovanja/i, /darovanj/i), manjak: z("4830", /^4/, /manjkovi imovine/i, /neotpisan/i),
};

const ISPRAVAK = /ispravak|umanjenje|vrijednosno usklađ|akumulirana/i;

function nadji(konta: Konto[], t: Zadani): string | undefined {
  const moguca = konta.filter((k) => t.pocetak.test(k.broj) && !ISPRAVAK.test(k.naziv)), svoj = moguca.find((k) => k.broj === t.broj && t.naziv.some((n) => n.test(k.naziv)));
  if (svoj && t.naziv[0]!.test(svoj.naziv)) return svoj.broj;
  for (const n of t.naziv) {
    const k = moguca.find((x) => n.test(x.naziv));
    if (k) return k.broj;
  }
}

export const zadanaKonta = <K extends string>(konta: Konto[], popis: Record<K, Zadani>): Partial<Record<K, string>> =>
  Object.fromEntries((Object.entries(popis) as [K, Zadani][]).flatMap(([id, t]) => { const k = nadji(konta, t); return k ? [[id, k]] : []; })) as Partial<Record<K, string>>;

export function zadanaAmortizacija(konta: Konto[], konto: string): { kontoIspravka?: string; kontoAmortizacije?: string } {
  const par = najdulji(konto), jeIspravak = /ispravak vrijednosti|akumulirana amortizacija/i;
  if (!par) return {};
  const [ispravak, trosak] = par;
  const ispravci = konta.filter((k) => k.broj.startsWith(konto.slice(0, 2)) && k.broj !== konto && jeIspravak.test(k.naziv)), troskovi = konta.filter((k) => /^43/.test(k.broj) && /amortizacija/i.test(k.naziv));
  const uzmi = (popis: Konto[], broj?: string) => (popis.find((k) => k.broj === broj) ?? popis[0])?.broj ?? "";
  return { kontoIspravka: uzmi(ispravci, ispravak), kontoAmortizacije: uzmi(troskovi, trosak) };
}
