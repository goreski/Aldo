import { type PodaciSredstva, provjeriSredstvo, type Skupina, zadnjiDan } from "../../../imovina.ts";
import type { Centi, Konto } from "../../../knjige.ts";
import type { NovoPreneseno, RedKnjigeRacuna, RedStarogJoppda, StariJoppd } from "../../../preneseno.ts";
import type { Zapis } from "../../nexusdb.ts";
import type { IposPodaci } from "./izvor.ts";
import { centi, n, t } from "./polja.ts";

const redak = (z: string) => parseInt(z, 16);
const DIO = { 1: "I", 2: "II", 3: "III" } as const;

export function prijavePdv(tablica: Zapis[]): Extract<NovoPreneseno, { vrsta: "pdv" }>[] {
  return tablica.filter((z) => t(z, "DatumOd") && t(z, "DatumDo")).map((z) => {
    const redci = new Map<string, { redak: string; vrijednost: Centi; porez: Centi }>(), ostalo: { oznaka: string; iznos: Centi }[] = [];
    for (const [polje, v] of Object.entries(z)) {
      const iznos = typeof v === "number" && /^P\d/.test(polje) ? centi(v) : 0;
      if (!iznos || polje === "P5102") continue;
      const m = /^P([123])([1-9A-F])0([12])$/.exec(polje);
      if (!m || (m[1] === "1" && (redak(m[2]!) > 11 || m[3] === "2"))) { ostalo.push({ oznaka: polje, iznos }); continue; }
      const oznaka = `${DIO[m[1] as "1"]}.${redak(m[2]!)}`, r = redci.get(oznaka) ?? { redak: oznaka, vrijednost: 0, porez: 0 };
      r[m[3] === "1" ? "vrijednost" : "porez"] = iznos;
      redci.set(oznaka, r);
    }
    const poredak = ({ redak: r }: { redak: string }) => { const [d, b] = r.split("."); return d!.length * 100 + Number(b); };
    return { vrsta: "pdv" as const, godina: Number(t(z, "DatumDo").slice(0, 4)), podaci: { od: t(z, "DatumOd"), do: t(z, "DatumDo"), redci: [...redci.values()].sort((a, b) => poredak(a) - poredak(b)), prije: centi(n(z, "P5102")), ...(ostalo.length && { ostalo }) } };
  });
}

const BEZ_PDV_IRA = ["oslTuzPrijObv", "oslisporUDruDrCla", "oslisporDobraEU", "oslisporUslugeEU", "oslUslOsBezSjedRH", "oslSastDobUDrCl", "oslisporNPSuEU", "Nepodl", "OslIzvoz", "OslOstalo", "oslTuzemstvo", "oslPrijevoz"];
const STOPE = {
  ira: [["Osn5", "Por5", null, 5], ["Osn13", "Por13", null, 13], ["Osn23", "Por23", null, 23], ["Osn25", "Por25", null, 25], ["OsnObvez", "PorObvez", null, null], ["OsnPotr", "PorPotr", null, null]],
  ura: [["osnov5", "porodbi5", "porneodbi5", 5], ["osnov10", "porodbi10", "porneodbi10", 10], ["osnov13", "porodbi13", "porneodbi13", 13], ["Osnov23", "PorOdbi23", "PorNeodbi23", 23], ["Osnov25", "PorOdbi25", "PorNeodbi25", 25], ["Osnovica", "PorOdbi", "PorNeodbi", null]],
} as const;

export function knjigaRacuna(vrsta: "ira" | "ura", tablica: Zapis[], partneri: Map<number, string>): RedKnjigeRacuna[] {
  return [...tablica].sort((a, b) => n(a, "Redbr") - n(b, "Redbr")).map((z) => {
    const stope = STOPE[vrsta].flatMap(([o, p, ne, stopa]) => {
      const osnovica = centi(n(z, o)), porez = centi(n(z, p)), neodbitno = ne ? centi(n(z, ne)) : 0;
      return osnovica || porez || neodbitno ? [{ stopa: stopa ?? (osnovica ? Math.round((100 * (porez + neodbitno)) / osnovica) : 0), osnovica, porez, ...(neodbitno && { neodbitno }) }] : [];
    });
    return {
      rb: n(z, "Redbr"), broj: (t(z, "FiskalBroj") || t(z, "Brojrn")).replace(/\s+/g, " "), datum: t(z, "Datum"), partner: t(z, "Naziv") || partneri.get(n(z, "Partner")) || "", iznos: centi(n(z, "IznosRn")),
      bezPdv: vrsta === "ira" ? BEZ_PDV_IRA.reduce((a, f) => a + centi(n(z, f)), 0) : centi(n(z, "osnov0")), stope,
    };
  });
}
export const nesklad = (r: RedKnjigeRacuna[]) => r.filter((x) => Math.abs(x.iznos - x.bezPdv - x.stope.reduce((a, s) => a + s.osnovica + s.porez + (s.neodbitno ?? 0), 0)) > 5).length;

const OSTALI_DOPRINOSI = ["iznos_dopr_zast", "iznos_dopr_zapos", "iznos_dopr_mirov1_povTra", "iznos_dopr_mirov2_povTra", "iznos_dopr_zdrav_zasIno", "iznos_dopr_zapos_osoInva"];
const oznaka4 = (z: Zapis, f: string) => String(n(z, f)).padStart(4, "0");
export function izvjescaJoppd(glave: Zapis[], stavke: Zapis[], napomene: string[]): StariJoppd[] {
  return glave.filter((g) => t(g, "identDatum")).map((g) => {
    const ident = String(n(g, "Ident")).padStart(7, "0"), redovi = stavke.filter((s) => n(s, "Ident") === n(g, "Ident")).sort((a, b) => n(a, "Redbr") - n(b, "Redbr")).map((s): RedStarogJoppda => ({
      rb: n(s, "Redbr"), oib: t(s, "oib"), imePrezime: t(s, "ime_prezime"), stjecatelj: oznaka4(s, "joppd_ozn_stjecatelja"), primitak: oznaka4(s, "joppd_ozn_primitka"), od: t(s, "Razdoblje_od"), do: t(s, "Razdoblje_do"), sati: n(s, "sati_rada"),
      bruto: centi(n(s, "iznos_oporez_primitka")), mio1: centi(n(s, "iznos_dopr_mirov1")), mio2: centi(n(s, "iznos_dopr_mirov2")), zdravstveno: centi(n(s, "iznos_dopr_zdrav")), ostaliDoprinosi: OSTALI_DOPRINOSI.reduce((a, f) => a + centi(n(s, f)), 0),
      dohodak: centi(n(s, "iznos_dohodak")), odbitak: centi(n(s, "iznos_odbitak")), porez: centi(n(s, "iznos_poreza")), prirez: centi(n(s, "iznos_prireza")),
      sifraNeoporezivog: String(n(s, "joppd_neoporeziv_primitak")), neoporezivi: centi(n(s, "iznos_neoporez_primitka")), isplaceno: centi(n(s, "iznos_isplate")),
    }));
    const oznaka = ident.slice(0, 5);
    if (n(g, "broj_redova") !== redovi.length) napomene.push(`JOPPD ${oznaka}: u zaglavlju piše ${n(g, "broj_redova")} redaka, a zapisano ih je ${redovi.length}.`);
    return { oznaka, datum: t(g, "identDatum"), vrsta: n(g, "joppd_vrstaIzv"), redovi };
  });
}

const skupina = (stopa: number): Skupina => (!stopa ? "bez-amortizacije" : stopa <= 5 ? "gradevine" : stopa <= 10 ? "ostalo" : stopa <= 25 ? "oprema" : "racunala");
const AMORTIZACIJA = 4;

export function popisImovine(ipos: IposPodaci, konta: Konto[], napomene: string[]): PodaciSredstva[] {
  const zadnja = ipos.godine.filter((g) => g.imovina?.stavke.length).at(-1), grupe = new Map((ipos.skupineImovine ?? []).map((a) => [n(a, "Sifra"), a])), poznata = new Set(konta.map((k) => k.broj));
  if (!zadnja || !ipos.imovina?.length) return [];
  const dan = (d: Zapis) => t(d, "Datum") || t(d, "DatumKnj"), obracuni = new Map(zadnja.imovina!.dokumenti.filter((d) => n(d, "Dokument") === AMORTIZACIJA).map((d) => [n(d, "Knjizenje"), dan(d).slice(0, 7)]));
  const izostala: string[] = [], r = ipos.imovina.flatMap((s): PodaciSredstva[] => {
    const stavke = zadnja.imovina!.stavke.filter((x) => n(x, "Sifra") === n(s, "Sifra")), nabavna = centi(stavke.reduce((a, x) => a + n(x, "NvDug") - n(x, "NvPot"), 0)), otpisano = centi(stavke.reduce((a, x) => a + n(x, "IvPot") - n(x, "IvDug"), 0));
    if (nabavna <= 0 || t(s, "Datum_isknj")) return [];
    const g = grupe.get(n(s, "Amort")), stopa = g ? n(g, "StopaZak") : 0, naziv = t(s, "Naziv") || `Sredstvo ${n(s, "Sifra")}`, zadnjiObracun = stavke.flatMap((x) => obracuni.get(n(x, "Knjizenje")) ?? []).sort().at(-1) ?? `${zadnja.godina - 1}-12`;
    const podaci: PodaciSredstva = {
      inventarniBroj: String(n(s, "Sifra")), naziv, skupina: skupina(stopa), datumNabave: t(s, "Datum_nabave"), datumUporabe: t(s, "Datum_nabave"), nabavna, godisnjaStopa: Math.round(stopa * 100),
      konto: g ? t(g, "KtoSredstva") : "", ...(stopa && g && { kontoIspravka: t(g, "KtoAmort"), kontoAmortizacije: t(g, "KtoTroska") }), ...(otpisano && { ranijeOtpisano: otpisano, ranijeDo: zadnjiObracun }), napomena: `Iz iPOS-a, stanje na dan ${zadnjiDan(`${zadnja.godina}-12`)}`,
    };
    try {
      if (!podaci.datumNabave || !podaci.konto) throw new Error();
      provjeriSredstvo(podaci, poznata);
      return [podaci];
    } catch (e) {
      izostala.push(`${podaci.inventarniBroj}${(e as Error).message ? ` (${(e as Error).message.replace(/^Sredstvo [^:]*: /, "")})` : ""}`);
      return [];
    }
  });
  if (r.length) napomene.push(`U popis imovine prenesena su sredstva: ${r.length}. Čekaju potvrdu na ekranu Dugotrajna imovina. Kao početak uporabe uzet je datum nabave, a skupina je predložena prema stopi.`);
  if (izostala.length) napomene.push(`Sredstva koja nisu prenesena u popis imovine jer im podaci nisu potpuni: ${izostala.join(", ")}.`);
  return r;
}

export function pripremiPopratno(ipos: IposPodaci, konta: Konto[], napomene: string[]): { preneseno: NovoPreneseno[]; sredstva: PodaciSredstva[] } {
  const partneri = new Map(ipos.partneri.map((p) => [n(p, "Sifra"), t(p, "Naziv")])), preneseno: NovoPreneseno[] = [], p = ipos.tvrtka;
  if (p) preneseno.push({ vrsta: "tvrtka", godina: null, podaci: Object.fromEntries(Object.entries({ naziv: t(p, "Naziv_dugi") || t(p, "Naziv"), oib: t(p, "OIB"), adresa: t(p, "Ulica"), postanskiBroj: t(p, "Ptt"), mjesto: t(p, "Mjesto"), iban: t(p, "IBAN").replace(/\s/g, "") }).filter(([, v]) => v)) as { naziv: string } });
  for (const g of ipos.godine) {
    preneseno.push(...prijavePdv(g.pdv ?? []));
    for (const vrsta of ["ira", "ura"] as const) {
      const redovi = knjigaRacuna(vrsta, g[vrsta] ?? [], partneri), krivih = nesklad(redovi);
      if (redovi.length) preneseno.push({ vrsta, godina: g.godina, podaci: redovi });
      if (krivih) napomene.push(`${vrsta === "ira" ? "Knjiga izlaznih računa" : "Knjiga ulaznih računa"} ${g.godina}.: ${krivih} računa ima iznos različit od zbroja osnovica i PDV-a. Preneseni su kako pišu u iPOS-u.`);
    }
    for (const naziv of g.neprocitano ?? []) napomene.push(`Godina ${g.godina}.: iPOS-ova tablica ${naziv} nije se mogla pročitati, pa nije prenesena.`);
  }
  for (const podaci of izvjescaJoppd(ipos.joppd?.glave ?? [], ipos.joppd?.stavke ?? [], napomene)) preneseno.push({ vrsta: "joppd", godina: Number(podaci.datum.slice(0, 4)), podaci });
  for (const naziv of ipos.neprocitano ?? []) napomene.push(`iPOS-ova tablica ${naziv} nije se mogla pročitati, pa nije prenesena.`);
  return { preneseno, sredstva: popisImovine(ipos, konta, napomene) };
}
