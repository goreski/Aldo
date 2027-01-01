import { randomUUID } from "node:crypto";
import { z } from "zod";
import { type NoviZapisArhiva, PODSJETI_PRIJE, provjeriZapisArhiva, stanjeArhiva, VRSTE_ARHIVA, type VrstaArhiva } from "../arhiv.ts";
import { dodajIzvodBudzeta, odaberiKategoriju, postavkeBudzeta, type PostavkeBudzeta, pregledBudzeta, provjeriPostavkeBudzeta, rasporediBudzet, rasporediPonovno, stanjeRacuna, type StavkaBudzeta, VRSTE_KATEGORIJA, type VrstaKategorije } from "../budzet.ts";
import { Prekrsaj } from "../knjige.ts";
import { type NovaImovina, pregledNetoImovine, provjeriImovinu, VRSTE_IMOVINE, type VrstaImovine } from "../netoImovina.ts";
import { ucitajIzvodBudzeta } from "../uvoz/osobni.ts";
import { alat, centi, danas, datum, eura, neobvezno, type Okolnosti, type Radnja, radnja, T, tekst, tvrtkaId } from "./radnja.ts";
import { iban } from "./radnjeRacuna.ts";

const B = `${T}/budzet`, A = `${T}/arhiv`, N = `${T}/neto-imovina`;
const izbor = <K extends string>(o: Record<K, unknown>) => z.enum(Object.keys(o) as [K, ...K[]]);
const mjesec = z.string().trim().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Mjesec mora biti u obliku GGGG-MM"), oznakaKategorije = z.string().trim().regex(/^[a-z0-9-]{1,40}$/, "Oznaka kategorije nije ispravna");
const raspored = z.object({ tvrtkaId, stavke: z.array(z.object({ id: z.uuid(), kategorija: oznakaKategorije.nullable().describe("Oznaka iz budzet_pregled. Null briše kategoriju") })).min(1).max(5000) });
const uzDatoteku = { racunId: z.uuid().optional().describe("Samo kad na izvodu nema IBAN-a"), noviRacun: neobvezno(100).describe("Naziv računa kojeg još nema, na primjer Revolut") };
const iznosStavke = centi.refine((x) => x !== 0, "Iznos ne može biti nula");

async function racuniSaStanjem({ knjige }: Okolnosti) {
  const izvodi = await knjige.izvodiBudzeta(), stavke = await knjige.stavkeBudzeta();
  return (await knjige.racuniBudzeta()).map((r) => {
    const svoje = stavke.filter((s) => s.racunId === r.id);
    return { ...r, stanje: stanjeRacuna(izvodi.filter((i) => i.racunId === r.id), svoje, danas()), zadnjiPromet: svoje[0]?.datum ?? null };
  });
}

const zapisArhiva = z.object({
  tvrtkaId, id: z.uuid().optional(), vrsta: izbor<VrstaArhiva>(VRSTE_ARHIVA), naziv: tekst(200), strana: neobvezno(200).describe("Druga ugovorna strana, prodavatelj, osiguratelj ili tijelo"), broj: neobvezno(100).describe("Broj ugovora, police ili rješenja"),
  datum: datum.optional(), vrijediDo: datum.optional().describe("Zadnji dan na koji vrijedi, ili rok do kojeg nešto treba napraviti, na primjer žalba ili otkaz"), podsjetiPrije: z.int().min(0).max(365).optional().describe(`Koliko dana prije isteka se podsjeća. Bez podatka ${PODSJETI_PRIJE}`),
  iznos: centi.optional(), napomena: neobvezno(1000), dokumenti: z.array(z.uuid()).max(50).default([]).describe("Oznake izvornika iz dokumenti_popis"),
});
const imovina = z.object({
  tvrtkaId, id: z.uuid().optional(), vrsta: izbor<VrstaImovine>(VRSTE_IMOVINE), naziv: tekst(200),
  vrijednosti: z.array(z.object({ datum, iznos: centi })).max(500).default([]).describe("Vrijednost, ili preostali dug, na pojedini dan. Popis se zamjenjuje cijeli, pa ranije vrijednosti zadržite zbog povijesti"),
  kredit: z.object({ iznos: centi.positive("Iznos mora biti veći od nule").describe("Iznos na početku otplate"), kamata: z.int().min(0).max(10_000, "Kamata može biti najviše 100 %").describe("Godišnja, u postocima"), prvaRata: datum, brojRata: z.int().min(1).max(600) }).optional().describe("Samo uz kredit s jednakim ratama. Aldo tada sam računa koliko je ostalo"),
  oznaka: neobvezno(30).describe("Oznaka iz ulaganja_popis, kad se upisuje tržišna vrijednost tog ulaganja"), komada: z.int().positive().optional().describe("Uz oznaku: koliko je komada bilo na dan zadnje vrijednosti"), napomena: neobvezno(500),
});

export const radnjeOsobnihFinancija: Radnja[] = [
  alat("budzet_pregled", "Kućni proračun u mjesecu: primljeno, potrošeno i ušteđeno, po kategorijama uz plan i prosjek prethodna tri mjeseca, te računi sa stanjem. Bez mjeseca uzima zadnji s prometom", "GET", B, "cita",
    z.object({ tvrtkaId, mjesec: mjesec.optional() }), async (o, u) => {
      const stavke = await o.knjige.stavkeBudzeta(), p = await postavkeBudzeta(o.knjige);
      return { ...pregledBudzeta(stavke, p, u.mjesec ?? stavke[0]?.datum.slice(0, 7) ?? danas().slice(0, 7)), kategorije: p.kategorije, racuni: await racuniSaStanjem(o) };
    }),
  alat("budzet_stavke", "Promet s računa kućanstva. Odljev je negativan. izvor kaže tko je odabrao kategoriju", "GET", `${B}/stavke`, "cita",
    z.object({ tvrtkaId, od: datum, do: datum, kategorija: oznakaKategorije.optional(), bezKategorije: z.boolean().optional().describe("Samo ono što još treba rasporediti") }),
    async ({ knjige }, u) => (await knjige.stavkeBudzeta()).filter((s) => s.datum >= u.od && s.datum <= u.do && (!u.kategorija || s.kategorija === u.kategorija) && (!u.bezKategorije || !s.kategorija))),
  alat("budzet_postavke", "Kategorije kućnog proračuna s mjesečnim planom, i pravila: stavka u kojoj piše taj tekst ide u kategoriju", "GET", `${B}/postavke`, "cita", z.object({ tvrtkaId }), ({ knjige }) => postavkeBudzeta(knjige)),
  alat("budzet_izvod_ucitaj", "Dodaje u kućni proračun promet iz spremljenog dokumenta: camt.053 (XML), ili .csv i .xlsx iz banke. Što već postoji, ne dodaje se dvaput. Ako je trebaRacun, pitajte osobu koji je to račun, pa ponovite uz racunId ili noviRacun", "POST", `${B}/izvodi/ucitaj`, "predlaze",
    z.object({ tvrtkaId, dokumentId: z.uuid(), ...uzDatoteku }), ({ knjige, korisnik }, u) => ucitajIzvodBudzeta(knjige, korisnik.id, u.dokumentId, u)),
  alat("budzet_izvod_dodaj", "Dodaje u kućni proračun izvod koji Aldo ne zna pročitati, na primjer PDF. Prepišite sve stavke. Ako izvod ima početno i završno stanje, pošaljite ih, jer Aldo tada provjeri da nijedna stavka ne nedostaje", "POST", `${B}/izvodi`, "predlaze",
    z.object({
      tvrtkaId, iban: iban.optional(), ...uzDatoteku, od: datum, do: datum, pocetno: eura.optional(), zavrsno: eura.optional(), dokumentId: z.uuid().optional(),
      stavke: z.array(z.object({ datum, iznos: eura.refine((x) => x !== 0, "Iznos ne može biti nula").describe("Odljev je negativan"), partner: neobvezno(200), iban: neobvezno(40).describe("Račun druge strane"), poziv: neobvezno(50), opis: neobvezno(500), referenca: neobvezno(100) })).min(1).max(5000),
    }).refine((u) => (u.pocetno === undefined) === (u.zavrsno === undefined), "Pošaljite i početno i završno stanje, ili nijedno"),
    async ({ knjige, korisnik }, u) => {
      const ishod = await dodajIzvodBudzeta(knjige, korisnik.id, { iban: u.iban, od: u.od, do: u.do, pocetno: u.pocetno ?? null, zavrsno: u.zavrsno ?? null, stavke: u.stavke }, u);
      if (u.dokumentId && !ishod.trebaRacun) await knjige.oznaciDokument(u.dokumentId, { stanje: "spremljen", biljeska: "Izvod je u kućnom proračunu" });
      return ishod;
    }),
  alat("budzet_rasporedi", "Stavlja stavke kućnog proračuna u kategorije. Što je odabrala osoba, ne mijenja se. Iste stavke bez kategorije dobiju istu", "POST", `${B}/raspored`, "predlaze", raspored,
    ({ knjige, korisnik }, u) => rasporediBudzet(knjige, korisnik.vrsta === "osoba" ? "osoba" : "agent", u.stavke)),
  radnja("budzet_izvodi", "Izvodi učitani u kućni proračun", "GET", `${B}/izvodi`, "cita", z.object({ tvrtkaId }), ({ knjige }) => knjige.izvodiBudzeta()),
  radnja("budzet_izvod_obrisi", "Briše izvod iz kućnog proračuna i sav promet s njega", "POST", `${B}/izvodi/:izvodId/obrisi`, "knjizi", z.object({ tvrtkaId, izvodId: z.uuid() }), ({ knjige }, u) => knjige.obrisiIzvodBudzeta(u.izvodId)),
  radnja("budzet_racun_spremi", "Mijenja naziv računa u kućnom proračunu", "POST", `${B}/racuni/:racunId`, "knjizi", z.object({ tvrtkaId, racunId: z.uuid(), naziv: tekst(100) }), async ({ knjige }, u) => {
    const r = (await knjige.racuniBudzeta()).find((x) => x.id === u.racunId);
    if (!r) throw new Prekrsaj("KN007", "Račun ne postoji");
    await knjige.spremiRacunBudzeta({ ...r, naziv: u.naziv });
  }),
  radnja("budzet_stavka_dodaj", "Upisuje trošak ili prihod kojeg nema na izvodu, na primjer plaćen gotovinom", "POST", `${B}/stavke`, "knjizi",
    z.object({ tvrtkaId, datum, iznos: iznosStavke.describe("Odljev je negativan"), opis: tekst(500), kategorija: oznakaKategorije.optional(), racunId: z.uuid().optional().describe("Bez računa ide u gotovinu") }),
    async ({ knjige }, u) => {
      const p = await postavkeBudzeta(knjige), racuni = await knjige.racuniBudzeta();
      if (u.kategorija && !p.kategorije.some((k) => k.id === u.kategorija)) throw new Prekrsaj("KN007", `Kategorija ${u.kategorija} ne postoji`);
      if (u.racunId && !racuni.some((r) => r.id === u.racunId)) throw new Prekrsaj("KN007", "Račun ne postoji");
      const racunId = u.racunId ?? racuni.find((r) => !r.iban && r.naziv === GOTOVINA)?.id ?? await knjige.spremiRacunBudzeta({ naziv: GOTOVINA, iban: null });
      const s = { racunId, datum: u.datum, iznos: u.iznos, opis: u.opis }, k: Pick<StavkaBudzeta, "kategorija" | "izvor"> = u.kategorija ? { kategorija: u.kategorija, izvor: "osoba" } : odaberiKategoriju(s, p, new Map(), new Set());
      const id = await knjige.dodajStavkuBudzeta({ ...s, ...k });
      await rasporediPonovno(knjige);
      return { id };
    }),
  radnja("budzet_stavka_obrisi", "Briše stavku koju je osoba sama upisala", "POST", `${B}/stavke/:stavkaId/obrisi`, "knjizi", z.object({ tvrtkaId, stavkaId: z.uuid() }), ({ knjige }, u) => knjige.obrisiStavkuBudzeta(u.stavkaId)),
  radnja("budzet_postavke_spremi", "Sprema kategorije kućnog proračuna, mjesečni plan i pravila", "POST", `${B}/postavke`, "knjizi",
    z.object({
      tvrtkaId, kategorije: z.array(z.object({ id: oznakaKategorije.optional().describe("Bez oznake je nova kategorija"), naziv: tekst(60), vrsta: izbor<VrstaKategorije>(VRSTE_KATEGORIJA), plan: centi.min(0, "Plan ne može biti negativan").optional().describe("Mjesečno") })).min(1).max(100),
      pravila: z.array(z.object({ tekst: tekst(100).describe("Dio naziva ili opisa, bez obzira na velika slova i kvačice"), kategorija: oznakaKategorije.describe("Oznaka kategorije") })).max(500).default([]),
    }),
    async ({ knjige }, u) => {
      const p: PostavkeBudzeta = { kategorije: u.kategorije.map((k) => ({ ...k, id: k.id ?? randomUUID().slice(0, 8) })), pravila: u.pravila };
      provjeriPostavkeBudzeta(p);
      await knjige.spremiPostavkeBudzeta(p);
      return { rasporedeno: await rasporediPonovno(knjige) };
    }),

  alat("arhiv_popis", "Osobni arhiv: ugovori, jamstva, police, rješenja i isprave, s istekom i izvornicima. Izvornik čita dokument_procitaj", "GET", A, "cita", z.object({ tvrtkaId }), async ({ knjige }) => (await knjige.arhiv()).map((x) => ({ ...x, stanje: stanjeArhiva(x, danas()) }))),
  radnja("arhiv_spremi", "Dodaje ili mijenja zapis u osobnom arhivu", "POST", A, "knjizi", zapisArhiva, async ({ knjige, korisnik }, { tvrtkaId: _, ...x }) => {
    provjeriZapisArhiva(x as NoviZapisArhiva);
    return { id: await knjige.spremiUArhiv(x as NoviZapisArhiva & { id?: string; dokumenti: string[] }, korisnik.id) };
  }),
  radnja("arhiv_obrisi", "Briše zapis iz osobnog arhiva. Izvornici ostaju među dokumentima", "POST", `${A}/:zapisId/obrisi`, "knjizi", z.object({ tvrtkaId, zapisId: z.uuid() }), ({ knjige }, u) => knjige.obrisiIzArhiva(u.zapisId)),

  alat("neto_imovina", "Sve što osoba ima i duguje na jednom mjestu: računi, ulaganja, nekretnine, krediti i ostalo, s ukupnim iznosom i kretanjem kroz zadnjih dvanaest mjeseci. Ulaganja bez upisane tržišne vrijednosti vode se po nabavnoj", "GET", N, "cita",
    z.object({ tvrtkaId, naDan: datum.optional() }), async ({ knjige, nedostupni }, u) => ({ ...(await pregledNetoImovine(knjige, u.naDan ?? danas(), nedostupni)), upisano: await knjige.imovinaOsobe() })),
  radnja("neto_imovina_spremi", "Dodaje ili mijenja imovinu ili dug u pregledu imovine", "POST", N, "knjizi", imovina, async ({ knjige, korisnik }, { tvrtkaId: _, ...x }) => {
    provjeriImovinu(x as NovaImovina, danas());
    return { id: await knjige.spremiImovinuOsobe(x as NovaImovina & { id?: string }, korisnik.id) };
  }),
  radnja("neto_imovina_obrisi", "Briše imovinu ili dug iz pregleda imovine, sa svim ranijim vrijednostima", "POST", `${N}/:imovinaId/obrisi`, "knjizi", z.object({ tvrtkaId, imovinaId: z.uuid() }), ({ knjige }, u) => knjige.obrisiImovinuOsobe(u.imovinaId)),
];
const GOTOVINA = "Gotovina";
