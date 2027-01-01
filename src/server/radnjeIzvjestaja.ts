import { randomUUID } from "node:crypto";
import { z } from "zod";
import { godisnjiIzvjestaji, type GodisnjiIzvjestaji, POZICIJE, type PozicijaKonta, provjeriRaspored } from "../izvjestaji.ts";
import { type Knjige, Prekrsaj } from "../knjige.ts";
import { obrazacGfi } from "../obrasci/gfi.ts";
import { type Element, ispisPdf } from "../obrasci/ispis.ts";
import { obrazacPd } from "../obrasci/pd.ts";
import { pdXml, prijavaPd, provjeriPd, RUCNI_PD, type UnosPd } from "../pd.ts";
import { alat, centi, danas, konto, oib, pdf, type Radnja, radnja, sada, T, tekst, tvrtkaId } from "./radnja.ts";

const I = `${T}/izvjestaji`, D = `${T}/porez-na-dobit/:godina`, uGodini = { tvrtkaId, godina: z.coerce.number().int().min(2000).max(2100) };
const podaciTvrtke = async (k: Knjige) => (await k.postavke()) ?? (() => { throw new Prekrsaj("KN004", "Prvo ispunite podatke tvrtke"); })();
const pocetak = z.string().trim().regex(/^\d{1,8}$/, "Početak konta ima od 1 do 8 znamenki");
const redak = z.enum(RUCNI_PD, "Taj redak ne postoji ili se sam računa");
const zaAgenta = (g: GodisnjiIzvjestaji) => ({
  naDan: g.naDan, upozorenja: g.upozorenja, nerasporedeno: g.nerasporedeno,
  pozicije: POZICIJE.filter((p) => g.tekuca[p.id] || g.prethodna[p.id]).map((p) => ({ izvjestaj: p.dio, oznaka: p.oznaka, naziv: p.naziv, tekucaGodina: { iznos: g.tekuca[p.id] ?? 0 }, prethodnaGodina: { iznos: g.prethodna[p.id] ?? 0 } })),
});

const broj = z.number().min(-100_000).max(100_000), boja = z.string().regex(/^#[0-9a-f]{6}$/);
const element: z.ZodType<Element> = z.discriminatedUnion("v", [
  z.object({ v: z.literal("t"), x: broj, y: broj, t: z.string().max(2000), vel: z.number().min(1).max(100), tezina: z.number().min(100).max(900), boja, d: broj.optional(), z: z.boolean().optional(), s: broj.optional() }),
  z.object({ v: z.literal("r"), x: broj, y: broj, w: broj, h: broj, boja }),
  z.object({ v: z.literal("p"), p: z.string().max(200_000).regex(/^[\d\s.,a-z-]*$/i), m: z.tuple([broj, broj, broj, broj, broj, broj]), boja }),
]);

export const radnjeIzvjestaja: Radnja[] = [
  alat("godisnji_izvjestaji", "Bilanca i račun dobiti i gubitka po propisanim pozicijama, tekuća i prethodna godina, iz glavne knjige", "GET", `${I}/:godina/pozicije`, "cita", z.object(uGodini), async ({ knjige }, u) => zaAgenta(await godisnjiIzvjestaji(knjige, u.godina, danas()))),
  radnja("izvjestaji_godine", "Bilanca i račun dobiti i gubitka s kontima iz kojih su nastali", "GET", `${I}/:godina`, "cita", z.object(uGodini), ({ knjige }, u) => godisnjiIzvjestaji(knjige, u.godina, danas())),
  radnja("izvjestaj_obrazac", "Bilanca ili račun dobiti i gubitka kao PDF", "GET", `${I}/:godina/obrazac`, "cita", z.object({ ...uGodini, vrsta: z.enum(["bilanca", "rdg"]) }),
    async ({ knjige, korisnik }, u) => pdf(`${u.vrsta === "bilanca" ? "Bilanca" : "RDG"}-${u.godina}`, await obrazacGfi(u.vrsta, await godisnjiIzvjestaji(knjige, u.godina, danas()), await podaciTvrtke(knjige), korisnik.ime))),
  radnja("izvjestaj_raspored", "Klijentove izmjene rasporeda konta po pozicijama", "GET", `${I}/raspored/konta`, "cita", z.object({ tvrtkaId }), ({ knjige }) => knjige.rasporedIzvjestaja()),
  radnja("izvjestaj_raspored_spremi", "Zamjenjuje izmjene rasporeda konta po pozicijama", "POST", `${I}/raspored/konta`, "knjizi", z.object({ tvrtkaId, raspored: z.array(z.object({ konto: pocetak, pozicija: z.string().max(60), suprotno: z.string().max(60).optional() })).max(1000) }),
    async ({ knjige }, u) => {
      provjeriRaspored(u.raspored as PozicijaKonta[]);
      await knjige.spremiRasporedIzvjestaja(u.raspored as PozicijaKonta[]);
    }),

  alat("pd_prijava", "Prijava poreza na dobit po redcima Obrasca PD", "GET", D, "cita", z.object(uGodini), ({ knjige }, u) => prijavaPd(knjige, u.godina, danas())),
  radnja("pd_spremi", "Sprema ručne podatke prijave poreza na dobit", "POST", D, "knjizi", z.object({
    ...uGodini, sifraDjelatnosti: z.string().trim().max(5), brojZaposlenih: z.int().min(0).max(999_999).nullable(), iznosi: z.partialRecord(redak, centi),
    konta: z.array(z.object({ redak, konto: konto.shape.broj, posto: z.number().min(0, "Postotak je od 0 do 100").max(100, "Postotak je od 0 do 100") })).max(200),
    gubici: z.array(z.object({ godina: z.int(), iznos: centi.min(1, "Upišite iznos gubitka bez predznaka") })).max(10),
    darovanja: z.object({ opca: centi.min(0), hrana: centi.min(0), primatelji: z.array(z.object({ naziv: tekst(128), oib, iznos: centi.min(0) })).max(100), priznato: centi.min(0).nullable() }),
    povrat: z.enum(["racun", "predujam"]).nullish().describe("Razlika za povrat od 2026.: na račun tvrtke ili kao predujam za sljedeće razdoblje"),
  }), async ({ knjige, korisnik }, { tvrtkaId: _, godina, ...u }) => {
    provjeriPd(u as UnosPd, godina);
    await knjige.spremiUnosPd(godina, u as UnosPd, korisnik.id);
  }),
  radnja("pd_obrazac", "Obrazac PD kao PDF", "GET", `${D}/obrazac`, "cita", z.object(uGodini), async ({ knjige }, u) => {
    const d = await prijavaPd(knjige, u.godina, danas());
    return pdf(`PD-${u.godina}`, await obrazacPd(d, await podaciTvrtke(knjige), !d.spremljeno));
  }),
  radnja("pd_datoteka", "Prijava poreza na dobit kao XML za ePoreznu", "GET", `${D}/datoteka`, "knjizi", z.object(uGodini), async ({ knjige, korisnik }, u) => {
    const d = await prijavaPd(knjige, u.godina, danas());
    if (d.do >= danas()) throw new Prekrsaj("KN004", "Godina još traje, pa se iznosi mogu promijeniti");
    if (!d.spremljeno) throw new Prekrsaj("KN004", "Prvo pregledajte i spremite podatke prijave");
    return { naziv: `PD-${u.godina}.xml`, sadrzaj: pdXml(d, await podaciTvrtke(knjige), { id: randomUUID(), vrijeme: sada(), autor: korisnik.ime }) };
  }),

  radnja("ispis_pdf", "Ispis ekrana koji nema propisani obrazac, kao PDF", "POST", `${T}/ispis`, "cita", z.object({ tvrtkaId, naslov: tekst(200), stranice: z.array(z.array(element).max(20_000)).min(1).max(1000, "Ispis ima najviše 1000 stranica. Skratite razdoblje") }),
    async (_, u) => pdf(u.naslov, await ispisPdf(u.naslov, u.stranice))),
];
