import { z } from "zod";
import { nabaveBezSredstva, PRAG, pripremiAmortizaciju, pripremiIzlaz, proknjiziAmortizaciju, proknjiziIzlaz, provjeriSredstvo, RAZLOZI, type RazlogIzlaza, registar, SKUPINE, type Skupina } from "../imovina.ts";
import type { Knjige } from "../knjige.ts";
import { dopunaId, opusti, razvrstaj, uzDopune, UZ_DOPUNU } from "./dopune.ts";
import { alat, centi, datum, eura, konto, neobvezno, type Radnja, radnja, T, tekst, tvrtkaId } from "./radnja.ts";

const I = `${T}/imovina`, brojKonta = konto.shape.broj;
const mjesec = z.string().trim().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Mjesec pišite kao 2026-12").describe("Mjesec kao 2026-12");
const sredstvo = (iznos: z.ZodType<number>, stopa: z.ZodType<number>) => ({
  inventarniBroj: tekst(30), naziv: tekst(300),
  skupina: z.enum(Object.keys(SKUPINE) as [Skupina, ...Skupina[]]).describe(`Porezna skupina: ${Object.entries(SKUPINE).map(([k, s]) => `${k} = ${s.naziv}, ${s.stopa / 100} %`).join("; ")}. Stopa se smije podvostručiti`),
  datumNabave: datum, datumUporabe: datum.optional().describe("Amortizacija počinje prvog dana sljedećeg mjeseca. Bez datuma se ne obračunava"),
  nabavna: iznos.describe("Nabavna vrijednost, s PDV-om koji se ne može odbiti"), godisnjaStopa: stopa.describe("Godišnja stopa amortizacije u postocima"),
  konto: brojKonta.describe("Konto nabavne vrijednosti"), kontoIspravka: brojKonta.optional().describe("Konto ispravka vrijednosti"), kontoAmortizacije: brojKonta.optional().describe("Konto troška amortizacije"),
  ranijeOtpisano: iznos.optional().describe("Koliko je otpisano u drugom programu"), ranijeDo: mjesec.optional().describe("Zadnji mjesec obračunat u drugom programu, kao 2025-12"),
  racunId: z.uuid().optional(), stavkaRacuna: z.int().min(1).optional().describe("Redni broj stavke ulaznog računa, iz imovina_nabave"), mjesto: neobvezno(200), napomena: neobvezno(1000),
});
const novoSredstvo = z.object({ id: z.uuid().optional(), ...sredstvo(eura, eura.refine((x) => x >= 0 && x <= 10_000, "Stopa je od 0 do 100")) });
const izlazak = z.object({
  tvrtkaId, sredstvoId: z.uuid(), datum, razlog: z.enum(Object.keys(RAZLOZI) as [RazlogIzlaza, ...RazlogIzlaza[]]), konto: brojKonta.optional(), napomena: neobvezno(500),
});
const provjeriSve = async (knjige: Knjige, s: Parameters<typeof provjeriSredstvo>[0][]) => {
  const konta = new Set((await knjige.konta()).map((k) => k.broj));
  for (const x of s) provjeriSredstvo(x, konta);
};

export const radnjeImovine: Radnja[] = [
  alat("imovina_popis", "Popis dugotrajne imovine na zadani dan: nabavna, otpisana i sadašnja vrijednost, uz usporedbu s glavnom knjigom", "GET", I, "cita", z.object({ tvrtkaId, naDan: datum }),
    ({ knjige }, u) => registar(knjige, u.naDan)),
  alat("imovina_nabave", "Stavke ulaznih računa na kontima razreda 0 koje još nisu u popisu imovine", "GET", `${I}/nabave`, "cita", z.object({ tvrtkaId }), ({ knjige }) => nabaveBezSredstva(knjige)),
  alat("imovina_knjizenja", "Obračuni amortizacije i izlazi imovine", "GET", `${I}/knjizenja`, "cita", z.object({ tvrtkaId }), ({ knjige }) => knjige.knjizenjaImovine()),
  alat("amortizacija_pripremi", "Obračun amortizacije do kraja zadanog mjeseca, po sredstvu. Ništa se ne knjiži", "GET", `${I}/amortizacija`, "cita", z.object({ tvrtkaId, mjesec }),
    ({ knjige }, u) => pripremiAmortizaciju(knjige, u.mjesec)),
  alat("sredstva_predlozi", `Predlaže nova sredstva za popis imovine, na primjer iz računa ili iz drugog programa. Osoba ih potvrđuje. Uz id mijenja prijedlog koji još nije potvrđen. Predmet do ${PRAG / 100} eura ne mora biti dugotrajna imovina. ${UZ_DOPUNU}`,
    "POST", `${I}/prijedlozi`, "predlaze", z.object({ tvrtkaId, sredstva: z.array(opusti(novoSredstvo).extend({ dopunaId })).min(1).max(1000) }),
    async ({ knjige, korisnik }, u) => {
      const { puni, spremi } = await razvrstaj(knjige, korisnik.id, "sredstvo", novoSredstvo, u.sredstva);
      await provjeriSve(knjige, puni);
      const sredstva = puni.length ? await knjige.spremiSredstva(puni, korisnik.id) : [];
      return uzDopune({ sredstva }, await spremi());
    }),
  radnja("sredstvo_spremi", "Dodaje ili mijenja sredstvo", "POST", `${I}/sredstva`, "knjizi", z.object({ tvrtkaId, id: z.uuid().optional(), ...sredstvo(centi, z.int().min(0).max(10_000)) }),
    async ({ knjige, korisnik }, { tvrtkaId: _, ...s }) => {
      await provjeriSve(knjige, [s]);
      return { id: (await knjige.spremiSredstva([s], korisnik.id, korisnik.id))[0] };
    }),
  radnja("sredstva_potvrdi", "Potvrđuje predložena sredstva", "POST", `${I}/potvrdi`, "knjizi", z.object({ tvrtkaId, sredstva: z.array(z.uuid()).min(1).max(10_000) }), ({ knjige, korisnik }, u) => knjige.potvrdiSredstva(u.sredstva, korisnik.id)),
  radnja("sredstvo_obrisi", "Briše sredstvo koje nema knjiženja", "POST", `${I}/sredstva/:sredstvoId/obrisi`, "knjizi", z.object({ tvrtkaId, sredstvoId: z.uuid() }), ({ knjige }, u) => knjige.obrisiSredstvo(u.sredstvoId)),
  radnja("amortizacija_proknjizi", "Knjiži amortizaciju do kraja zadanog mjeseca", "POST", `${I}/amortizacija`, "knjizi", z.object({ tvrtkaId, mjesec, ukupno: centi }),
    ({ knjige, korisnik }, u) => proknjiziAmortizaciju(knjige, korisnik.id, u.mjesec, u.ukupno)),
  alat("izlaz_pripremi", "Pokazuje knjiženje izlaza sredstva, ali ga ne knjiži", "GET", `${I}/sredstva/:sredstvoId/izlaz`, "cita", izlazak,
    async ({ knjige }, u) => {
      const { sredstvo: _, ...p } = await pripremiIzlaz(knjige, u);
      return p;
    }),
  radnja("izlaz_proknjizi", "Isknjižava sredstvo", "POST", `${I}/sredstva/:sredstvoId/izlaz`, "knjizi", izlazak, ({ knjige, korisnik }, u) => proknjiziIzlaz(knjige, korisnik.id, u)),
];
