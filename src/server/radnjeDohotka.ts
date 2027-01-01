import { z } from "zod";
import { izracunajDohodak, METODE, POTVRDE_POREZA, PRAZAN_DOHODAK, provjeriDohodak, type UnosDohotka, UZDRZAVANI, VRSTE_PRIMITAKA } from "../dohodak.ts";
import { type Knjige, Prekrsaj } from "../knjige.ts";
import { obrazacInoDoh } from "../obrasci/inoDoh.ts";
import { obrazacZppDoh } from "../obrasci/zppDoh.ts";
import { INVALIDNOST } from "../place.ts";
import { stopeOpcine } from "../stopeDohotka.ts";
import { alat, centi, danas, datum, neobvezno, oib, pdf, type Radnja, radnja, T, tekst, tvrtkaId } from "./radnja.ts";

const D = `${T}/dohodak/:godina`, uGodini = { tvrtkaId, godina: z.coerce.number().int().min(2000).max(2100) };
const izbor = <K extends string>(o: Record<K, unknown>) => z.enum(Object.keys(o) as [K, ...K[]]);
const iznos = centi.min(0), mjesec = z.int().min(1, "Mjesec je od 1 do 12").max(12, "Mjesec je od 1 do 12"), drzava = z.string().trim().regex(/^[A-Z]{2}$/, "Država ima dva velika slova");

const unos = {
  datumRodenja: datum.optional().describe("Zbog umanjenja poreza za mlade do 30 godina"),
  primici: z.array(z.object({
    vrsta: izbor(VRSTE_PRIMITAKA).describe("honorar je ugovor o djelu i slično, a autoru i umjetniku priznaje se 30 % izdataka. Najam, dividende, kamate i kapitalni dobici ne upisuju se, jer nisu u godišnjem porezu"),
    isplatitelj: tekst(200), primitak: iznos.describe("Bruto primitak u godini, kod inozemnog u valuti isplate"), doprinosi: iznos.describe("Doprinosi iz primitka, u istoj valuti"),
    porez: iznos.describe("Predujam poreza plaćen u Hrvatskoj, u eurima"),
    ino: z.object({
      drzava: drzava.describe("Dvoslovna oznaka države, na primjer SI"), valuta: z.string().trim().regex(/^[A-Z]{3}$/, "Valuta ima tri velika slova"),
      tecaj: z.int().min(1).max(Number.MAX_SAFE_INTEGER).describe("Srednji tečaj HNB-a na dan isplate: koliko valute vrijedi 1 euro. Za EUR je 1. Primitke po različitim tečajevima upišite zasebno"),
      porezVani: iznos.describe("Porez plaćen u toj državi, u valuti isplate"), potvrda: izbor(POTVRDE_POREZA).describe("Potvrda inozemnog poreznog tijela. Bez nje se porez ne uračunava"),
      metoda: izbor(METODE).describe("Iz ugovora o izbjegavanju dvostrukog oporezivanja: U uračunavanje, I izuzimanje. Ako ne znate, pitajte osobu"),
    }).optional().describe("Samo za primitak iz inozemstva"),
  })).max(500).describe("Zamjenjuje se cijeli popis"),
  uzdrzavani: z.array(z.object({
    tko: izbor(UZDRZAVANI), ime: tekst(100), srodstvo: neobvezno(50), oib: oib.optional(), odMjeseca: mjesec.describe("Prvi mjesec uzdržavanja u godini"), doMjeseca: mjesec,
    udio: z.number().min(0, "Postotak je od 0 do 100").max(100, "Postotak je od 0 do 100").describe("Postotak odbitka koji koristi ovaj obveznik"), oibDrugog: oib.optional().describe("OIB osobe s kojom se odbitak dijeli"), invalidnost: izbor(INVALIDNOST),
  })).max(50).describe("Zamjenjuje se cijeli popis. Djeca idu redom od prvog, jer o tome ovisi odbitak"),
  invalidnost: izbor(INVALIDNOST), invalidnostOd: mjesec.optional(), invalidnostDo: mjesec.optional(),
  hrvi: z.int().min(0, "Postotak je od 0 do 100").max(100, "Postotak je od 0 do 100").optional().describe("Postotak invalidnosti hrvatskog ratnog vojnog invalida"),
  podrucje: z.boolean().describe("Prebiva i boravi na potpomognutom području I. skupine ili u Vukovaru"), podrucjeOd: mjesec.optional(), podrucjeDo: mjesec.optional(),
  povratnik: z.object({ drzava, od: datum, do: datum }).optional().describe("Hrvatski državljanin koji se vratio nakon najmanje dvije godine neprekidnog boravka u inozemstvu. Umanjenje traje pet godina"),
  zdravstveno: iznos.describe("Zdravstveni doprinos koji je osoba sama platila, jer nije osigurana drukčije"), darovano: iznos.describe("Darovanja za općekorisne svrhe"), napomena: neobvezno(500),
};

const procitaj = async (knjige: Knjige, g: number) => {
  const upisano = await knjige.godisnjiDohodak(g), osoba = await knjige.osobniPodaci();
  return { unos: upisano ?? PRAZAN_DOHODAK, spremljeno: !!upisano, osoba, izracun: izracunajDohodak(upisano ?? PRAZAN_DOHODAK, g, osoba && stopeOpcine(osoba.opcina, g), danas()) };
};

export const radnjeDohotka: Radnja[] = [
  alat("dohodak_godina", "Godišnji porez na dohodak pojedinca: plaća, mirovina i honorari iz Hrvatske i inozemstva, odbici, umanjenja, uračunati inozemni porez, povrat ili doplata te obrasci koje treba predati. Primitke i olakšice mijenja izmjena_predlozi s radnjom dohodak_spremi", "GET", D, "cita", z.object(uGodini),
    async ({ knjige, korisnik }, u) => {
      const { unos, spremljeno, izracun } = await procitaj(knjige, u.godina), skriveno = korisnik.vrsta === "agent" && !korisnik.osobni;
      return { spremljeno, unos: skriveno ? { ...unos, uzdrzavani: unos.uzdrzavani.map(({ ime: _, srodstvo: __, oib: ___, oibDrugog: ____, ...x }) => x) } : unos, izracun };
    }),
  radnja("dohodak_spremi", "Sprema primitke, uzdržavane članove i olakšice za godišnji porez na dohodak", "POST", D, "knjizi", z.object({ ...uGodini, ...unos }), async ({ knjige, korisnik }, { tvrtkaId: _, godina, ...u }) => {
    provjeriDohodak(u as UnosDohotka, godina);
    await knjige.spremiGodisnjiDohodak(godina, u as UnosDohotka, korisnik.id);
  }),
  radnja("dohodak_obrazac", "Obrazac ZPP-DOH ili INO-DOH kao PDF", "GET", `${D}/obrazac`, "cita", z.object({ ...uGodini, vrsta: z.enum(["ZPP-DOH", "INO-DOH"]) }), async ({ knjige }, u) => {
    const { unos, osoba, izracun } = await procitaj(knjige, u.godina);
    if (!osoba) throw new Prekrsaj("KN004", "Prvo upišite osobne podatke");
    return pdf(`${u.vrsta}-${u.godina}`, await (u.vrsta === "ZPP-DOH" ? obrazacZppDoh : obrazacInoDoh)(unos, izracun, osoba));
  }),
];
