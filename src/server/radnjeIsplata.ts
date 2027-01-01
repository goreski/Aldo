import { z } from "zod";
import { type Knjige, Prekrsaj } from "../knjige.ts";
import {
  type Isplata, type IznosiIsplate, imaDoprinose, izracunajRedove, jeDobit, NAPOMENE_ISPLATA, NAZIVI_KONTA_ISPLATA, napojniceOsoba, nedostajeIsplati, type OdabranaKonta, OZNAKE_DJELA, type OznakaDjela, type PodaciIsplate, type PrimateljIsplate, postavkeIsplata, predloziStope,
  proknjiziIsplatu, provjeriIsplatu, stanjeNapojnica, stavkeIsplate, upozorenjaIsplate, VRSTE_ISPLATA, type VrstaIsplate, zbrojiIsplatu,
} from "../isplate.ts";
import { jeRadnik, NAPOJNICA_BEZ_POREZA, type Osoba } from "../place.ts";
import type { Korisnik } from "../ured.ts";
import { stopeOpcine } from "../stopeDohotka.ts";
import { alat, danas, centi, datum, eura, konto, type Okolnosti, type Radnja, radnja, T, tekst, tvrtkaId } from "./radnja.ts";

const P = `${T}/isplate`, brojKonta = konto.shape.broj;
const vrsta = z.enum(Object.keys(VRSTE_ISPLATA) as [VrstaIsplate, ...VrstaIsplate[]]).describe(Object.entries(VRSTE_ISPLATA).map(([k, v]) => `${k} = ${v.naziv}`).join("; "));
const oznaka = z.enum(Object.keys(OZNAKE_DJELA) as [OznakaDjela, ...OznakaDjela[]]).optional().describe(`Oznaka primitka na JOPPD-u, samo za ugovor o djelu: ${Object.entries(OZNAKE_DJELA).map(([k, n]) => `${k} = ${n}`).join("; ")}. Bez nje je 4030`);
const osnova = tekst(300).describe("Odluka ili ugovor na kojem se isplata temelji, na primjer Odluka skupštine od 15. 6. 2026.");
const unos = z.enum(["bruto", "neto"]);
const gotovina = z.boolean().optional().describe("Napojnica se isplaćuje u gotovini. Bez toga ide na račun");
const stopa = z.int().min(0).max(10_000).optional();

const nadji = async (knjige: Knjige, id: string): Promise<Isplata> => {
  const i = (await knjige.isplate()).find((x) => x.id === id);
  if (!i) throw new Prekrsaj("KN007", "Isplata ne postoji");
  return i;
};
const provjeriVrstu = async (o: Okolnosti, id: string, v: VrstaIsplate) => {
  if (jeDobit(v) && (await o.ured.tvrtke(o.korisnik.id)).find((t) => t.id === id)?.vrsta === "proracunski") throw new Prekrsaj("KN004", "Proračunski korisnik ne isplaćuje dobit");
};
async function dopuni(knjige: Knjige, p: PodaciIsplate, osobe: Osoba[]): Promise<PodaciIsplate> {
  if (jeDobit(p.vrsta)) return { ...p, redovi: p.redovi.map(({ radnikId, iznos, unos }) => ({ radnikId, iznos, unos })) };
  if (!imaDoprinose(p.vrsta)) {
    const dosad = napojniceOsoba(await knjige.isplate(), [], p.datumIsplate.slice(0, 4));
    return { ...p, redovi: p.redovi.map(({ stopa: _, drugiStup: __, ...r }) => ({ ...r, kodDrugih: r.kodDrugih ?? dosad.get(r.radnikId)?.kodDrugih ?? 0 })) };
  }
  const prijedlozi = predloziStope(osobe, await knjige.isplate());
  return { ...p, redovi: p.redovi.map((r) => ({ ...r, stopa: r.stopa ?? prijedlozi.get(r.radnikId)?.stopa, drugiStup: r.drugiStup ?? prijedlozi.get(r.radnikId)?.drugiStup })) };
}
async function spremi(o: Okolnosti, tvrtka: string, id: string | undefined, podaci: PodaciIsplate): Promise<string> {
  await provjeriVrstu(o, tvrtka, podaci.vrsta);
  const osobe = await o.knjige.osobe(), p = await dopuni(o.knjige, podaci, osobe);
  provjeriIsplatu(p, osobe);
  return o.knjige.spremiIsplatu({ id, podaci: p }, o.korisnik.id);
}

const vidiOsobu = (k: Korisnik, o: PrimateljIsplate) => (k.vrsta === "osoba" ? { sifra: o.sifra, ime: o.ime, prezime: o.prezime, oib: o.oib, opcina: o.opcina, iban: o.iban, adresa: o.adresa } : { sifra: o.sifra });
const izracun = async (knjige: Knjige, i: Isplata): Promise<(IznosiIsplate | null)[]> => i.proknjizeno ?? izracunajRedove(knjige, i.podaci);
const ukupno = async (knjige: Knjige, i: Isplata) => { const r = await izracun(knjige, i); return r.every((x): x is IznosiIsplate => x !== null) ? zbrojiIsplatu(r) : null; };
async function pregled({ knjige, korisnik }: Okolnosti, id: string) {
  const i = await nadji(knjige, id), { proknjizeno, podaci, ...o } = i, osobe = await knjige.osobe(), konta = await postavkeIsplata(knjige), u = await ukupno(knjige, i), r = await izracun(knjige, i), knjizi = !!konta && (podaci.vrsta !== "napojnica" || !!(konta.napojnice && konta.obvezaNapojnice));
  const { redovi, ...p } = podaci;
  return {
    ...o, ...p, napomena: NAPOMENE_ISPLATA[p.vrsta], ukupno: u,
    redovi: redovi.map((x, j) => ({ ...x, iznosi: r[j] ? zbrojiIsplatu([r[j]]) : null, osoba: vidiOsobu(korisnik, proknjizeno?.[j]?.osoba ?? osobe.find((y) => y.id === x.radnikId)!) })),
    nedostaje: proknjizeno ? [] : nedostajeIsplati(podaci, osobe), upozorenja: proknjizeno ? [] : await upozorenjaIsplate(knjige, podaci, osobe, u?.bruto ?? 0, konta, r),
    stavke: u && knjizi && stavkeIsplate(p.vrsta, [u], konta),
  };
}

export const radnjeIsplata: Radnja[] = [
  alat("isplate_popis", "Isplate dobiti, predujma dobiti, ugovora o djelu, autorskih honorara, naknada nadzornom odboru i napojnica: nacrti koje osoba još nije proknjižila i proknjižene", "GET", P, "cita", z.object({ tvrtkaId }),
    async ({ knjige }) => Promise.all((await knjige.isplate()).map(async (i) => ({ id: i.id, vrsta: i.podaci.vrsta, osnova: i.podaci.osnova, datum: i.podaci.datum, datumIsplate: i.podaci.datumIsplate, primatelja: i.podaci.redovi.length, predlozio: i.predlozio, odAgenta: i.odAgenta, temeljnica: i.temeljnica, storniran: i.storniran, ukupno: await ukupno(knjige, i) })))),
  alat("napojnice_stanje", "Napojnice za isplatu radnicima: koliko ih je upisano uz račune, koliko je već isplaćeno i koliko je preostalo, i koliko je svakoj osobi u godini isplaćeno bez poreza. Nacrt isplate sprema isplata_predlozi s vrstom napojnica", "GET", `${P}/napojnice`, "cita", z.object({ tvrtkaId, godina: z.coerce.number().int().min(2023).max(2100).optional().describe("Bez nje je tekuća") }),
    async ({ knjige }, u) => {
      const godina = u.godina ?? Number(danas().slice(0, 4)), dosad = napojniceOsoba(await knjige.isplate(), await knjige.place(), String(godina));
      return { ...(await stanjeNapojnica(knjige)), godina, bezPoreza: NAPOJNICA_BEZ_POREZA, osobe: (await knjige.osobe()).flatMap((o) => { const x = dosad.get(o.id); return x ? [{ sifra: o.sifra, ...x, preostalo: Math.max(0, NAPOJNICA_BEZ_POREZA - x.isplaceno - x.kodDrugih) }] : []; }) };
    }),
  radnja("isplate_osobe", "Osobe kojima se može isplatiti, sa stopom njihove općine, stupom iz zadnje isplate i napojnicama po godini", "GET", `${P}/osobe`, "cita", z.object({ tvrtkaId }), async ({ knjige }) => {
    const osobe = await knjige.osobe(), isplate = await knjige.isplate(), place = await knjige.place(), prijedlozi = predloziStope(osobe, isplate), dan = danas();
    const poGodini = [...new Set([dan, ...isplate.map((i) => i.podaci.datumIsplate), ...place.map((p) => p.datumIsplate)].map((d) => d.slice(0, 4)))].map((g) => [g, napojniceOsoba(isplate, place, g)] as const);
    return osobe.filter((o) => o.potvrden).map((o) => ({ ...prijedlozi.get(o.id), stopa: stopeOpcine(o.opcina, Number(danas().slice(0, 4)))?.niza ?? prijedlozi.get(o.id)?.stopa, id: o.id, sifra: o.sifra, ime: `${o.ime} ${o.prezime}`, uloge: o.uloge ?? [], imaIban: !!o.iban, imaOpcinu: !!o.opcina, zaposlen: jeRadnik(o) && o.zaposlenOd <= dan && (!o.zaposlenDo || o.zaposlenDo >= dan), napojnice: Object.fromEntries(poGodini.flatMap(([g, m]) => (m.has(o.id) ? [[g, m.get(o.id)!]] : []))) }));
  }),
  alat("isplata_pregledaj", "Jedna isplata po primatelju: doprinosi, porez, neto, knjiženje, što nedostaje i na što paziti", "GET", `${P}/isplata/:isplataId`, "cita", z.object({ tvrtkaId, isplataId: z.uuid() }), (o, u) => pregled(o, u.isplataId)),
  alat("isplata_predlozi", "Sprema nacrt isplate dobiti, drugog dohotka ili napojnica, koji osoba pregleda i proknjiži. Primatelj ne mora biti zaposlen, ali mora biti na popisu iz osobe_popis. Aldo računa porez i doprinose i priprema JOPPD. Dobit ne isplaćujte bez odluke članova društva. Za napojnice prvo pozovite napojnice_stanje, a podjelu među radnicima određuje poslodavac. Najam i studentski rad ovdje se ne isplaćuju, a isplate nerezidentima i u naravi Aldo ne računa", "POST", `${P}/prijedlozi`, "predlaze",
    z.object({
      tvrtkaId, isplataId: z.uuid().optional().describe("Nacrt koji mijenjate. Šalje se cijeli"), vrsta, osnova, oznaka, gotovina, datumIsplate: datum, datum: datum.optional().describe("Dan knjiženja, na primjer dan odluke. Bez njega je dan isplate"),
      unos: unos.default("bruto").describe("Jesu li iznosi bruto ili neto. Od neta Aldo izračuna bruto"),
      primatelji: z.array(z.object({
        sifra: tekst(20).describe("Evidencijski broj osobe"), iznos: eura.refine((x) => x > 0, "Iznos mora biti veći od nule"),
        stopa: eura.optional().describe("Niža stopa poreza na dohodak prema prebivalištu primatelja, u postocima. Samo za drugi dohodak. Ako je ne znate, izostavite je, a osoba je dopuni"), drugiStup: z.boolean().optional().describe("Je li osiguran i u II. mirovinskom stupu. Samo za drugi dohodak, a ako ne znate, izostavite"),
        kodDrugih: eura.refine((x) => x >= 0, "Iznos ne može biti negativan").optional().describe("Samo za napojnicu: neoporeziva napojnica koju je osoba iste godine primila kod drugih, prema njezinoj pisanoj izjavi"),
      })).min(1).max(500),
    }),
    async (o, { tvrtkaId: t, isplataId, primatelji, unos: u, datum: d, ...p }) => {
      const poSifri = new Map((await o.knjige.osobe()).filter((x) => x.potvrden).map((x) => [x.sifra, x.id])), nema = primatelji.find((x) => !poSifri.has(x.sifra));
      if (nema) throw new Prekrsaj("KN007", `Osoba ${nema.sifra} ne postoji ili još nije potvrđena`);
      const id = await spremi(o, t, isplataId, { ...p, datum: d ?? p.datumIsplate, redovi: primatelji.map(({ sifra, ...r }) => ({ radnikId: poSifri.get(sifra)!, unos: u, ...r })) });
      return pregled(o, id);
    }),
  radnja("isplata_spremi", "Sprema nacrt isplate", "POST", P, "knjizi",
    z.object({ tvrtkaId, id: z.uuid().optional(), vrsta, osnova, oznaka, gotovina, datum, datumIsplate: datum, unos, redovi: z.array(z.object({ radnikId: z.uuid(), iznos: centi, stopa, drugiStup: z.boolean().optional(), kodDrugih: centi.min(0).optional() })).max(500) }),
    async (o, { tvrtkaId: t, id, unos: u, redovi, ...p }) => ({ id: await spremi(o, t, id, { ...p, redovi: redovi.map((r) => ({ ...r, unos: u })) }) })),
  radnja("isplata_proknjizi", "Knjiži isplatu dobiti, drugog dohotka ili napojnica", "POST", `${P}/isplata/:isplataId/proknjizi`, "knjizi", z.object({ tvrtkaId, isplataId: z.uuid(), verzija: z.int(), trosak: centi, neto: centi }), ({ knjige, korisnik }, u) => proknjiziIsplatu(knjige, korisnik.id, u.isplataId, u)),
  radnja("isplata_obrisi", "Briše nacrt isplate", "POST", `${P}/isplata/:isplataId/obrisi`, "knjizi", z.object({ tvrtkaId, isplataId: z.uuid() }), ({ knjige }, u) => knjige.obrisiIsplatu(u.isplataId)),
  radnja("isplate_postavke", "Konta za isplate dobiti i drugog dohotka", "GET", `${P}/postavke`, "cita", z.object({ tvrtkaId }), ({ knjige }) => postavkeIsplata(knjige)),
  radnja("isplate_postavke_spremi", "Sprema konta za isplate dobiti i drugog dohotka", "POST", `${P}/postavke`, "knjizi",
    z.object({ tvrtkaId, konta: z.object(Object.fromEntries(Object.keys(NAZIVI_KONTA_ISPLATA).map((k) => [k, brojKonta])) as Record<keyof OdabranaKonta, typeof brojKonta>).extend({ obvezaNapojnice: brojKonta.optional() }) }),
    async ({ knjige }, u) => {
      const ima = new Set((await knjige.konta()).map((k) => k.broj)), nema = Object.values(u.konta).find((k) => k && !ima.has(k));
      if (nema) throw new Prekrsaj("KN007", `Konto ${nema} ne postoji`);
      await knjige.spremiPostavkeIsplata(u.konta);
    }),
];
