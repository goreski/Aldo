import { z } from "zod";
import type { Podnositelj } from "../joppd.ts";
import { joppdPrimitaka, type NoviPrimitak, nacinPrijave, primiciGodine, provjeriPrimitak, VRSTE_PRIMITAKA, type VrstaPrimitka } from "../primici.ts";
import { obrazacJoppd } from "../obrasci/joppd.ts";
import { type Knjige, Prekrsaj } from "../knjige.ts";
import { savjet } from "../savjetnik.ts";
import { izracunajGodinu, joppdKapitalnih, type NovoUlaganje, type OsobniPodaci, provjeriOsobu, provjeriUlaganje, VRSTE_ULAGANJA, type VrstaUlaganja } from "../ulaganja.ts";
import { dopunaId, opusti, razvrstaj, uzDopune, UZ_DOPUNU } from "./dopune.ts";
import { uskladiKlijenta } from "./klijent.ts";
import { alat, centi, danas, datum, eposta, eura, neobvezno, oib, pdf, type Radnja, radnja, T, tekst, tvrtkaId } from "./radnja.ts";
import { joppdZaAgenta, provjeriOsobne } from "./joppdZaAgenta.ts";
import { joppdDatoteka, zapis } from "./radnjePlaca.ts";

const U = `${T}/ulaganja`, P = `${U}/primici`;
const godina = z.coerce.number().int().min(2016).max(2100), izGodine = z.object({ tvrtkaId, godina });
const cijeli = z.int().min(0).max(Number.MAX_SAFE_INTEGER), sPredznakom = z.int().min(-Number.MAX_SAFE_INTEGER).max(Number.MAX_SAFE_INTEGER);
const decimalno = (m: number, najvise: number, sto: string) => z.number().min(-najvise).max(najvise).refine((x) => Math.abs(x * m - Math.round(x * m)) < 0.01, `${sto} ima previše decimala`).transform((x) => Math.round(x * m));
const oblik = (iznos: z.ZodType<number>, komada: z.ZodType<number>, tecaj: z.ZodType<number>) => ({
  datum, vrsta: z.enum(Object.keys(VRSTE_ULAGANJA) as [VrstaUlaganja, ...VrstaUlaganja[]])
    .describe("podjela = dodatne dionice bez plaćanja, a u komada ide samo koliko ih je dodano (kod spajanja negativno). zamjena = jedna kriptoimovina za drugu, što nije prodaja: iznos je 0. dobiveno = nagrada ili poklon bez plaćanja: iznos je 0"),
  oznaka: tekst(30).transform((x) => x.toUpperCase()).describe("Burzovna oznaka ili ISIN, uvijek ista za istu imovinu"), naziv: neobvezno(200), komada,
  uOznaka: neobvezno(30).transform((x) => x?.toUpperCase()).describe("Samo za zamjenu: što je dobiveno"), uKomada: komada.optional().describe("Samo za zamjenu: koliko je dobiveno, nakon naknade"),
  simbol: neobvezno(30).describe("Burzovna oznaka kad je oznaka ISIN"), kripto: z.boolean().optional().describe("Kriptoimovina"), vrijeme: z.string().trim().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Vrijeme mora biti u obliku SS:MM").optional(),
  valuta: z.string().trim().regex(/^[A-Z]{3}$/, "Valuta ima tri velika slova"), iznos: iznos.describe("Ukupno bez naknada, u valuti trgovanja"), trosak: iznos.describe("Naknade, u istoj valuti"),
  tecaj: tecaj.describe("Srednji tečaj HNB-a na dan trgovanja: koliko valute vrijedi 1 euro. Za EUR je 1"), stecenoDana: datum.optional().describe("Samo za dar i nasljedstvo: dan kad je imovinu nabavio prednik. Iznos je tada njegova cijena"),
  izuzeto: z.boolean().optional().describe("Ne oporezuje se, na primjer državna obveznica RH"), referenca: neobvezno(200).describe("Broj posla kod brokera. Isti se ne može upisati dvaput"), napomena: neobvezno(500),
});
const novoUlaganje = z.object(oblik(eura, decimalno(1e8, 1e7, "Broj komada"), decimalno(1e6, 1e8, "Tečaj")));
const upis = z.object({ tvrtkaId, id: z.uuid().optional(), ...oblik(centi, sPredznakom, cijeli) });
const oblikPrimitka = (iznos: z.ZodType<number>, tecaj: z.ZodType<number>) => ({
  datum: datum.describe("Dan kad je novac sjeo na račun"), vrsta: z.enum(Object.keys(VRSTE_PRIMITAKA) as [VrstaPrimitka, ...VrstaPrimitka[]]).describe("dividenda je i isplata fonda, kamata je na novac na računu, a pozajmica na posuđene dionice"),
  oznaka: neobvezno(30).transform((x) => x?.toUpperCase()), naziv: neobvezno(200), drzava: z.string().trim().regex(/^[A-Z]{2}$/, "Država ima dva velika slova").optional().describe("Država izvora, za dividendu prva dva slova ISIN-a"),
  valuta: z.string().trim().regex(/^[A-Z]{3}$/, "Valuta ima tri velika slova"), primljeno: iznos.describe("Koliko je stvarno sjelo na račun"), porezVan: iznos.nullable().describe("Porez zadržan u inozemstvu, u istoj valuti. Ako ga izvod ne spominje, pošaljite null, a ne nulu"),
  tecaj: tecaj.describe("Srednji tečaj HNB-a na dan primitka: koliko valute vrijedi 1 euro. Za EUR je 1"), izuzeto: z.boolean().optional().describe("Ne oporezuje se, na primjer kamata na obveznice"),
  referenca: neobvezno(200).describe("Oznaka na platformi. Ista se ne može upisati dvaput"), napomena: neobvezno(500),
});
const noviPrimitak = z.object(oblikPrimitka(eura, decimalno(1e6, 1e8, "Tečaj"))), upisPrimitka = z.object({ tvrtkaId, id: z.uuid().optional(), ...oblikPrimitka(centi, cijeli) }), izDana = z.object({ tvrtkaId, dan: datum });
const izracun = async (knjige: Knjige, g: number) => izracunajGodinu(await knjige.ulaganja(), g, `${g}` === danas().slice(0, 4) ? danas() : undefined);
const izvjesce = async (knjige: Knjige, g: number) => {
  const o = await knjige.osobniPodaci();
  if (!o) throw new Prekrsaj("KN004", "Prvo upišite osobne podatke");
  return { o, j: joppdKapitalnih(await izracun(knjige, g), o, danas()) };
};
const izvjesceDana = async (knjige: Knjige, dan: string) => {
  const o = await knjige.osobniPodaci();
  if (!o) throw new Prekrsaj("KN004", "Prvo upišite osobne podatke");
  return { o, j: joppdPrimitaka(await knjige.primiciKapitala(), dan, o, danas()) };
};

const podnositelj = (o: OsobniPodaci): Podnositelj => ({ naziv: `${o.ime} ${o.prezime}`, oib: o.oib, oznaka: 4, mjesto: o.mjesto, ulica: o.ulica, kucniBroj: o.kucniBroj, email: o.email });

export const radnjeUlaganja: Radnja[] = [
  alat("ulaganja_popis", "Kupnje i prodaje dionica i druge financijske imovine pojedinca", "GET", U, "cita", z.object({ tvrtkaId }), ({ knjige }) => knjige.ulaganja()),
  alat("ulaganja_godina", "Dobici, gubici i porez u godini po metodi FIFO, te stanje portfelja na kraju godine", "GET", `${U}/godina`, "cita", izGodine, ({ knjige }, u) => izracun(knjige, u.godina)),
  alat("ulaganja_savjet", "Koliki bi bio porez da osoba nešto proda danas, a koliki nakon isteka dvije godine od nabave, uz istu cijenu. Ne govori isplati li se prodati", "GET", `${U}/savjet`, "cita",
    z.object({ tvrtkaId, oznaka: tekst(30), komada: z.coerce.number().pipe(decimalno(1e8, 1e7, "Broj komada")).describe("Koliko bi se prodalo"), iznos: z.coerce.number().pipe(eura).describe("Ukupno u eurima, nakon naknada") }),
    async ({ knjige }, u) => savjet(await knjige.ulaganja(), { oznaka: u.oznaka, komada: u.komada, iznos: u.iznos }, danas())),
  alat("ulaganja_predlozi", `Predlaže kupnje i prodaje iz izvoda brokera, koje osoba potvrđuje. Prenesite sve od prve kupnje, jer nabavna cijena ovisi o redoslijedu. Upisuje se i kriptoimovina, uz kripto: true, a svaka zamjena jedne za drugu kao zamjena. Dividende i kamate idu kroz primici_predlozi. ${UZ_DOPUNU}`,
    "POST", `${U}/prijedlozi`, "predlaze", z.object({ tvrtkaId, ulaganja: z.array(opusti(novoUlaganje).extend({ dopunaId })).min(1).max(1000) }),
    async ({ knjige, korisnik }, u) => {
      const { puni, spremi } = await razvrstaj(knjige, korisnik.id, "ulaganje", novoUlaganje, u.ulaganja);
      for (const x of puni) provjeriUlaganje(x as NovoUlaganje, danas());
      const ulaganja = puni.length ? await knjige.spremiUlaganja(puni as NovoUlaganje[], korisnik.id) : [];
      return uzDopune({ ulaganja }, await spremi());
    }),
  radnja("ulaganje_spremi", "Dodaje ili mijenja kupnju ili prodaju", "POST", U, "knjizi", upis, async ({ knjige, korisnik }, { tvrtkaId: _, ...x }) => {
    provjeriUlaganje(x as NovoUlaganje, danas());
    return { id: (await knjige.spremiUlaganja([x as NovoUlaganje], korisnik.id, korisnik.id))[0] };
  }),
  radnja("ulaganja_potvrdi", "Potvrđuje predložene kupnje i prodaje", "POST", `${U}/potvrdi`, "knjizi", z.object({ tvrtkaId, ulaganja: z.array(z.uuid()).min(1).max(5000) }), ({ knjige, korisnik }, u) => knjige.potvrdiUlaganja(u.ulaganja, korisnik.id)),
  radnja("ulaganje_obrisi", "Briše kupnju ili prodaju", "POST", `${U}/:ulaganjeId/obrisi`, "knjizi", z.object({ tvrtkaId, ulaganjeId: z.uuid() }), ({ knjige }, u) => knjige.obrisiUlaganje(u.ulaganjeId)),

  alat("primici_godina", "Dividende i kamate pojedinca u godini: što ide na JOPPD i do kada, što na INO-DOH, i porez", "GET", P, "cita", izGodine, async ({ knjige }, u) => primiciGodine(await knjige.primiciKapitala(), u.godina)),
  alat("primici_predlozi", "Predlaže dividende i kamate iz izvoda platforme ili brokera, koje osoba potvrđuje. Dividenda i porez zadržan na nju idu u isti zapis", "POST", `${P}/prijedlozi`, "predlaze", z.object({ tvrtkaId, primici: z.array(noviPrimitak).min(1).max(1000) }),
    async ({ knjige, korisnik }, u) => {
      for (const x of u.primici) provjeriPrimitak(x as NoviPrimitak, danas());
      return { primici: await knjige.spremiPrimitkeKapitala(u.primici as NoviPrimitak[], korisnik.id) };
    }),
  radnja("primitak_spremi", "Dodaje ili mijenja dividendu ili kamatu", "POST", P, "knjizi", upisPrimitka, async ({ knjige, korisnik }, { tvrtkaId: _, ...x }) => {
    provjeriPrimitak(x as NoviPrimitak, danas());
    return { id: (await knjige.spremiPrimitkeKapitala([x as NoviPrimitak], korisnik.id, korisnik.id))[0] };
  }),
  radnja("primici_potvrdi", "Potvrđuje predložene dividende i kamate", "POST", `${P}/potvrdi`, "knjizi", z.object({ tvrtkaId, primici: z.array(z.uuid()).min(1).max(5000) }), ({ knjige, korisnik }, u) => knjige.potvrdiPrimitkeKapitala(u.primici, korisnik.id)),
  radnja("primitak_obrisi", "Briše dividendu ili kamatu", "POST", `${P}/:primitakId/obrisi`, "knjizi", z.object({ tvrtkaId, primitakId: z.uuid() }), ({ knjige }, u) => knjige.obrisiPrimitakKapitala(u.primitakId)),
  alat("joppd_primici", "JOPPD vrste 8 pojedinca za dividende i kamate primljene jednog dana bez poreza plaćenog vani. Sadrži OIB i ime, pa radi samo kad je agentu uključen pristup osobnim podacima. Obrazac predaje osoba", "GET", `${P}/joppd`, "cita", izDana, async ({ knjige, korisnik }, u) => {
    provjeriOsobne(korisnik);
    const { o, j } = await izvjesceDana(knjige, u.dan);
    return korisnik.vrsta === "osoba" ? j : joppdZaAgenta(j, podnositelj(o), { poveznica: `#/t/${u.tvrtkaId}/dividende/joppd:${u.dan}` });
  }),
  radnja("joppd_primici_obrazac", "Obrazac JOPPD za dividende i kamate kao PDF", "GET", `${P}/joppd/obrazac`, "cita", izDana, async ({ knjige, korisnik }, u) => {
    const { o, j } = await izvjesceDana(knjige, u.dan);
    return pdf(`JOPPD-${j.oznaka}-8`, await obrazacJoppd(j, podnositelj(o), korisnik.ime));
  }),
  radnja("joppd_primici_datoteka", "JOPPD za dividende i kamate, u službenom tekstualnom zapisu ili kao XML", "GET", `${P}/joppd/datoteka`, "knjizi", izDana.extend({ zapis }), async ({ knjige, korisnik }, u) => {
    const { o, j } = await izvjesceDana(knjige, u.dan);
    return joppdDatoteka(`JOPPD-${j.oznaka}-8`, u.zapis, j, podnositelj(o), korisnik.ime);
  }),
  radnja("joppd_primici_predan", "Označava da je JOPPD za dividende i kamate toga dana predan, ili to poništava. Ništa ne predaje", "POST", `${P}/joppd/predan`, "knjizi", izDana.extend({ predan: z.boolean() }), async ({ knjige }, u) => {
    const dana = (await knjige.primiciKapitala()).filter((p) => p.datum === u.dan && nacinPrijave(p) === "joppd");
    if (!dana.length) throw new Prekrsaj("KN007", "Zapis ne postoji");
    if (u.predan) await izvjesceDana(knjige, u.dan);
    await knjige.oznaciPrijavljeno(dana.map((p) => p.id), u.predan ? danas() : null);
  }),

  radnja("osobni_podaci", "Osobni podaci pojedinca za JOPPD", "GET", `${T}/osoba`, "cita", z.object({ tvrtkaId }), ({ knjige }) => knjige.osobniPodaci()),
  radnja("osobni_podaci_spremi", "Sprema osobne podatke pojedinca", "POST", `${T}/osoba`, "knjizi",
    z.object({ tvrtkaId, ime: tekst(50), prezime: tekst(50), oib, opcina: z.string().trim().regex(/^\d{5}$/, "Šifra općine ima pet znamenki"), ulica: tekst(45), kucniBroj: tekst(10), mjesto: tekst(45), email: eposta.max(50) }),
    async ({ ured, korisnik, knjige }, { tvrtkaId, ...o }) => {
      provjeriOsobu(o);
      await knjige.spremiOsobnePodatke(o);
      await uskladiKlijenta(ured, korisnik, tvrtkaId, { naziv: `${o.ime} ${o.prezime}`, oib: o.oib });
    }),
  alat("joppd_kapitalni", "JOPPD pojedinca za kapitalne dobitke u godini: stranice A i B, upozorenja i poveznica na obrazac. Sadrži OIB i ime, pa radi samo kad je agentu uključen pristup osobnim podacima. Obrazac predaje osoba", "GET", `${U}/joppd`, "cita", izGodine, async ({ knjige, korisnik }, u) => {
    provjeriOsobne(korisnik);
    const { o, j } = await izvjesce(knjige, u.godina);
    return korisnik.vrsta === "osoba" ? j : joppdZaAgenta(j, podnositelj(o), { poveznica: `#/t/${u.tvrtkaId}/dobici/joppd:${u.godina}` });
  }),
  radnja("joppd_kapitalni_obrazac", "Obrazac JOPPD za kapitalne dobitke kao PDF", "GET", `${U}/joppd/obrazac`, "cita", izGodine, async ({ knjige, korisnik }, u) => {
    const { o, j } = await izvjesce(knjige, u.godina);
    return pdf(`JOPPD-${j.oznaka}`, await obrazacJoppd(j, podnositelj(o), korisnik.ime));
  }),
  radnja("joppd_kapitalni_datoteka", "JOPPD za kapitalne dobitke, u službenom tekstualnom zapisu ili kao XML", "GET", `${U}/joppd/datoteka`, "knjizi", izGodine.extend({ zapis }), async ({ knjige, korisnik }, u) => {
    const { o, j } = await izvjesce(knjige, u.godina);
    return joppdDatoteka(`JOPPD-${j.oznaka}`, u.zapis, j, podnositelj(o), korisnik.ime);
  }),
];
