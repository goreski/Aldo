import { randomUUID } from "node:crypto";
import { z } from "zod";
import { type Joppd, joppdTekst, joppdXml, oznakaIzvjesca, type Podnositelj, sastaviJoppd, type VrstaIzvjesca } from "../joppd.ts";
import { obrazacJoppd } from "../obrasci/joppd.ts";
import { type Knjige, Prekrsaj } from "../knjige.ts";
import {
  INVALIDNOST, type Invalidnost, izracunajObracun, type KontaPlace, NAJVISE_DJECE, NAZIVI_KONTA, NEOPOREZIVO, jeRadnik, type Osoba, osobniOdbitak, type Placa, PRAZNA_PLACA, type PodaciOsobe, type PodaciRadnika, proknjiziPlacu, provjeriRadnika, type Radnik, type RedPlace, type UlazPlace,
  stavkePlace, type Uloga, ULOGE, uobicajeno, zbrojevi,
} from "../place.ts";
import { provjeriKadrovske } from "../kadrovska.ts";
import { VRSTE_ISPLATA } from "../isplate.ts";
import { rokoviJoppd } from "../rokovi.ts";
import { MODULI } from "../moduli.ts";
import { type Korisnik, Odbijeno } from "../ured.ts";
import { dopunaId, opusti, razvrstaj, uzDopune, UZ_DOPUNU } from "./dopune.ts";
import { alat, centi, datum, eposta, eura, konto, neobvezno, oib, danas, pdf, type Radnja, radnja, sada, T, tekst, tvrtkaId } from "./radnja.ts";
import { joppdZaAgenta, NAJVISE_REDAKA, provjeriOsobne } from "./joppdZaAgenta.ts";
import { kadrovski } from "./radnjeKadrovske.ts";
import { iban } from "./radnjeRacuna.ts";

const P = `${T}/place`, R = `${T}/radnici`, O = `${T}/osobe`, brojKonta = konto.shape.broj;
const mjesec = z.string().trim().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Mjesec pišite kao 2026-12").describe("Mjesec za koji je plaća, kao 2026-12");
const opcina = z.string().trim().regex(/^\d{5}$/, "Šifra općine ima 5 znamenki").describe("Šifra općine ili grada za JOPPD, 5 znamenki");
const vece = (iznos: z.ZodType<number>) => iznos.refine((x) => x > 0, "Iznos mora biti veći od nule");
const dodaci = (iznos: z.ZodType<number>) => ({
  neoporezivo: z.array(z.object({ sifra: z.enum(Object.keys(NEOPOREZIVO) as [string, ...string[]]).describe(`Šifra JOPPD: ${Object.entries(NEOPOREZIVO).map(([k, n]) => `${k} = ${n.naziv}`).join("; ")}`), iznos: vece(iznos) })).max(20),
  obustave: z.array(z.object({ opis: tekst(200), iznos: vece(iznos) })).max(20).describe("Dio neto plaće koji ide nekom drugom, na primjer rata kredita"),
});
const satiObracuna = {
  prekovremeni: z.int().min(0).max(400).optional().describe("Prekovremeni sati, dio plaćenih"), bolovanje: z.int().min(0).max(400).optional().describe("Bolovanje na teret poslodavca, dio sati bez rada"),
};
const osobno = {
  sifra: tekst(20).describe("Evidencijski broj osobe"), ime: tekst(100), prezime: tekst(100), oib, datumRodenja: datum.optional(), adresa: neobvezno(300), email: eposta.max(200).optional(), telefon: neobvezno(50),
  uloge: z.array(z.enum(Object.keys(ULOGE) as [Uloga, ...Uloga[]])).max(10).optional().describe(`Veza s tvrtkom osim zaposlenja: ${Object.entries(ULOGE).map(([k, n]) => `${k} = ${n}`).join("; ")}`),
};
const zaposlenje = { radnoMjesto: neobvezno(200), zaposlenOd: datum, zaposlenDo: datum.optional(), tjedniSati: z.int().min(1).max(40) };
const zaPlacu = (iznos: z.ZodType<number>, stopa: z.ZodType<number>) => {
  const d = dodaci(iznos);
  return {
    opcina, opcinaRada: opcina, iban: iban.optional(), bruto: vece(iznos).describe("Mjesečna bruto plaća"), osnovna: vece(iznos).optional().describe("Osnovna ili ugovorena plaća za cijeli mjesec, bez dodataka. Prazno kad je jednaka bruto plaći"),
    nizaStopa: stopa.describe("Niža stopa poreza na dohodak prema prebivalištu, u postocima"), visaStopa: stopa.describe("Viša stopa poreza, u postocima"),
    drugiStup: z.boolean().describe("Osiguran i u II. mirovinskom stupu"), porezna: z.boolean().describe("Porezna kartica je kod ovog poslodavca"),
    djece: z.int().min(0).max(NAJVISE_DJECE), uzdrzavanih: z.int().min(0).max(10).describe("Uzdržavani članovi bez djece"), invalidnost: z.enum(Object.keys(INVALIDNOST) as [Invalidnost, ...Invalidnost[]]),
    polaPoreza: z.boolean().default(false).describe("Prebiva u jedinici I. skupine razvijenosti ili u Vukovaru"), bezZdravstvenogDo: datum.optional().describe("Mlada osoba: do kada se ne plaća zdravstveno"),
    kodDrugih: iznos.optional().describe("Mjesečna bruto plaća kod drugih poslodavaca, prema izjavi"), neoporezivo: d.neoporezivo.default([]).describe("Ponavlja se svaki mjesec"), obustave: d.obustave.default([]), napomena: neobvezno(1000),
  };
};
const isplata = z.object({ iban: iban.optional(), opcina: opcina.optional() });
const postotak = z.int().min(0).max(10_000);
const placa = z.object(zaPlacu(centi, postotak));
const razdvoji = <R extends PodaciOsobe>(r: R) => {
  const dio = (za: boolean) => Object.fromEntries(Object.entries(r).filter(([k]) => k in placa.shape === za));
  return { placa: dio(true) as z.infer<typeof placa>, ostalo: dio(false) as Omit<R, keyof z.infer<typeof placa>> };
};
const novaOsoba = z.object({ ...osobno, ...isplata.shape });
const noviRadnik = z.object({ id: z.uuid().optional(), ...osobno, ...zaposlenje, ...zaPlacu(eura, eura.refine((x) => x >= 0 && x <= 10_000, "Stopa je od 0 do 100")) });
const konta = z.object(Object.fromEntries(Object.keys(NAZIVI_KONTA).map((k) => [k, brojKonta])) as Record<keyof KontaPlace, typeof brojKonta>);

const zaAgenta = (r: PodaciRadnika, sPlacom = true) => ({
  sifra: r.sifra, radnoMjesto: r.radnoMjesto, zaposlenOd: r.zaposlenOd, zaposlenDo: r.zaposlenDo, tjedniSati: r.tjedniSati, ...(sPlacom && {
    bruto: r.bruto, osnovna: r.osnovna, nizaStopa: r.nizaStopa, visaStopa: r.visaStopa, odbitak: osobniOdbitak(r),
    neoporezivo: r.neoporezivo, obustave: r.obustave.map((o) => ({ iznos: o.iznos })),
  }),
});
const vidiRadnika = (k: Korisnik, r: Radnik, sPlacom: boolean) => (k.vrsta !== "osoba" ? { id: r.id, potvrden: r.potvrden, ...zaAgenta(r, sPlacom) } : sPlacom ? r : razdvoji(r).ostalo);
const vidiOsobu = (k: Korisnik, o: Osoba, sPlacom: boolean) => (jeRadnik(o) ? { ...vidiRadnika(k, o as Radnik, sPlacom), ...(k.vrsta !== "osoba" && { zaposlen: true, uloge: o.uloge }) }
  : k.vrsta !== "osoba" ? { id: o.id, potvrden: o.potvrden, sifra: o.sifra, zaposlen: false, uloge: o.uloge } : sPlacom ? o : razdvoji(o).ostalo);
const vidiRed = (k: Korisnik, { bolovanje, ...r }: RedPlace) => (k.vrsta === "osoba" ? { ...r, bolovanje } : { ...r, radnik: zaAgenta(r.radnik), obustave: r.obustave.map((o) => ({ iznos: o.iznos })) });

const nadji = async (knjige: Knjige, id: string): Promise<Placa> => {
  const p = (await knjige.place()).find((x) => x.id === id);
  if (!p) throw new Prekrsaj("KN007", "Obračun ne postoji");
  return p;
};
const redak = (p: Placa) => ({ id: p.id, mjesec: p.mjesec, datumIsplate: p.datumIsplate, predlozio: p.predlozio, odAgenta: p.odAgenta, temeljnica: p.temeljnica, storniran: p.storniran, radnika: p.ulaz.length, ukupno: p.redovi && zbrojevi(p.redovi) });
export const zapis = z.enum(["txt", "xml"]).default("txt");
export const joppdDatoteka = (naziv: string, z: "txt" | "xml", j: Joppd, p: Podnositelj, autor: string) => {
  const izdanje = { id: randomUUID(), vrijeme: sada(), autor };
  return { naziv: `${naziv}.${z}`, sadrzaj: z === "xml" ? joppdXml(j, p, izdanje) : joppdTekst(j, p, { podnositelj: p }, izdanje) };
};
const ekranJoppd = (id: string, dan: string) => `#/t/${id}/place/joppd:${dan}`;
async function podnositelj(knjige: Knjige): Promise<Podnositelj | null> {
  const [tvrtka, postavke] = [await knjige.postavke(), await knjige.postavkePlaca()];
  return tvrtka && postavke && { naziv: tvrtka.naziv, oib: tvrtka.oib, ...postavke.podnositelj };
}
async function zaPredaju(knjige: Knjige, u: { datum: string; vrsta: number }): Promise<{ j: Joppd; podnositelj: Podnositelj }> {
  const [tvrtka, postavke] = [await knjige.postavke(), await knjige.postavkePlaca()];
  if (!tvrtka) throw new Prekrsaj("KN004", "Prvo upišite podatke tvrtke");
  if (!postavke) throw new Prekrsaj("KN004", "Prvo upišite podatke podnositelja u postavkama plaća");
  return { j: sastaviJoppd(await knjige.place(), await knjige.putni(), await knjige.isplate(), u.datum, u.vrsta as VrstaIzvjesca, danas()), podnositelj: { naziv: tvrtka.naziv, oib: tvrtka.oib, ...postavke.podnositelj } };
}
const izvjesce = z.object({ tvrtkaId, datum, vrsta: z.coerce.number().int().min(1).max(3).default(1) });

export const radnjePlaca: Radnja[] = [
  alat("osobe_popis", "Sve fizičke osobe tvrtke, zaposlene i ostale, na primjer članovi uprave, vanjski suradnici i najmodavci. Agent umjesto osobnih podataka dobiva evidencijski broj", "GET", O, "cita", z.object({ tvrtkaId }), async ({ knjige, korisnik, nedostupni }) => (await knjige.osobe()).map((o) => vidiOsobu(korisnik, o, !nedostupni.includes("place")))),
  alat("osobe_predlozi", `Predlaže nove osobe koje nisu zaposlene. Za zaposlene služi radnici_predlozi. Osoba s pristupom ih potvrđuje, a podaci se ne mogu pročitati natrag. ${UZ_DOPUNU}`, "POST", `${O}/prijedlozi`, "predlaze",
    z.object({ tvrtkaId, osobe: z.array(opusti(novaOsoba).extend({ dopunaId })).min(1).max(500) }),
    async ({ knjige, korisnik }, u) => {
      const { puni, spremi } = await razvrstaj(knjige, korisnik.id, "osoba", novaOsoba, u.osobe);
      const osobe = puni.length ? await knjige.spremiRadnike(puni.map((o) => ({ ...PRAZNA_PLACA, ...o, opcina: o.opcina ?? "" })), korisnik.id) : [];
      return uzDopune({ osobe }, await spremi());
    }),
  alat("radnici_popis", "Zaposleni u tvrtki. Agent umjesto osobnih podataka dobiva evidencijski broj, a podatke o plaći samo uz modul Plaće i isplate", "GET", R, "cita", z.object({ tvrtkaId }), async ({ knjige, korisnik, nedostupni }) => (await knjige.radnici()).map((r) => vidiRadnika(korisnik, r, !nedostupni.includes("place")))),
  alat("radnici_predlozi", `Predlaže nove radnike, na primjer iz drugog programa. Osoba ih potvrđuje. Podaci se ne mogu pročitati natrag. ${UZ_DOPUNU}`, "POST", `${R}/prijedlozi`, "predlaze",
    z.object({ tvrtkaId, radnici: z.array(opusti(noviRadnik).extend({ dopunaId })).min(1).max(500) }),
    async ({ knjige, korisnik, nedostupni }, u) => {
      const bezPlace = (r: z.infer<typeof noviRadnik>) => ({ ...PRAZNA_PLACA, ...razdvoji(r).ostalo }) as z.infer<typeof noviRadnik>;
      const { puni, spremi } = await razvrstaj(knjige, korisnik.id, "radnik", noviRadnik, u.radnici, nedostupni.includes("place") ? { uredi: bezPlace, opis: (r) => ({ podaci: razdvoji(r).ostalo }) } : {});
      puni.forEach(provjeriRadnika);
      const radnici = puni.length ? await knjige.spremiRadnike(puni, korisnik.id) : [];
      return uzDopune({ radnici }, await spremi());
    }),
  radnja("radnik_spremi", "Dodaje ili mijenja osobu. Zaposlena je ona s datumom zaposlenja. Dio za plaću i isplatu traži modul Plaće i isplate, a kadrovski dio modul Kadrovska. Što se ne pošalje, ostaje kako je bilo", "POST", R, "knjizi",
    z.object({ tvrtkaId, id: z.uuid().optional(), ...osobno, ...z.object(zaposlenje).partial().shape, isplata: isplata.optional(), placa: placa.optional(), kadrovski: kadrovski.optional() })
      .refine((u) => !u.zaposlenOd === !u.tjedniSati, "Zaposlenoj osobi upišite i datum zaposlenja i tjedne sate").refine((u) => u.zaposlenOd || !(u.placa || u.kadrovski || u.zaposlenDo || u.radnoMjesto), "Ugovor, plaća i kadrovska evidencija upisuju se samo zaposlenima"),
    async ({ knjige, korisnik, nedostupni }, { tvrtkaId: _, isplata: i, placa: p, kadrovski: k, ...o }) => {
      for (const [dio, m] of [[p ?? i, "place"], [k, "kadrovska"]] as const) if (dio && nedostupni.includes(m)) throw new Odbijeno(`Modul ${MODULI[m]} nije uključen`);
      const prije = o.id ? (await knjige.osobe()).find((r) => r.id === o.id) : undefined, r = { ...(p ?? (prije ? razdvoji(prije).placa : PRAZNA_PLACA)), ...(i && { iban: i.iban, opcina: i.opcina ?? "" }), ...o };
      provjeriRadnika(r);
      if (k) provjeriKadrovske(k, r as PodaciRadnika);
      const [id] = await knjige.spremiRadnike([r], korisnik.id, korisnik.id);
      if (k) await knjige.spremiKadrovske(id!, k);
      return { id };
    }),
  radnja("radnici_potvrdi", "Potvrđuje predložene osobe", "POST", `${R}/potvrdi`, "knjizi", z.object({ tvrtkaId, radnici: z.array(z.uuid()).min(1).max(1000) }), ({ knjige, korisnik }, u) => knjige.potvrdiRadnike(u.radnici, korisnik.id)),
  radnja("radnik_obrisi", "Briše osobu koja nije ni u jednom obračunu ni evidenciji", "POST", `${R}/:radnikId/obrisi`, "knjizi", z.object({ tvrtkaId, radnikId: z.uuid() }), ({ knjige }, u) => knjige.obrisiRadnika(u.radnikId)),

  alat("place_popis", "Obračuni plaće po mjesecima, i nacrti koje osoba još nije proknjižila", "GET", P, "cita", z.object({ tvrtkaId }), async ({ knjige }) => (await knjige.place()).map(redak)),
  radnja("place_postavke", "Konta za plaće i podaci podnositelja JOPPD-a", "GET", `${P}/postavke`, "cita", z.object({ tvrtkaId }), ({ knjige }) => knjige.postavkePlaca()),
  radnja("place_postavke_spremi", "Sprema konta za plaće i podatke podnositelja JOPPD-a", "POST", `${P}/postavke`, "knjizi",
    z.object({ tvrtkaId, konta, podnositelj: z.object({ oznaka: z.int().min(1).max(15), mjesto: tekst(45), ulica: tekst(45), kucniBroj: tekst(10), email: eposta.max(50) }) }),
    async ({ knjige }, u) => {
      const ima = new Set((await knjige.konta()).map((k) => k.broj)), nema = Object.values(u.konta).find((k) => !ima.has(k));
      if (nema) throw new Prekrsaj("KN007", `Konto ${nema} ne postoji`);
      await knjige.spremiPostavkePlaca({ konta: u.konta, podnositelj: u.podnositelj });
    }),
  radnja("placa_uobicajeno", "Unos za sve radnike zaposlene u mjesecu, s punom satnicom", "GET", `${P}/uobicajeno`, "cita", z.object({ tvrtkaId, mjesec }),
    async ({ knjige }, u) => {
      const odsutnosti = await knjige.odsutnosti();
      return (await knjige.radnici()).filter((r) => r.potvrden).flatMap((r) => uobicajeno(r, u.mjesec, odsutnosti) ?? []);
    }),
  alat("placa_predlozi", "Sprema nacrt obračuna plaće koji osoba pregleda i proknjiži. Bez popisa radnika uzima sve zaposlene s uobičajenom plaćom i satima. Postojeći nacrt za isti mjesec zamjenjuje se", "POST", `${P}/prijedlozi`, "predlaze",
    z.object({
      tvrtkaId, mjesec, datumIsplate: datum,
      izmjene: z.array(z.object({ sifra: tekst(20).describe("Evidencijski broj radnika"), izostavi: z.boolean().optional(), bruto: vece(eura).optional(), sati: z.int().min(0).max(400).optional(), neodradeni: z.int().min(0).max(400).optional().describe("Plaćeni sati bez rada: blagdani, godišnji, bolovanje"), ...satiObracuna, osnovna: vece(eura).optional().describe("Osnovna ili ugovorena plaća za cijeli mjesec, bez dodataka"), neoporezivo: dodaci(eura).neoporezivo.optional(), obustave: dodaci(eura).obustave.optional() })).max(1000).default([]).describe("Samo radnici kojima se ovaj mjesec nešto razlikuje"),
    }),
    async ({ knjige, korisnik }, u) => {
      const odsutnosti = await knjige.odsutnosti(), zaposleni = (await knjige.radnici()).filter((r) => r.potvrden).flatMap((r) => { const x = uobicajeno(r, u.mjesec, odsutnosti); return x ? [{ sifra: r.sifra, x }] : []; });
      const nema = u.izmjene.find((i) => !zaposleni.some((r) => r.sifra === i.sifra));
      if (nema) throw new Prekrsaj("KN007", `Radnik ${nema.sifra} ne postoji, nije potvrđen ili nije zaposlen u tom mjesecu`);
      const radnici = zaposleni.flatMap(({ sifra, x }) => {
        const { sifra: _, izostavi, ...i } = u.izmjene.find((y) => y.sifra === sifra) ?? { sifra };
        const novi: UlazPlace = { ...x, ...Object.fromEntries(Object.entries(i).filter(([, v]) => v !== undefined)) };
        return izostavi ? [] : [i.bolovanje === undefined ? { ...novi, bolovanje: Math.min(novi.bolovanje ?? 0, novi.neodradeni) } : novi];
      });
      const n = { mjesec: u.mjesec, datumIsplate: u.datumIsplate, radnici }, redovi = await izracunajObracun(knjige, n);
      return { id: await knjige.spremiPlacu(n, korisnik.id), ukupno: zbrojevi(redovi), redovi: redovi.map((r) => vidiRed(korisnik, r)) };
    }),
  radnja("placa_spremi", "Sprema nacrt obračuna plaće", "POST", P, "knjizi",
    z.object({ tvrtkaId, mjesec, datumIsplate: datum, radnici: z.array(z.object({ radnikId: z.uuid(), bruto: vece(centi), sati: z.int().min(0).max(400), neodradeni: z.int().min(0).max(400), ...satiObracuna, osnovna: vece(centi).optional(), ...dodaci(centi) })).max(5000) }),
    async ({ knjige, korisnik }, { tvrtkaId: _, ...n }) => {
      await izracunajObracun(knjige, n);
      return { id: await knjige.spremiPlacu(n, korisnik.id) };
    }),
  alat("placa_pregledaj", "Jedan obračun plaće po radniku: doprinosi, porez, neto i knjiženje", "GET", `${P}/obracuni/:placaId`, "cita", z.object({ tvrtkaId, placaId: z.uuid() }),
    async ({ knjige, korisnik }, u) => {
      const p = await nadji(knjige, u.placaId), redovi = p.redovi ?? (await izracunajObracun(knjige, { mjesec: p.mjesec, datumIsplate: p.datumIsplate, radnici: p.ulaz })), postavke = await knjige.postavkePlaca();
      return { ...redak(p), proknjizeno: !!p.redovi, redovi: redovi.map((r) => vidiRed(korisnik, r)), ukupno: zbrojevi(redovi), stavke: postavke && stavkePlace(redovi, postavke.konta) };
    }),
  radnja("placa_proknjizi", "Knjiži obračun plaće zadnjim danom mjeseca", "POST", `${P}/obracuni/:placaId/proknjizi`, "knjizi", z.object({ tvrtkaId, placaId: z.uuid(), trosak: centi, zaIsplatu: centi }),
    ({ knjige, korisnik }, u) => proknjiziPlacu(knjige, korisnik.id, u.placaId, u)),
  radnja("placa_obrisi", "Briše nacrt obračuna", "POST", `${P}/obracuni/:placaId/obrisi`, "knjizi", z.object({ tvrtkaId, placaId: z.uuid() }), ({ knjige }, u) => knjige.obrisiPlacu(u.placaId)),

  alat("joppd_popis", "Dani isplate za koje postoji JOPPD, s rokom predaje i poveznicom na obrazac, koju možete dati osobi. Bez osobnih podataka", "GET", `${P}/joppd/popis`, "cita", z.object({ tvrtkaId }),
    async ({ knjige }, u) => {
      const dani = new Map<string, Set<string>>(), rok = new Map((await rokoviJoppd(knjige)).map((r) => [r.isplata, r.rok])), dodaj = (dan: string, sto: string) => dani.set(dan, (dani.get(dan) ?? new Set()).add(sto));
      for (const p of await knjige.place()) if (p.redovi && !p.storniran) dodaj(p.datumIsplate, "plaća");
      for (const p of await knjige.putni()) if (p.proknjizeno?.izracun.ukupnoNeoporezivo) dodaj(p.obracun!.datumIsplate, "putni nalozi");
      for (const i of await knjige.isplate()) if (i.proknjizeno && !i.storniran) dodaj(i.podaci.datumIsplate, VRSTE_ISPLATA[i.podaci.vrsta].naziv.toLowerCase());
      return [...dani].sort(([a], [b]) => b.localeCompare(a)).map(([dan, sadrzi]) => ({ datum: dan, oznaka: oznakaIzvjesca(dan), sadrzi: [...sadrzi], rok: rok.get(dan) ?? null, poveznica: ekranJoppd(u.tvrtkaId, dan) }));
    }),
  alat("joppd_pregledaj", "JOPPD za sve plaće, putne naloge, dobit i drugi dohodak isplaćene na zadani dan: stranice A i B, upozorenja prije predaje i poveznica na obrazac. Dane daje joppd_popis. Sadrži OIB-e, imena i plaće, pa radi samo kad je agentu uključen pristup osobnim podacima. Obrazac predaje osoba", "GET", `${P}/joppd`, "cita",
    izvjesce.extend({ vrsta: izvjesce.shape.vrsta.describe("1 = izvorno, 2 = ispravak, 3 = dopuna"), odRetka: z.coerce.number().int().min(1).default(1).describe(`Stranica B dolazi po ${NAJVISE_REDAKA} redaka. Za nastavak pošaljite daljeOdRetka`) }), async ({ knjige, korisnik }, u) => {
      provjeriOsobne(korisnik);
      const place = await knjige.place(), isplate = await knjige.isplate(), j = sastaviJoppd(place, await knjige.putni(), isplate, u.datum, u.vrsta as VrstaIzvjesca, danas());
      if (korisnik.vrsta === "osoba") return j;
      const nacrta = place.filter((p) => !p.redovi && p.datumIsplate === u.datum).length + isplate.filter((i) => !i.proknjizeno && i.podaci.datumIsplate === u.datum).length;
      return joppdZaAgenta(j, (await podnositelj(knjige)) ?? null, { poveznica: ekranJoppd(u.tvrtkaId, u.datum), odRetka: u.odRetka, upozorenja: nacrta ? [`Za taj dan postoje i neproknjiženi nacrti (${nacrta}), koji nisu na obrascu`] : [] });
    }),
  radnja("joppd_obrazac", "Obrazac JOPPD, stranice A i B, kao PDF", "GET", `${P}/joppd/obrazac`, "cita", izvjesce,
    async ({ knjige, korisnik }, u) => {
      const { j, podnositelj } = await zaPredaju(knjige, u);
      return pdf(`JOPPD-${j.oznaka}-${j.vrsta}`, await obrazacJoppd(j, podnositelj, korisnik.ime));
    }),
  radnja("joppd_datoteka", "JOPPD za ePoreznu, u službenom tekstualnom zapisu ili kao XML", "GET", `${P}/joppd/datoteka`, "knjizi", izvjesce.extend({ zapis }),
    async ({ knjige, korisnik }, u) => {
      const { j, podnositelj } = await zaPredaju(knjige, u);
      return joppdDatoteka(`JOPPD-${j.oznaka}-${j.vrsta}`, u.zapis, j, podnositelj, korisnik.ime);
    }),
];
