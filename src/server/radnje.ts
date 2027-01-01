import { z } from "zod";
import { alat, centi, danas, datum, konto, korisnickoIme, lozinka, mojaLozinka, oib, provjeriNovu, type Radnja, radnja, razdoblje, T, tekst, tvrtkaId } from "./radnja.ts";
import { radnjeImovine } from "./radnjeImovine.ts";
import { radnjeIzvoda } from "./radnjeIzvoda.ts";
import { radnjeDokumenata } from "./radnjeDokumenata.ts";
import { radnjePotpisa } from "./radnjePotpisa.ts";
import { redDopune, vidiDopunu } from "./dopune.ts";
import type { NaProvjeri, RedRijesenog } from "../dopune.ts";
import { radnjeDopuna } from "./radnjeDopuna.ts";
import { izmjeneNaCekanju, radnjeIzmjena, redoviIzmjena, rijeseneIzmjene } from "./radnjeIzmjena.ts";
import { paketiNaProvjeri, radnjePaketa } from "./radnjePaketa.ts";
import { radnjeBrisanja } from "./radnjeBrisanja.ts";
import { radnjeBaze } from "./radnjeBaze.ts";
import { radnjeKopija } from "./radnjeKopija.ts";
import { radnjeAdresa } from "./radnjeAdresa.ts";
import { radnjeSifri } from "./radnjeSifri.ts";
import { radnjeRobe } from "./radnjeRobe.ts";
import { radnjePlatformi } from "./radnjePlatformi.ts";
import { radnjeNajma } from "./radnjeNajma.ts";
import { radnjeDohotka } from "./radnjeDohotka.ts";
import { radnjeUlaganja } from "./radnjeUlaganja.ts";
import { radnjeOsobnihFinancija } from "./radnjeOsobnihFinancija.ts";
import { radnjeProracuna } from "./radnjeProracuna.ts";
import { radnjeIsplata } from "./radnjeIsplata.ts";
import { radnjePlaca } from "./radnjePlaca.ts";
import { radnjeVanjskihPlaca } from "./radnjeVanjskihPlaca.ts";
import { radnjePutnih } from "./radnjePutnih.ts";
import { radnjeKadrovske } from "./radnjeKadrovske.ts";
import { radnjeKalendara } from "./radnjeKalendara.ts";
import { radnjeIzvjestaja } from "./radnjeIzvjestaja.ts";
import { radnjeRgfi } from "./radnjeRgfi.ts";
import { radnjePdv } from "./radnjePdv.ts";
import { radnjePotrosnje } from "./radnjePotrosnje.ts";
import { radnjePrijenosa } from "./radnjePrijenosa.ts";
import { radnjeUvoza } from "./radnjeUvoza.ts";
import { radnjeRazgovora } from "./radnjeRazgovora.ts";
import { radnjeRacuna } from "./radnjeRacuna.ts";
import { radnjeERacuna } from "./radnjeERacuna.ts";
import { napuniPojedinca, napuniProbu, napuniProracunskog } from "../proba.ts";
import { POLJA_PRIJEDLOGA, type PoljePrijedloga, prijedlozi } from "../prijedlozi.ts";
import { dostupniPrijedlozi, MODULI_PRIJEDLOGA, moduliPuta, SVI_MODULI, uskladiModule } from "../moduli.ts";
import { Prekrsaj, type PrijedlogModula } from "../knjige.ts";
import { GOTOVI_PLANOVI, type GotoviPlan, gotoviPlan, planIzTablice, ucitajPlan } from "../kontniPlan.ts";
import { procitajTablicu } from "../uvoz/tablica.ts";
import { CRTEZI, IZGLEDI, type Jezik, JEZICI, Odbijeno, VRSTE_KLIJENATA, type VrstaKlijenta, type ZapisTraga } from "../ured.ts";
import { ispraviIznose, ispraviTemeljnicu, NACINI_ISPRAVKA, type NacinIspravka, proknjiziRucno, razlikeOtvorenih, zaIspravak, zaprekaIznosa } from "../saldakonti.ts";
import { novosti } from "../novosti.ts";
import { pripremiZakljucna } from "../zakljucak.ts";
import { DOPUNA, IZMJENA, BEZ_ODLUKE, NAZIVI_RADNJI, ODLUKE, PRIJEDLOZI, VRSTE_ZAPISA, type ZapisPovijesti } from "./povijest.ts";
import { noviKljuc, otisak, provjeriLozinku, sazmi } from "./prijava.ts";

const iskljuceni = z.array(z.enum(SVI_MODULI)).max(SVI_MODULI.length).transform(uskladiModule);

const rucnaTemeljnica = {
  tvrtkaId, datum: datum.describe("Datum knjiženja"), datumDokumenta: datum.optional().describe("Datum na dokumentu. Bez njega je isti kao datum knjiženja"), opis: tekst(500), isprava: tekst(100),
  stavke: z.array(z.object({ konto: konto.shape.broj, duguje: centi.optional(), potrazuje: centi.optional(), razlog: z.string().trim().max(500).optional(),
    partnerId: z.uuid().optional(), veza: z.string().trim().min(1).max(200).nullable().optional().describe("null kad iznos namjerno ostaje bez računa"), datumRacuna: datum.optional(), dospijece: datum.optional() })).min(2).max(1000),
};

const prilozi = z.array(z.uuid()).max(100).optional().describe("Oznake spremljenih dokumenata koji se vežu uz temeljnicu");

const pocetakKonta = z.string().trim().regex(/^\d{1,8}$/, "Početak konta ima od 1 do 8 znamenki").optional().describe("Samo konta koja ovako počinju, na primjer 4");

const trazena = (l: string | undefined): string => {
  if (!l) throw new Odbijeno("Za ovo upišite i svoju lozinku");
  return l;
};

const poImenu = (ime: string): Radnja => radnje.find((r) => r.ime === ime)!;

export const radnje: Radnja[] = [
  alat("tvrtke_popis", "Tvrtke koje korisnik smije otvoriti", "GET", "/tvrtke", "prijavljen", z.object({}),
    ({ ured, korisnik }) => ured.tvrtke(korisnik.id)),
  radnja("prikaz_spremi", "Izgled i jezik koje je prijavljena osoba odabrala za sebe", "POST", "/ja/prikaz", "prijavljen", z.object({ izgled: z.enum(IZGLEDI).optional(), jezik: z.enum(Object.keys(JEZICI) as [Jezik, ...Jezik[]]).optional() }),
    ({ ured, korisnik }, u) => ured.spremiPrikaz(korisnik.id, u)),
  radnja("slika_spremi", "Slika koju je prijavljena osoba odabrala za sebe: gotov crtež, vlastita slika ili ništa", "POST", "/ja/slika", "prijavljen",
    z.object({ crtez: z.enum(CRTEZI).nullable().optional(), jpeg: z.base64().max(260_000, "Slika je prevelika").refine((t) => t.startsWith("/9j/"), "Slika nije ispravna").describe("JPEG").optional() }),
    ({ ured, korisnik }, u) => ured.spremiSliku(korisnik.id, u.jpeg ? new Uint8Array(Buffer.from(u.jpeg, "base64")) : u.crtez ?? null)),
  radnja("na_provjeri", "Broj prijedloga koji čekaju odluku, po tvrtki", "GET", "/na-provjeri", "prijavljen", z.object({}),
    async ({ ured, korisnik }) => Object.fromEntries(await Promise.all((await ured.tvrtke(korisnik.id)).map(async (t) => {
      const k = await ured.knjige(korisnik.id, t.id);
      return [t.id, (await k.paketi()).filter((p) => p.stanje === "predan").length + dostupniPrijedlozi(await k.prijedloziModula(), t.nedostupni).length + (await k.dopune()).filter((d) => vidiDopunu(d, t.nedostupni)).length + (await izmjeneNaCekanju({ knjige: k, nedostupni: t.nedostupni }, poImenu)).length];
    })))),
  radnja("prijedlozi_modula", "Svi prijedlozi agenta koji čekaju osobu, i paketi koje još slaže", "GET", `${T}/na-provjeri`, "cita", z.object({ tvrtkaId }),
    async (o, u): Promise<NaProvjeri> => ({
      paketi: await paketiNaProvjeri(o.knjige),
      izmjene: await redoviIzmjena(o, u.tvrtkaId, poImenu), dopune: (await o.knjige.dopune()).filter((d) => vidiDopunu(d, o.nedostupni)).map(redDopune), moduli: dostupniPrijedlozi(await o.knjige.prijedloziModula(), o.nedostupni),
    })),
  radnja("rijeseno_popis", "Paketi i izmjene o kojima je osoba odlučila, najnoviji prvi", "GET", `${T}/na-provjeri/rijeseno`, "cita", z.object({ tvrtkaId }),
    async (o, u): Promise<RedRijesenog[]> => [
      ...(await o.knjige.paketi()).flatMap((p): RedRijesenog[] => (p.stanje === "odobren" || p.stanje === "odbacen" ? [{ id: p.id, vrsta: "paket", naziv: p.naziv, predmet: null, odobreno: p.stanje === "odobren", komentar: p.komentar, odlucio: p.odlucio!, odluceno: p.odluceno! }] : [])),
      ...await rijeseneIzmjene(o, u.tvrtkaId, poImenu),
    ].sort((a, b) => b.odluceno.localeCompare(a.odluceno))),
  alat("novosti", "Rokovi koji se bliže i događaji na koje osoba treba obratiti pažnju, najvažniji prvi", "GET", `${T}/novosti`, "cita", z.object({ tvrtkaId }),
    async ({ ured, knjige, nedostupni }, u) => novosti(knjige, { danas: danas(), nedostupni, certifikatDo: (await ured.certifikat(u.tvrtkaId))?.vrijediDo.slice(0, 10) })),
  radnja("prijedlog_odbaci", "Odbacuje jedan redak prijedloga s Provjere. Briše samo ono što je agent predložio, a osoba nije potvrdila", "POST", `${T}/na-provjeri/odbaci`, "knjizi",
    z.object({ tvrtkaId, ekran: z.enum(Object.keys(MODULI_PRIJEDLOGA) as [PrijedlogModula["ekran"], ...PrijedlogModula["ekran"][]]), dio: tekst(60).nullable(), oznaka: tekst(60).nullable(), predlozioId: z.uuid(), koliko: z.number().int().positive().describe("Koliko je zapisa osoba vidjela") }),
    async ({ knjige, nedostupni }, { tvrtkaId: _, ...p }) => {
      if (!dostupniPrijedlozi([p], nedostupni).length) throw new Prekrsaj("KN007", "Prijedlog ne postoji. Možda je već spremljen ili odbačen");
      return { predmeti: await knjige.odbaciPrijedlogModula(p) };
    }),
  radnja("tvrtka_dodaj", "Nova tvrtka s praznim knjigama", "POST", "/tvrtke", "administrator", 
    z.object({ naziv: tekst(200), oib: oib.optional(), vrsta: z.enum(Object.keys(VRSTE_KLIJENATA) as [VrstaKlijenta, ...VrstaKlijenta[]]).default("tvrtka"), proba: z.boolean().default(false).describe("Ispuni izmišljenim poslovanjem"), iskljuceni: iskljuceni.optional() }),
    async ({ ured, korisnik }, u) => {
      const id = await ured.dodajTvrtku({ naziv: u.naziv, oib: u.oib, vrsta: u.vrsta });
      await ured.dajPristup(korisnik.id, id);
      if (u.iskljuceni?.length) await ured.izmijeniTvrtku(id, { naziv: u.naziv, oib: u.oib, iskljuceni: u.iskljuceni });
      if (u.proba) await ({ tvrtka: napuniProbu, pojedinac: napuniPojedinca, proracunski: napuniProracunskog })[u.vrsta](await ured.knjige(korisnik.id, id, "knjizi"), korisnik.id, u.naziv, new Date().toISOString().slice(0, 10));
      return { id };
    }),
  radnja("tvrtka_izmijeni", "Mijenja naziv i OIB klijenta te module koje koristi", "POST", T, "administrator", z.object({ tvrtkaId, naziv: tekst(200).optional(), oib: oib.optional(), iskljuceni }),
    async ({ ured }, u) => {
      const t = (await ured.sveTvrtke()).find((x) => x.id === u.tvrtkaId);
      if (!t) throw new Prekrsaj("KN007", "Klijent ne postoji");
      const { naziv, oib } = u.naziv === undefined ? { naziv: t.naziv, oib: t.oib ?? undefined } : { naziv: u.naziv, oib: u.oib };
      if (naziv !== t.naziv || oib !== (t.oib ?? undefined)) {
        const knjige = await ured.knjigeZaAldo(t.id);
        if (await knjige.postavke()) throw new Prekrsaj("KN004", "Naziv i OIB mijenjaju se u podacima tvrtke");
        if (await knjige.osobniPodaci()) throw new Prekrsaj("KN004", "Ime i OIB mijenjaju se u osobnim podacima");
      }
      await ured.izmijeniTvrtku(t.id, { naziv, oib, iskljuceni: u.iskljuceni });
    }),

  radnja("korisnici_popis", "Korisnici ureda i njihovi pristupi", "GET", "/korisnici", "administrator", z.object({}),
    async ({ ured }) => ({ korisnici: await ured.korisnici(), pristupi: await ured.pristupi(), tvrtke: await ured.sveTvrtke(), obrisani: await ured.obrisaniKorisnici() })),
  radnja("korisnik_dodaj", "Nova osoba s prijavom. Administrator je potvrđuje svojom lozinkom", "POST", "/korisnici", "administrator",
    z.object({ ime: tekst(100), korisnickoIme, lozinka, administrator: z.boolean().default(false), oib: oib.optional(), iskljuceni: iskljuceni.optional(), mojaLozinka: mojaLozinka.optional() }),
    async ({ ured, korisnik }, u) => {
      provjeriNovu(u.lozinka, u.korisnickoIme);
      await provjeriLozinku(ured, korisnik, trazena(u.mojaLozinka));
      const id = await ured.dodajKorisnika(u.ime, "osoba", { korisnickoIme: u.korisnickoIme, lozinka: await sazmi(u.lozinka), administrator: u.administrator });
      if (u.oib) await ured.izmijeniKorisnika(id, u);
      if (u.iskljuceni?.length) await ured.iskljuciModule(id, u.iskljuceni);
      return { id };
    }),
  radnja("korisnik_izmijeni", "Mijenja podatke osobe. Nova lozinka je neobavezna i odjavljuje osobu svugdje. Nju i pravo administratora potvrđuje se vlastitom lozinkom", "POST", "/korisnici/:korisnikId", "administrator",
    z.object({ korisnikId: z.uuid(), ime: tekst(100), korisnickoIme, administrator: z.boolean(), oib: oib.optional(), lozinka: lozinka.optional(), mojaLozinka: mojaLozinka.optional() }),
    async ({ ured, korisnik }, u) => {
      if (u.lozinka) provjeriNovu(u.lozinka, u.korisnickoIme);
      const prije = (await ured.korisnici()).find((k) => k.id === u.korisnikId);
      if (prije && (u.lozinka || (u.administrator && !prije.administrator))) await provjeriLozinku(ured, korisnik, trazena(u.mojaLozinka));
      const sazetak = u.lozinka && (await sazmi(u.lozinka));
      await ured.izmijeniKorisnika(u.korisnikId, u);
      if (sazetak) await ured.promijeniLozinku(u.korisnikId, sazetak);
    }),
  radnja("korisnik_moduli", "Isključuje module osobi ili agentu, kod svih klijenata", "POST", "/korisnici/:korisnikId/moduli", "administrator", z.object({ korisnikId: z.uuid(), iskljuceni }),
    ({ ured }, u) => ured.iskljuciModule(u.korisnikId, u.iskljuceni)),
  radnja("pristup_postavi", "Daje, mijenja ili oduzima pristup tvrtki", "POST", "/korisnici/:korisnikId/pristup", "administrator",
    z.object({ korisnikId: z.uuid(), tvrtkaId, razina: z.enum(["nema", "cita", "predlaze", "knjizi"]) }),
    ({ ured }, u) => (u.razina === "nema" ? ured.oduzmiPristup(u.korisnikId, u.tvrtkaId) : ured.dajPristup(u.korisnikId, u.tvrtkaId, u.razina))),

  alat("stanje", "Datum prvog knjiženja i do kada je zaključeno", "GET", `${T}/stanje`, "cita", z.object({ tvrtkaId }),
    ({ knjige }) => knjige.stanje()),
  alat("konta_popis", "Kontni plan", "GET", `${T}/konta`, "cita", z.object({ tvrtkaId, godina: z.coerce.number().int().min(2000).max(2100).optional().describe("Samo konta s knjiženjima u toj godini") }),
    ({ knjige }, { godina }) => knjige.konta(godina ? { od: `${godina}-01-01`, do: `${godina}-12-31` } : undefined)),
  radnja("konta_dodaj", "Dodaje konta, sva ili nijedno", "POST", `${T}/konta`, "knjizi", z.object({ tvrtkaId, konta: z.array(konto).min(1).max(10_000) }),
    ({ knjige }, u) => knjige.dodajKonta(u.konta)),
  alat("skupine_konta", "Razredi i skupine kontnog plana i gotovi planovi koji se mogu učitati", "GET", `${T}/konta/skupine`, "cita", z.object({ tvrtkaId }), async ({ ured, korisnik, knjige }, u) => {
    const vrsta = (await ured.tvrtke(korisnik.id)).find((t) => t.id === u.tvrtkaId)!.vrsta;
    return { skupine: await knjige.skupineKonta(), planovi: Object.entries(GOTOVI_PLANOVI).filter(([, p]) => p.vrste.includes(vrsta)).map(([id, p]) => ({ id, naziv: p.naziv })) };
  }),
  radnja("kontni_plan_ucitaj", "Dodaje konta iz gotovog plana ili iz datoteke kojih klijent još nema. Uz samoPregled ništa ne sprema", "POST", `${T}/konta/plan`, "knjizi",
    z.object({ tvrtkaId, samoPregled: z.boolean(), plan: z.enum(Object.keys(GOTOVI_PLANOVI) as [GotoviPlan, ...GotoviPlan[]]).optional(), datoteka: z.object({ naziv: tekst(300), sadrzaj: z.base64().max(3_900_000, "Datoteka je prevelika") }).optional() })
      .refine((u) => !u.plan !== !u.datoteka, "Odaberite gotov plan ili datoteku"),
    async ({ knjige }, u) => ucitajPlan(knjige, u.plan ? gotoviPlan(u.plan) : planIzTablice(await procitajTablicu(u.datoteka!.naziv, Buffer.from(u.datoteka!.sadrzaj, "base64"))), u.samoPregled)),

  alat("bruto_bilanca", "Početno stanje, promet i saldo svakog konta", "GET", `${T}/bruto-bilanca`, "cita", z.object(razdoblje),
    ({ knjige }, u) => knjige.brutoBilanca(u)),
  alat("kartica_konta", "Knjiženja jednog konta sa saldom", "GET", `${T}/kartica`, "cita", z.object({ ...razdoblje, konto: konto.shape.broj }),
    ({ knjige }, u) => knjige.kartica(u, u.konto)),
  alat("glavna_knjiga", "Glavna knjiga: konta s početnim stanjem, prometom, saldom i svim knjiženjima u razdoblju. Kad ne stane cijela, sljedeci je konto od kojeg se nastavlja", "GET", `${T}/glavna-knjiga`, "cita",
    z.object({ ...razdoblje, konto: pocetakKonta, odKonta: konto.shape.broj.optional().describe("Nastavak: sljedeci iz prethodnog odgovora"), koliko: z.coerce.number().int().min(1).max(20_000).default(500).describe("Najviše knjiženja u odgovoru") }),
    ({ knjige }, u) => knjige.glavnaKnjiga(u, u)),
  radnja("prijedlozi_polja", "Što je u isto polje već upisano kod ovog klijenta. Nudi se osobi dok tipka", "GET", `${T}/prijedlozi/:polje`, "cita",
    z.object({ tvrtkaId, polje: z.enum(Object.keys(POLJA_PRIJEDLOGA) as [PoljePrijedloga, ...PoljePrijedloga[]]) }),
    async ({ ured, korisnik, knjige }, u) => prijedlozi(knjige, u.polje, (await ured.tvrtke(korisnik.id)).find((t) => t.id === u.tvrtkaId)?.nedostupni ?? [])),

  alat("temeljnice_popis", "Temeljnice u razdoblju, najnovije prve ako se ne traži drukčije", "GET", `${T}/temeljnice`, "cita",
    z.object({ ...razdoblje, preskoci: z.coerce.number().int().min(0).default(0), koliko: z.coerce.number().int().min(1).max(20_000).default(50), konto: pocetakKonta, redoslijed: z.enum(["uzlazno", "silazno"]).default("silazno").describe("Po datumu, pa po broju") }),
    ({ knjige }, u) => knjige.temeljnice(u, u)),

  alat("temeljnica_pregledaj", "Jedna temeljnica sa svim stavkama", "GET", `${T}/temeljnice/:temeljnicaId`, "cita", z.object({ tvrtkaId, temeljnicaId: z.uuid() }),
    async ({ knjige }, u) => (await knjige.temeljnica(u.temeljnicaId)) ?? (() => { throw new Prekrsaj("KN007", "Temeljnica ne postoji"); })()),
  radnja("temeljnica_proknjizi", "Knjiži temeljnicu. Osoba koja je prijavljena time je i odobrava", "POST", `${T}/temeljnice`, "knjizi", z.object({ ...rucnaTemeljnica, prilozi, dokumentId: z.uuid().optional() }),
    ({ knjige, korisnik }, u) => proknjiziRucno(knjige, { ...u, predlozioId: korisnik.id, odobrioId: korisnik.id })),
  radnja("temeljnica_nacini", "Može li se temeljnica ispraviti samo u iznosima, bez storna. Kad ne može, vraća razlog", "GET", `${T}/temeljnice/:temeljnicaId/ispravak`, "cita", z.object({ tvrtkaId, temeljnicaId: z.uuid() }),
    async ({ knjige }, u) => ({ zaprekaIznosa: await zaprekaIznosa(knjige, await zaIspravak(knjige, u.temeljnicaId), danas()) })),
  radnja("temeljnica_ispravi", "Stornira pogrešnu temeljnicu i knjiži ispravnu, ili ispravlja samo iznose na istoj temeljnici", "POST", `${T}/temeljnice/:temeljnicaId/ispravak`, "knjizi",
    z.object({ ...rucnaTemeljnica, prilozi, temeljnicaId: z.uuid(), razlog: tekst(300), nacin: z.enum(Object.keys(NACINI_ISPRAVKA) as [NacinIspravka, ...NacinIspravka[]]).default("storno").describe("storno: stara se stornira, a ispravna knjiži kao nova. iznosi: mijenjaju se samo iznosi iste temeljnice, u tekućoj godini, a stari ostaju zapisani"),
      verzija: z.number().int().min(0).optional().describe("Koliko je ispravaka iznosa osoba vidjela na temeljnici") }),
    ({ knjige, korisnik }, { tvrtkaId: _, temeljnicaId, razlog, nacin, verzija, ...u }) => {
      const n = { ...u, predlozioId: korisnik.id, odobrioId: korisnik.id };
      return nacin === "iznosi" ? ispraviIznose(knjige, temeljnicaId, razlog, { ...n, verzija }, danas()) : ispraviTemeljnicu(knjige, temeljnicaId, razlog, n);
    }),
  radnja("temeljnica_storniraj", "Poništava temeljnicu novim knjiženjem", "POST", `${T}/temeljnice/:temeljnicaId/storno`, "knjizi",
    z.object({ tvrtkaId, temeljnicaId: z.uuid(), datum, razlog: tekst(300) }),
    ({ knjige, korisnik }, u) => knjige.storniraj({ ...u, odobrioId: korisnik.id })),
  radnja("temeljnica_prilozi", "Veže spremljeni dokument uz proknjiženu temeljnicu. Knjiženje se ne mijenja", "POST", `${T}/temeljnice/:temeljnicaId/prilozi`, "knjizi", z.object({ tvrtkaId, temeljnicaId: z.uuid(), dokumentId: z.uuid() }),
    ({ knjige, korisnik }, u) => knjige.dodajPrilog(u.temeljnicaId, u.dokumentId, korisnik.id)),
  radnja("temeljnica_makni_prilog", "Razvezuje dokument od temeljnice. Dokument ostaje spremljen", "POST", `${T}/temeljnice/:temeljnicaId/prilozi/makni`, "knjizi", z.object({ tvrtkaId, temeljnicaId: z.uuid(), dokumentId: z.uuid() }),
    ({ knjige, korisnik }, u) => knjige.makniPrilog(u.temeljnicaId, u.dokumentId, korisnik.id)),

  alat("zakljucna_pripremi", "Priprema zaključna knjiženja, ali ih ne knjiži", "GET", `${T}/zakljucna-knjizenja`, "cita",
    z.object({ tvrtkaId, naDan: datum, konta: z.string().trim().regex(/^\d{1,8}(,\d{1,8})*$/, "Upišite početke konta odvojene zarezom"), dobit: konto.shape.broj, gubitak: konto.shape.broj }),
    ({ knjige }, u) => pripremiZakljucna(knjige, { ...u, konta: u.konta.split(",") })),
  radnja("razdoblje_zakljuci", "Trajno zaključava sva knjiženja do datuma", "POST", `${T}/zakljucenja`, "knjizi", z.object({ tvrtkaId, doDatuma: datum }),
    ({ knjige, korisnik }, u) => knjige.zakljuci(u.doDatuma, korisnik.id)),

  alat("partneri_popis", "Kupci i dobavljači", "GET", `${T}/partneri`, "cita", z.object({ tvrtkaId }), ({ knjige }) => knjige.partneri()),
  alat("otvorene_stavke", "Neplaćeni računi kupaca i dobavljača na zadani dan", "GET", `${T}/otvorene-stavke`, "cita", z.object({ tvrtkaId, naDan: datum }),
    ({ knjige }, u) => knjige.otvoreneStavke(u.naDan)),
  alat("otvorene_razlike", "Konta kupaca i dobavljača čiji se saldo razlikuje od otvorenih stavki, s knjiženjima bez partnera ili broja računa zbog kojih se razlikuje", "GET", `${T}/otvorene-stavke/razlike`, "cita", z.object({ tvrtkaId, naDan: datum }),
    ({ knjige }, u) => razlikeOtvorenih(knjige, u.naDan)),

  radnja("veze_popis", "Spojeni agenti", "GET", "/veze", "administrator", z.object({}), async ({ ured }) => ({ kljucevi: await ured.kljucevi(), tvrtke: await ured.sveTvrtke() })),
  radnja("veza_dodaj", "Novi agent s ključem koji se vidi samo jednom", "POST", "/veze", "administrator",
    z.object({ ime: tekst(100), tvrtke: z.array(tvrtkaId).max(10_000), razina: z.enum(["cita", "predlaze"]), osobni: z.boolean().default(false), mojaLozinka }),
    async ({ ured, korisnik }, u) => {
      await provjeriLozinku(ured, korisnik, u.mojaLozinka);
      const agent = await ured.dodajKorisnika(u.ime, "agent");
      for (const t of u.tvrtke) await ured.dajPristup(agent, t, u.razina);
      const kljuc = noviKljuc();
      const id = await ured.dodajKljuc(otisak(kljuc), agent);
      if (u.osobni) await ured.dopustiOsobne(id, true);
      return { kljuc };
    }),
  radnja("veza_osobni", "Uključuje ili gasi agentu pristup osobnim podacima i plaćama po imenu", "POST", "/veze/:kljucId/osobni", "administrator", z.object({ kljucId: z.uuid(), dopusteno: z.boolean() }), ({ ured }, u) => ured.dopustiOsobne(u.kljucId, u.dopusteno)),
  radnja("veza_opozovi", "Trajno gasi ključ", "POST", "/veze/:kljucId/opozovi", "administrator", z.object({ kljucId: z.uuid() }), ({ ured }, u) => ured.opozoviKljuc(u.kljucId)),
  radnja("povijest", "Što su agenti čitali i predlagali i što su osobe o tome odlučile. Osoba vidi samo svoje klijente i module, a administrator sve. Uz ostalo vraća samo ono što nije vezano uz klijenta kojeg administrator može otvoriti", "GET", "/povijest", "prijavljen",
    z.object({ tvrtkaId: tvrtkaId.optional(), ostalo: z.literal("da").optional(), od: z.iso.datetime().optional(), do: z.iso.datetime().optional(), vrsta: z.enum(VRSTE_ZAPISA).optional(), prije: z.coerce.number().int().optional(), koliko: z.coerce.number().int().min(1).max(500).default(100) }),
    async ({ ured, korisnik }, { tvrtkaId: jedna, ostalo, vrsta, koliko, ...u }) => {
      const svoje = await ured.tvrtke(korisnik.id);
      if (jedna && !svoje.some((t) => t.id === jedna) && !korisnik.administrator) throw new Odbijeno("Nemate pristup ovoj tvrtki");
      if (ostalo && !korisnik.administrator) throw new Odbijeno("Ovo smije samo administrator");
      const citanja = ["datoteka_pregledaj", ...radnje.filter((r) => r.alat && r.metoda === "GET").map((r) => r.ime)];
      const upit = {
        ...u, tvrtke: jedna ? [jedna] : korisnik.administrator ? null : svoje.map((t) => t.id), osim: ostalo && svoje.map((t) => t.id),
        ...({ citanje: { tko: "agent", uspjelo: true, samo: citanja }, prijedlog: { tko: "agent", uspjelo: true, bez: citanja }, odluka: { tko: "osoba" }, neuspjelo: { uspjelo: false } } as const)[vrsta!],
      };
      const smije = (t: ZapisTraga) => {
        const r = radnje.find((x) => x.ime === t.radnja), moduli = r ? moduliPuta(r.put.slice("/tvrtke/:tvrtkaId".length)) : [];
        return korisnik.administrator || !moduli.length || moduli.some((m) => !svoje.find((x) => x.id === t.tvrtkaId)?.nedostupni.includes(m));
      };
      const zapisi: ZapisPovijesti[] = [];
      let prije = u.prije, jos = true;
      while (jos && zapisi.length < koliko) {
        const dio = await ured.trag({ ...upit, prije, koliko });
        jos = dio.length === koliko;
        for (const t of dio) {
          if (zapisi.length === koliko) { jos = true; break; }
          prije = t.id;
          if (!smije(t)) continue;
          const { predmeti, odluke, vrsta: tko, ...z } = t, p = PRIJEDLOZI[t.radnja], svoja = ODLUKE[t.radnja];
          zapisi.push({
            ...z, opis: NAZIVI_RADNJI[t.radnja] ?? t.radnja,
            vrsta: t.greska !== null ? "neuspjelo" : tko === "osoba" ? "odluka" : citanja.includes(t.radnja) ? "citanje" : "prijedlog",
            ekran: t.greska === null && t.tvrtka && !ostalo ? (p ? (predmeti.length === 1 && predmeti[0]!.startsWith(IZMJENA) ? `izmjena/${predmeti[0]!.slice(IZMJENA.length)}` : predmeti.length === 1 && predmeti[0]!.startsWith(DOPUNA) ? `dopuna/${predmeti[0]!.slice(DOPUNA.length)}` : predmeti.length && predmeti.every((x) => x.startsWith(DOPUNA)) ? "provjera" : p.jedan && predmeti.length === 1 ? `${p.ekran}/${predmeti[0]}` : p.ekran) : BEZ_ODLUKE[t.radnja] ?? null) : null,
            odluke: tko === "osoba" ? (svoja ? [{ odluka: svoja.odluka, ime: t.ime, kada: t.kada, koliko: predmeti.length }] : []) : odluke.flatMap(({ radnja: r, ...o }) => (ODLUKE[r] ? [{ ...o, odluka: ODLUKE[r].odluka }] : [])),
            predmeta: predmeti.length,
          });
        }
      }
      return { zapisi, sljedeci: jos ? prije ?? null : null };
    }),
  ...radnjeBrisanja, ...radnjeKopija, ...radnjeBaze, ...radnjeSifri, ...radnjeAdresa,
  ...radnjeRazgovora,
  ...radnjeRacuna,
  ...radnjeERacuna,
  ...radnjePdv,
  ...radnjePotrosnje,
  ...radnjeIzvjestaja,
  ...radnjeRgfi, ...radnjePrijenosa, ...radnjeUvoza,
  ...radnjeIzvoda,
  ...radnjeImovine,
  ...radnjePlaca, ...radnjeVanjskihPlaca,
  ...radnjeIsplata,
  ...radnjeKadrovske, ...radnjeKalendara,
  ...radnjePutnih,
  ...radnjeProracuna,
  ...radnjeUlaganja, ...radnjeOsobnihFinancija,
  ...radnjePlatformi,
  ...radnjeNajma,
  ...radnjeDohotka,
  ...radnjeRobe,
  ...radnjeDokumenata,
  ...radnjePotpisa,
  ...radnjeDopuna,
  ...radnjeIzmjena(poImenu),
  ...radnjePaketa,
];
