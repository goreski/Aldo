import { z } from "zod";
import {
  izracunajNajam, JEDINICE, type Jedinica, KATEGORIJE_TURIZMA, type KategorijaTurizma, type Najam, type NovaNekretnina, type NoviPrimitak, type NoviUgovor, provjeriNekretninu, provjeriPrimitak, provjeriUgovor, stanjeUgovora, VRSTE_NEKRETNINA, type VrstaNekretnine, type ZapisNajma,
} from "../najam.ts";
import { type Knjige, Prekrsaj } from "../knjige.ts";
import type { VrstaDopune } from "../dopune.ts";
import { dopunaId, opusti, razvrstaj, uzDopune, UZ_DOPUNU } from "./dopune.ts";
import { alat, centi, danas, datum, eura, neobvezno, oib, type Radnja, radnja, T, tekst, tvrtkaId } from "./radnja.ts";

const N = `${T}/najam`, izbor = <K extends string>(o: Record<K, string>) => z.enum(Object.keys(o) as [K, ...K[]]);
const cijeli = (najvise: number) => z.int().min(0).max(najvise), godina = z.coerce.number().int().min(2016).max(2100);
const imena = (o: Record<string, string>) => Object.entries(o).map(([k, v]) => `${k} = ${v}`).join(", ");

const oblici = (iznos: z.ZodType<number>) => {
  const najmanje0 = iznos.refine((x) => x >= 0, "Iznos ne može biti negativan");
  return {
    nekretnina: z.object({
      naziv: tekst(100).describe("Kratak naziv po kojem se nekretnina prepoznaje, na primjer Apartman More"), vrsta: izbor<VrstaNekretnine>(VRSTE_NEKRETNINA), adresa: neobvezno(200), mjesto: tekst(100).describe("Općina ili grad u kojem je nekretnina, jer njima pripada porez"),
      mojUdio: iznos.optional().describe("Udio osobe u najamnini u postocima, na primjer 50 kod dva suvlasnika. Bez podatka je 100"),
      turizam: z.object({
        odobreno: datum.describe("Dan rješenja o odobrenju"), prestanak: datum.optional().describe("Dan prestanka odobrenja"), jedinica: izbor<Jedinica>(JEDINICE), kategorija: izbor(KATEGORIJE_TURIZMA as Record<KategorijaTurizma, string>).describe("Kategorija mjesta iz odluke o razvrstavanju turističkih mjesta, a ne broj zvjezdica"),
        obroci: z.boolean().default(false).describe("Turistička pristojba i članarina plaćaju se u tri obroka"),
        godine: z.array(z.object({
          godina: z.int().min(2016).max(2100), kreveti: cijeli(1000).describe("Glavni kreveti ili smještajne jedinice iz rješenja, po kojima se plaća porez"), pomocni: cijeli(1000).default(0).describe("Pomoćni kreveti"),
          pausal: najmanje0.optional().describe("Godišnji paušalni porez po krevetu iz odluke općine ili grada"), pristojba: najmanje0.optional().describe("Godišnja turistička pristojba po krevetu iz odluke županije"), clanarina: najmanje0.optional().describe("Godišnja članarina turističkoj zajednici po krevetu, samo ako nije uobičajena"),
        })).max(50).describe("Vrijedi od te godine dok se ne upiše novija"),
      }).optional().describe("Samo ako se nekretnina iznajmljuje turistima u domaćinstvu"),
      napomena: neobvezno(500),
    }),
    ugovor: z.object({
      nekretninaId: z.uuid().describe("Id iz najam_popis ili iz odgovora na nekretnine_predlozi"), najmoprimac: tekst(200), oib: oib.optional(), sklopljen: datum.describe("Dan potpisa ugovora"), od: datum.describe("Prvi dan najma"), do: datum.optional().describe("Zadnji dan najma. Izostavite ako je na neodređeno"),
      najamnina: iznos.describe("Mjesečno za cijelu nekretninu, bez režija"), danPlacanja: z.int().min(1).max(31).describe("Dan u mjesecu do kojeg se plaća"), polog: najmanje0.optional(),
      ovjeren: z.boolean().describe("Ugovor je ovjerio ili solemnizirao javni bilježnik, koji ga tada sam dostavlja Poreznoj upravi"), promjene: z.array(z.object({ od: datum, iznos })).max(100).default([]).describe("Nove najamnine s danom od kojeg vrijede"),
      dokumentId: z.uuid().optional().describe("Ugovor iz dokumenata"), napomena: neobvezno(500),
    }),
    najamnina: z.object({ ugovorId: z.uuid().describe("Id ugovora iz najam_popis"), datum: datum.describe("Dan uplate"), iznos, opis: neobvezno(200), referenca: neobvezno(100).describe("Oznaka uplate iz banke. Ista se ne može upisati dvaput") }),
    gost: z.object({ nekretninaId: z.uuid().describe("Id iz najam_popis"), vrsta: z.enum(["gost", "provizija"]).describe("gost = račun izdan gostu, provizija = račun strane platforme za posredovanje"), datum: datum.describe("Dan računa"), oznaka: neobvezno(50).describe("Broj računa. Kod računa gostu je obavezan"), iznos: iznos.describe("Puni iznos računa. Storno računa gostu ima minus"), opis: neobvezno(200) }),
  };
};
const zaAgenta = oblici(eura), zaOsobu = oblici(centi);
type Oblici = typeof zaOsobu;

const nekretnina = ({ mojUdio = 10_000, ...x }: z.infer<Oblici["nekretnina"]>): ZapisNajma => { const podaci = { ...x, mojUdio } as NovaNekretnina; provjeriNekretninu(podaci); return { vrsta: "nekretnina", podaci }; };
const primitak = (podaci: NoviPrimitak): ZapisNajma => { provjeriPrimitak(podaci, danas()); return { vrsta: "primitak", podaci }; };
const najamnina = ({ ugovorId, ...x }: z.infer<Oblici["najamnina"]>) => primitak({ vrsta: "najamnina", zaId: ugovorId, ...x });
const gost = ({ nekretninaId, ...x }: z.infer<Oblici["gost"]>) => primitak({ zaId: nekretninaId, ...x });
async function ugovor(knjige: Knjige, u: z.infer<Oblici["ugovor"]>): Promise<ZapisNajma> {
  provjeriUgovor(u as NoviUgovor);
  if (u.dokumentId && !(await knjige.dokumenti()).some((d) => d.id === u.dokumentId)) throw new Prekrsaj("KN007", "Dokument ne postoji");
  return { vrsta: "ugovor", podaci: u as NoviUgovor };
}
async function saTurizmom(knjige: Knjige, id: string[]) {
  const nema = (await knjige.najam()).nekretnine.find((n) => id.includes(n.id) && !n.turizam);
  if (nema) throw new Prekrsaj("KN004", `${nema.naziv}: prvo upišite podatke o turističkom najmu`);
}

function predlozi<K extends keyof Oblici>(ime: string, opis: string, polje: string, vrsta: VrstaDopune, oblik: K, uZapise: (knjige: Knjige, x: z.infer<Oblici[K]>[]) => Promise<ZapisNajma[]>): Radnja {
  const shema = zaAgenta[oblik] as z.ZodObject;
  return alat(ime, `${opis} ${UZ_DOPUNU}`, "POST", `${N}/prijedlozi/${polje}`, "predlaze", z.object({ tvrtkaId, [polje]: z.array(opusti(shema).extend({ dopunaId })).min(1).max(1000) }), async ({ knjige, korisnik }, u) => {
    const { puni, spremi } = await razvrstaj(knjige, korisnik.id, vrsta, shema, (u as unknown as Record<string, Record<string, unknown>[]>)[polje]!);
    const id = puni.length ? await knjige.spremiNajam(await uZapise(knjige, puni as z.infer<Oblici[K]>[]), korisnik.id) : [];
    return uzDopune({ [polje]: id }, await spremi());
  });
}
function spremi<K extends keyof Oblici>(ime: string, opis: string, put: string, oblik: K, uZapis: (knjige: Knjige, x: z.infer<Oblici[K]>) => Promise<ZapisNajma>): Radnja {
  return radnja(ime, opis, "POST", `${N}/${put}`, "knjizi", z.object({ tvrtkaId, id: z.uuid().optional(), ...(zaOsobu[oblik] as z.ZodObject).shape }), async ({ knjige, korisnik }, { tvrtkaId: _, id, ...x }) =>
    ({ id: (await knjige.spremiNajam([{ ...(await uZapis(knjige, x as z.infer<Oblici[K]>)), id: id as string | undefined }], korisnik.id, korisnik.id))[0] }));
}

const popis = ({ nekretnine, ugovori, primici }: Najam, bezOiba: boolean) => ({
  nekretnine, primici,
  ugovori: ugovori.map((u) => { const { mjeseci: _, ...stanje } = stanjeUgovora(u, primici, danas()); return { ...u, ...(bezOiba ? { oib: undefined } : {}), stanje }; }),
});

export const radnjeNajma: Radnja[] = [
  alat("najam_popis", "Nekretnine, ugovori o najmu i primici od najma pojedinca: uplaćene najamnine, računi gostima i provizije platformi", "GET", N, "cita", z.object({ tvrtkaId }), async ({ knjige, korisnik }) => popis(await knjige.najam(), korisnik.vrsta === "agent" && !korisnik.osobni)),
  alat("najam_godina", "Najam u godini: primici, priznati izdaci, dohodak i porez za dugoročni i turistički najam, te rokovi s iznosima. Oba su dohotka konačna i ne ulaze u godišnji porez na dohodak", "GET", `${N}/godina`, "cita", z.object({ tvrtkaId, godina }), async ({ knjige }, u) => izracunajNajam(await knjige.najam(), u.godina)),
  predlozi("nekretnine_predlozi", `Predlaže nekretnine koje osoba iznajmljuje. Vrste: ${imena(VRSTE_NEKRETNINA)}. Za turistički najam prenesite podatke iz rješenja o odobrenju i odluka općine i županije.`, "nekretnine", "nekretnina", "nekretnina", async (_, x) => x.map(nekretnina)),
  predlozi("ugovori_najma_predlozi", "Predlaže ugovore o dugoročnom najmu. Nekretnina mora već biti upisana ili predložena.", "ugovori", "najam", "ugovor", (knjige, x) => Promise.all(x.map((u) => ugovor(knjige, u)))),
  predlozi("najamnine_predlozi", "Predlaže uplaćene najamnine, na primjer iz izvoda banke. Uplate zatvaraju najstarije neplaćene mjesece. Režije i polog ne upisujte.", "najamnine", "najamnina", "najamnina", async (_, x) => x.map(najamnina)),
  predlozi("gosti_predlozi", "Predlaže račune izdane gostima i provizije stranih platformi. Ne izdaje račune.", "racuni", "gost", "gost", async (knjige, x) => { await saTurizmom(knjige, x.map((y) => y.nekretninaId)); return x.map(gost); }),
  spremi("nekretnina_spremi", "Dodaje ili mijenja nekretninu za najam", "nekretnine", "nekretnina", async (_, x) => nekretnina(x)),
  spremi("ugovor_najma_spremi", "Dodaje ili mijenja ugovor o najmu", "ugovori", "ugovor", ugovor),
  spremi("najamnina_spremi", "Dodaje ili mijenja uplaćenu najamninu", "najamnine", "najamnina", async (_, x) => najamnina(x)),
  spremi("gost_spremi", "Dodaje ili mijenja račun gostu ili proviziju platforme", "racuni", "gost", async (knjige, x) => { await saTurizmom(knjige, [x.nekretninaId]); return gost(x); }),
  radnja("najam_potvrdi", "Potvrđuje predložene nekretnine, ugovore i primitke od najma", "POST", `${N}/potvrdi`, "knjizi", z.object({ tvrtkaId, zapisi: z.array(z.uuid()).min(1).max(5000) }), ({ knjige, korisnik }, u) => knjige.potvrdiNajam(u.zapisi, korisnik.id)),
  radnja("najam_obrisi", "Briše nekretninu, ugovor o najmu ili primitak", "POST", `${N}/:zapisId/obrisi`, "knjizi", z.object({ tvrtkaId, zapisId: z.uuid() }), ({ knjige }, u) => knjige.obrisiNajam(u.zapisId)),
];
