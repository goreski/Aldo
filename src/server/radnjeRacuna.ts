import { z } from "zod";
import { NACINI_PLACANJA, type NacinPlacanja, type Okolina, OKOLINE, rokNapojnice } from "../fiskal.ts";
import { Prekrsaj } from "../knjige.ts";
import { type Postavke, izdajRacun, proknjiziUplatu, upisiNapojnicu, VRSTE_PDV, type VrstaPdv, zaprimiRacun } from "../racuni.ts";
import { ispravanIban } from "../provjere.ts";
import { jeOpcina } from "../stopeDohotka.ts";
import { posaljiNapojnicu, posaljiRacun, procitajCertifikat } from "./fiskalizacija.ts";
import { otpremaZa, otpremi } from "./otprema.ts";
import { uskladiKlijenta } from "./klijent.ts";
import { alat, centi, danas, datum, eposta, konto, neobvezno, oib, type Radnja, radnja, razdoblje, T, tekst, tvrtkaId } from "./radnja.ts";

const brojKonta = konto.shape.broj;
const pdv = z.enum(Object.keys(VRSTE_PDV) as [VrstaPdv, ...VrstaPdv[]])
  .describe(`Vrsta PDV-a: ${Object.entries(VRSTE_PDV).map(([k, v]) => `${k} = ${v.naziv}${v.smjer === "izlazni" ? " (samo izlazni)" : ""}`).join("; ")}`);
export const iban = z.string().transform((t) => t.replace(/\s/g, "").toUpperCase()).refine(ispravanIban, "IBAN nije ispravan");
const stopa = z.union([z.literal(25), z.literal(13), z.literal(5)]);
const nacin = z.enum(Object.keys(NACINI_PLACANJA) as [NacinPlacanja, ...NacinPlacanja[]]), nacini = Object.entries(NACINI_PLACANJA).map(([k, v]) => `${k} = ${v}`).join("; ");
const pristojbe = {
  pnp: z.boolean().optional().describe("true za alkoholno i osvježavajuće bezalkoholno piće, vino i pivo koje prodaje ugostitelj. Dodaje se porez na potrošnju po stopi iz podataka tvrtke"),
  povratnih: z.int().min(0).max(1000).optional().describe("Koliko povratnih boca ili limenki ima u jedinici mjere. Dodaje se povratna naknada iz podataka tvrtke"),
};

export function oblikRacuna(broj: { kolicina: z.ZodType<number>; cijena: z.ZodType<number>; popust: z.ZodType<number>; iznos: z.ZodType<number> }) {
  const zajednicko = { datum, dospijece: datum, napomena: neobvezno(2000), ispravlja: z.uuid().optional().describe("Id računa koji se ispravlja. Iznosi su tada negativni") };
  return {
    izlazni: {
      ...zajednicko, datumIsporuke: datum.optional(),
      nacinPlacanja: nacin.optional().describe(`Bez njega je transakcijski račun. ${nacini}`),
      predujam: z.boolean().optional().describe("true za račun za primljeni predujam, prije isporuke. Ima jednu stavku s količinom 1, a cijena je primljeni iznos S PDV-om. Kad je novac stigao ranije, taj dan ide u datumIsporuke. Tako se šalje i ispravak predujma, s količinom -1"),
      predujmovi: z.array(z.object({ racunId: z.uuid().describe("Id iz predujmovi_popis"), iznos: broj.iznos.optional().describe("Samo ako se troši dio predujma") })).max(50).optional()
        .describe("Predujmovi koje je kupac platio za ovu isporuku. Stavke pišite za cijelu isporuku, a Aldo sam stornira račun za predujam i umanji iznos za plaćanje"),
      narudzba: neobvezno(100).describe("Broj narudžbe na koju se kupac poziva"), ugovor: neobvezno(100).describe("Broj ugovora na koji se kupac poziva"),
      stavke: z.array(z.object({
        naziv: tekst(500), jm: tekst(20).describe("Jedinica mjere, na primjer kom ili sat"), kolicina: broj.kolicina, cijena: broj.cijena.describe("Po jedinici, bez PDV-a"),
        popust: broj.popust.optional().describe("U postocima"), pdv, razlog: neobvezno(300).describe("Odredba zakona, obvezna uz vrste oslobodeno, oslobodeno-odbitak i nula"),
        kpd: z.string().trim().regex(/^\d{2}\.\d{2}\.\d{2}$/, "KPD ima oblik 62.10.11").optional().describe("Šifra KPD 2025"), konto: brojKonta.optional().describe("Konto prihoda, ako nije uobičajen"),
        artiklId: z.uuid().optional().describe("Artikl iz cjenika. Treba za robu koja se vodi na zalihi"), ...pristojbe,
      })).min(1).max(500),
    },
    ulazni: {
      ...zajednicko, oznaka: tekst(100).describe("Broj računa kako ga je napisao dobavljač"), datumKnjizenja: datum,
      datumPdv: datum.optional().describe("Samo ako pretporez ne ulazi u razdoblje datuma knjiženja"),
      poNaplati: z.boolean().optional().describe("true ako na računu piše obračun prema naplaćenim naknadama. Pretporez se tada odbija kad je račun plaćen"),
      stavke: z.array(z.object({
        opis: tekst(500), konto: brojKonta.describe("Konto troška ili imovine"), osnovica: broj.iznos, pdv,
        pdvIznos: broj.iznos.describe("PDV koji piše na računu. Kod prijenosa porezne obveze je 0"), stopa: stopa.optional().describe("Samo kod prijenosa porezne obveze"),
        odbitakPosto: z.int().min(0).max(100).describe("Koliko se pretporeza smije odbiti, u postocima. Izvan sustava PDV-a je 0"),
      })).min(1).max(500),
    },
  };
}
const cijeli = z.int().min(-1e12).max(1e12), oblik = oblikRacuna({ kolicina: cijeli, cijena: cijeli, popust: z.int().min(0).max(10_000), iznos: centi });

const podaciPartnera = {
  naziv: tekst(200), oib: oib.optional(), straniPorezniBroj: neobvezno(30), adresa: neobvezno(200), postanskiBroj: neobvezno(12), mjesto: neobvezno(100),
  drzava: z.string().trim().regex(/^[A-Z]{2}$/, "Država ima dva velika slova").default("HR"), email: eposta.optional(), iban: iban.optional(), rokPlacanja: z.int().min(0).max(365).optional(),
  potrosac: z.boolean().optional(),
};
const stope = z.object({ 25: brojKonta, 13: brojKonta, 5: brojKonta });
const dioBroja = z.string().trim().regex(/^[0-9A-Za-z]{1,20}$/, "Oznaka prostora i uređaja smije imati samo slova i brojke");
const postavke = z.object({
  naziv: tekst(200), oib, adresa: tekst(200), postanskiBroj: tekst(12), mjesto: tekst(100), iban, email: eposta.optional(), telefon: neobvezno(40),
  uSustavuPdv: z.boolean(), poNaplati: z.boolean(), razdobljePdv: z.enum(["mjesec", "tromjesecje"]).default("mjesec"), ispostava: z.string().trim().regex(/^\d{4}$/, "Šifra ispostave ima četiri znamenke").optional(), prostor: dioBroja, uredaj: dioBroja.regex(/^\d+$/, "Oznaka uređaja je broj"),
  prviBroj: z.object({ godina: z.int().min(2000).max(2100), broj: z.int().min(1).max(9_999_999) }).optional(), rokPlacanja: z.int().min(0).max(365), napomena: neobvezno(2000), blagajnickiMaksimum: centi.min(0).optional(),
  porezNaPotrosnju: z.int().min(1).max(300, "Porez na potrošnju je najviše 3 %").optional().describe("Stopa poreza na potrošnju u postocima. Samo ugostitelji, prema odluci općine ili grada"), opcina: z.string().trim().refine(jeOpcina, "Te općine ili grada nema u šifrarniku").optional().describe("Šifra općine ili grada u kojem ugostitelj prodaje piće, iz kataloga opcine"), povratnaNaknada: centi.min(1).optional().describe("Povratna naknada po komadu ambalaže"),
  konta: z.object({ kupci: brojKonta, dobavljaci: brojKonta, prihod: brojKonta, banka: brojKonta, pdv: stope.optional(), pretporez: stope.optional(), pdvPrijenos: brojKonta.optional(), pretporezPrijenos: brojKonta.optional(), pdvObracun: brojKonta.optional(), blagajna: brojKonta.optional(), predujmovi: brojKonta.optional(), porezNaPotrosnju: brojKonta.optional(), povratnaNaknada: brojKonta.optional(), napojnice: brojKonta.optional() }),
});

const smjer = z.enum(["izlazni", "ulazni"]).describe("izlazni su računi kupcima, a ulazni računi dobavljača");
const S = `${T}/partneri/:partnerId`;

export const radnjeRacuna: Radnja[] = [
  alat("postavke_pregledaj", "Podaci tvrtke za račune: PDV status, rok plaćanja i uobičajena konta", "GET", `${T}/postavke`, "cita", z.object({ tvrtkaId }), ({ knjige }) => knjige.postavke()),
  radnja("postavke_spremi", "Sprema podatke tvrtke za račune", "POST", `${T}/postavke`, "knjizi", postavke.extend({ tvrtkaId }),
    async ({ ured, korisnik, knjige }, { tvrtkaId, ...p }) => {
      const ima = new Set((await knjige.konta()).map((k) => k.broj)), { pdv: a, pretporez: b, ...k } = p.konta;
      const nema = [...Object.values(k), ...Object.values(a ?? {}), ...Object.values(b ?? {})].find((x) => x && !ima.has(x));
      if (nema) throw new Prekrsaj("KN007", `Konto ${nema} ne postoji`);
      if (p.uSustavuPdv && !(a && b)) throw new Prekrsaj("KN004", "Odaberite konta za PDV i pretporez");
      await knjige.spremiPostavke(p as Postavke);
      await uskladiKlijenta(ured, korisnik, tvrtkaId, { naziv: p.naziv, oib: p.oib });
    }),

  radnja("partner_dodaj", "Novi kupac ili dobavljač", "POST", `${T}/partneri`, "knjizi", z.object({ tvrtkaId, ...podaciPartnera }),
    async ({ knjige }, { tvrtkaId: _, ...p }) => ({ id: await knjige.dodajPartnera(p) })),
  radnja("partner_izmijeni", "Mijenja podatke partnera. Izdani računi ostaju kakvi jesu", "POST", S, "knjizi", z.object({ tvrtkaId, partnerId: z.uuid(), ...podaciPartnera }),
    ({ knjige }, { tvrtkaId: _, partnerId, ...p }) => knjige.izmijeniPartnera(partnerId, p)),
  alat("kartica_partnera", "Sva knjiženja jednog partnera sa saldom", "GET", `${S}/kartica`, "cita", z.object({ ...razdoblje, partnerId: z.uuid() }),
    ({ knjige }, u) => knjige.karticaPartnera(u, u.partnerId)),

  alat("artikli_popis", "Cjenik: nazivi, cijene bez PDV-a i vrsta PDV-a", "GET", `${T}/artikli`, "cita", z.object({ tvrtkaId }), ({ knjige }) => knjige.artikli()),
  radnja("artikl_spremi", "Dodaje ili mijenja stavku cjenika", "POST", `${T}/artikli`, "knjizi",
    z.object({ tvrtkaId, id: z.uuid().optional(), naziv: tekst(500), jm: tekst(20), cijena: cijeli, pdv, kpd: oblik.izlazni.stavke.element.shape.kpd, konto: brojKonta.optional(), aktivan: z.boolean(), zaliha: z.boolean().default(false), ...pristojbe }),
    async ({ knjige }, { tvrtkaId: _, id, ...a }) => ({ id: await knjige.spremiArtikl(a, id) })),

  alat("racuni_popis", "Računi po datumu knjiženja, s iznosom koji još nije plaćen", "GET", `${T}/racuni`, "cita", z.object({ ...razdoblje, smjer }), ({ knjige }, u) => knjige.racuni(u.smjer, u)),
  alat("predujmovi_popis", "Primljeni predujmovi za koje isporuka još nije zaračunana. Kad kupcu pišete račun za isporuku, njegov predujam navedite u predujmovi", "GET", `${T}/racuni/predujmovi`, "cita", z.object({ tvrtkaId }), ({ knjige }) => knjige.otvoreniPredujmovi()),
  alat("racun_pregledaj", "Jedan račun sa svim stavkama", "GET", `${T}/racuni/:racunId`, "cita", z.object({ tvrtkaId, racunId: z.uuid() }),
    async ({ knjige }, u) => {
      const r = await knjige.racun(u.racunId);
      if (!r) throw new Prekrsaj("KN007", "Račun ne postoji");
      return r;
    }),
  radnja("racun_izdaj", "Izdaje račun kupcu, dodjeljuje mu broj i knjiži ga", "POST", `${T}/racuni/izlazni`, "knjizi", z.object({ tvrtkaId, partnerId: z.uuid(), dokumentId: z.uuid().optional(), ...oblik.izlazni }),
    async ({ ured, knjige, korisnik }, { tvrtkaId, ...r }) => {
      const izdan = await izdajRacun(knjige, korisnik.id, r, await otpremaZa(ured, tvrtkaId, korisnik));
      for (const id of [...izdan.prije, izdan.id]) await otpremi(ured, tvrtkaId, id);
      return izdan;
    }),
  radnja("napojnica_upisi", "Upisuje napojnicu uz fiskalizirani račun, knjiži je i prijavljuje Poreznoj upravi", "POST", `${T}/racuni/izlazni/:racunId/napojnica`, "knjizi",
    z.object({ tvrtkaId, racunId: z.uuid(), iznos: centi.min(0).describe("Cijela napojnica uz taj račun. Nula poništava pogrešan upis"), nacin: nacin.describe(`Način plaćanja napojnice. ${nacini}`) }),
    async ({ ured, knjige, korisnik }, { tvrtkaId, ...n }) => {
      await upisiNapojnicu(knjige, korisnik.id, n, danas(), rokNapojnice);
      return posaljiNapojnicu(ured, tvrtkaId, n.racunId);
    }),
  radnja("racun_fiskaliziraj", "Ponovno šalje Poreznoj upravi račun koji nema JIR", "POST", `${T}/racuni/izlazni/:racunId/fiskaliziraj`, "knjizi", z.object({ tvrtkaId, racunId: z.uuid() }),
    ({ ured }, u) => posaljiRacun(ured, u.tvrtkaId, u.racunId)),
  alat("racuni_bez_jira", "Izdani računi koji još nemaju JIR", "GET", `${T}/racuni/izlazni/bez-jira`, "cita", z.object({ tvrtkaId }), ({ knjige }) => knjige.bezJira()),
  alat("certifikat_pregledaj", "Na koga glasi certifikat za fiskalizaciju i dokad vrijedi. Ključ se ne pokazuje", "GET", `${T}/certifikat`, "cita", z.object({ tvrtkaId }),
    async ({ ured }, u) => {
      const c = await ured.certifikat(u.tvrtkaId);
      return c && { okolina: c.okolina, vlasnik: c.vlasnik, izdao: c.izdao, vrijediDo: c.vrijediDo };
    }),
  radnja("certifikat_spremi", "Učitava certifikat za fiskalizaciju. Lozinka se ne sprema", "POST", `${T}/certifikat`, "administrator",
    z.object({ tvrtkaId, okolina: z.enum(Object.keys(OKOLINE) as [Okolina, ...Okolina[]]), p12: z.base64().max(200_000, "Datoteka je prevelika"), lozinka: z.string().max(200) }),
    async ({ ured }, u) => {
      const tvrtka = await (await ured.knjigeZaAldo(u.tvrtkaId)).postavke();
      if (!tvrtka) throw new Prekrsaj("KN004", "Prije certifikata ispunite podatke tvrtke");
      const { oib, ...c } = procitajCertifikat(Buffer.from(u.p12, "base64"), u.lozinka);
      if (oib !== tvrtka.oib) throw new Prekrsaj("KN004", `Certifikat glasi na OIB ${oib}, a tvrtka ima ${tvrtka.oib}`);
      if (u.okolina === "produkcija" && /demo/i.test(c.izdao)) throw new Prekrsaj("KN004", "Demo certifikat vrijedi samo za testnu okolinu");
      await ured.spremiCertifikat(u.tvrtkaId, { ...c, okolina: u.okolina });
    }),
  radnja("certifikat_ukloni", "Briše certifikat. Novi se računi više ne fiskaliziraju", "POST", `${T}/certifikat/ukloni`, "administrator", z.object({ tvrtkaId }), ({ ured }, u) => ured.spremiCertifikat(u.tvrtkaId, null)),
  radnja("racun_zaprimi", "Upisuje i knjiži račun dobavljača", "POST", `${T}/racuni/ulazni`, "knjizi", z.object({ tvrtkaId, partnerId: z.uuid(), dokumentId: z.uuid().optional(), ...oblik.ulazni }),
    ({ knjige, korisnik }, { tvrtkaId: _, ...r }) => zaprimiRacun(knjige, korisnik.id, r)),
  radnja("uplata_proknjizi", "Zatvara otvorene račune jednog partnera", "POST", `${T}/uplate`, "knjizi",
    z.object({ tvrtkaId, partnerId: z.uuid(), datum, isprava: tekst(100), konto: brojKonta.optional(), stavke: z.array(z.object({ konto: brojKonta, veza: tekst(200), iznos: centi })).min(1).max(500) }),
    ({ knjige, korisnik }, { tvrtkaId: _, ...n }) => proknjiziUplatu(knjige, korisnik.id, n)),
];
