import { z } from "zod";
import {
  danaOdsutnosti, evidencijaMjeseca, type KadrovskiPodaci, nedostaje, ODSUTNOSTI, type Odsutnost, potvrdiMjesec, PRAZNI, provjeriDan, provjeriKadrovske, provjeriOdsutnosti, rokovi, stanjeOdmora, upozorenjaSati,
  VRSTE_UGOVORA, type VrstaOdsutnosti, type VrstaUgovora, zbrojiSate,
} from "../kadrovska.ts";
import { type Knjige, Prekrsaj } from "../knjige.ts";
import { type Radnik, uMjesecu } from "../place.ts";
import type { Korisnik } from "../ured.ts";
import { dopunaId, opusti, razvrstaj, uzDopune, UZ_DOPUNU } from "./dopune.ts";
import { alat, danas, datum, neobvezno, type Radnja, radnja, T, tekst, tvrtkaId } from "./radnja.ts";

const K = `${T}/kadrovska`, V = `${K}/vrijeme/:mjesec`;
const mjesec = z.string().trim().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Mjesec pišite kao 2026-12");
const godina = z.coerce.number().int().min(2000).max(2100);
const sifra = tekst(20).describe("Evidencijski broj radnika");
const vrsta = z.enum(Object.keys(ODSUTNOSTI) as [VrstaOdsutnosti, ...VrstaOdsutnosti[]]).describe(Object.entries(ODSUTNOSTI).map(([k, o]) => `${k} = ${o.naziv}`).join("; "));
const odsutnost = { vrsta, od: datum, do: datum.describe("Zadnji dan odsutnosti"), napomena: neobvezno(500) };
const novaOdsutnost = z.object({ sifra, ...odsutnost });
const sati = z.number().min(0).max(24).refine((x) => Math.abs(x * 100 - Math.round(x * 100)) < 1e-6, "Sati smiju imati najviše dvije decimale").default(0);
const vrijeme = z.string().trim().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Vrijeme pišite kao 08:00").optional();
const dan = z.object({ dan: datum, pocetak: vrijeme, kraj: vrijeme, redovni: sati, prekovremeni: sati, nocni: sati.describe("Dio redovnih i prekovremenih"), teren: sati.describe("Dio redovnih i prekovremenih"), pripravnost: sati, zastoj: sati });
export const kadrovski = z.object({
  spol: z.enum(["M", "Ž"]).optional(), drzavljanstvo: neobvezno(100), dozvola: neobvezno(200), dozvolaDo: datum.optional(), obrazovanje: neobvezno(300), mjestoRada: neobvezno(200),
  ugovor: z.enum(Object.keys(VRSTE_UGOVORA) as [VrstaUgovora, ...VrstaUgovora[]]), datumUgovora: datum.optional(), ugovorDo: datum.optional(), probniDo: datum.optional(),
  prijavaMirovinsko: datum.optional(), prijavaZdravstveno: datum.optional(), odjava: datum.optional(), razlogPrestanka: neobvezno(300),
  odmorDana: z.int().min(0).max(60), prijenos: z.record(z.string().regex(/^\d{4}$/), z.int().min(0).max(60)), uvjerenja: z.array(z.object({ naziv: tekst(200), datum: datum.optional(), vrijediDo: datum.optional() })).max(100), napomena: neobvezno(2000),
});

const nadjiRadnika = async (knjige: Knjige, id: string): Promise<Radnik> => {
  const r = (await knjige.radnici()).find((x) => x.id === id);
  if (!r) throw new Prekrsaj("KN007", "Radnik ne postoji");
  return r;
};
const poSifri = async (knjige: Knjige) => {
  const m = new Map((await knjige.radnici()).map((r) => [r.sifra, r.id]));
  return (s: string): string => m.get(s) ?? ((): never => { throw new Prekrsaj("KN007", `Radnik ${s} ne postoji`); })();
};
const tko = (k: Korisnik, r: Radnik) => (k.vrsta === "osoba" ? { id: r.id, sifra: r.sifra, ime: r.ime, prezime: r.prezime } : { sifra: r.sifra });
const vrstaZa = (k: Korisnik, v: VrstaOdsutnosti) => (k.vrsta === "osoba" || v === "godisnji" ? v : ODSUTNOSTI[v].placeno ? "druga plaćena" : "druga neplaćena");
const vidiOdsutnost = (k: Korisnik, o: Odsutnost, r: Radnik) => ({ id: o.id, ...(k.vrsta === "osoba" ? { radnikId: o.radnikId, napomena: o.napomena } : {}), sifra: r.sifra, vrsta: vrstaZa(k, o.vrsta), od: o.od, do: o.do, dana: danaOdsutnosti(o.od, o.do), potvrdena: o.potvrdena, predlozio: o.predlozio });

async function mjesecni(knjige: Knjige, m: string) {
  const [upisani, odsutnosti, potvrdeni, prekovremeni] = [await knjige.upisaniDani(m), await knjige.odsutnosti(), new Map((await knjige.radniMjeseci(m)).map((p) => [p.radnikId, p])), await knjige.prekovremeniPrije(m)];
  return (r: Radnik) => {
    const p = potvrdeni.get(r.id), dani = p?.dani ?? evidencijaMjeseca(r, m, upisani.filter((u) => u.radnikId === r.id).map(({ radnikId: _, ...d }) => d), odsutnosti.filter((o) => o.radnikId === r.id));
    return { dani, zbroj: zbrojiSate(dani), potvrda: p ? { potvrdio: p.potvrdio, kada: p.kada } : null, upozorenja: upozorenjaSati(dani, prekovremeni[r.id] ?? 0) };
  };
}
const bezVrste = (z: ReturnType<typeof zbrojiSate>) => {
  const { odsutnosti, ...ostalo } = z, { godisnji = 0, ...druge } = odsutnosti;
  return { ...ostalo, godisnji, drugeOdsutnosti: Object.values(druge).reduce((a, x) => a + x, 0) };
};

export const radnjeKadrovske: Radnja[] = [
  alat("kadrovska_pregled", "Zaposleni s godišnjim odmorom, rokovima koji istječu i podacima koji nedostaju u evidenciji. Agent umjesto imena dobiva evidencijski broj", "GET", K, "cita", z.object({ tvrtkaId, godina: godina.optional() }),
    async ({ knjige, korisnik }, u) => {
      const [kadrovski_, odsutnosti] = [new Map((await knjige.kadrovski()).map((k) => [k.radnikId, k.podaci])), await knjige.odsutnosti()], d = danas();
      return (await knjige.radnici()).filter((r) => r.potvrden).map((r) => {
        const k = kadrovski_.get(r.id) ?? PRAZNI, njegove = odsutnosti.filter((o) => o.radnikId === r.id), sada = njegove.find((o) => o.potvrdena && o.od <= d && o.do >= d);
        return {
          ...tko(korisnik, r), radnoMjesto: r.radnoMjesto, zaposlenOd: r.zaposlenOd, zaposlenDo: r.zaposlenDo, ugovor: k.ugovor, odmor: stanjeOdmora(r, k, njegove, u.godina ?? Number(d.slice(0, 4)), d),
          rokovi: korisnik.vrsta === "osoba" ? rokovi(r, k, d) : rokovi(r, k, d).map((x) => ({ datum: x.datum })), nedostaje: nedostaje(r, k), odsutan: sada ? { vrsta: vrstaZa(korisnik, sada.vrsta), do: sada.do } : null,
        };
      });
    }),
  radnja("kadrovski_pregledaj", "Evidencija jednog radnika, bez podataka o plaći", "GET", `${K}/radnici/:radnikId`, "cita", z.object({ tvrtkaId, radnikId: z.uuid() }),
    async ({ knjige }, u) => {
      const r = await nadjiRadnika(knjige, u.radnikId), podaci: KadrovskiPodaci = (await knjige.kadrovski()).find((k) => k.radnikId === r.id)?.podaci ?? PRAZNI;
      const { id, sifra: s, ime, prezime, oib, datumRodenja, adresa, radnoMjesto, zaposlenOd, zaposlenDo, tjedniSati } = r;
      return { radnik: { id, sifra: s, ime, prezime, oib, datumRodenja, adresa, radnoMjesto, zaposlenOd, zaposlenDo, tjedniSati }, podaci, nedostaje: nedostaje(r, podaci), rokovi: rokovi(r, podaci, danas()) };
    }),
  radnja("kadrovski_spremi", "Sprema evidenciju radnika", "POST", `${K}/radnici/:radnikId`, "knjizi", kadrovski.extend({ tvrtkaId, radnikId: z.uuid() }),
    async ({ knjige }, { tvrtkaId: _, radnikId, ...k }) => {
      provjeriKadrovske(k, await nadjiRadnika(knjige, radnikId));
      await knjige.spremiKadrovske(radnikId, k);
    }),

  alat("odsutnosti_popis", "Odsutnosti radnika koje dodiruju zadanu godinu. Agent ne vidi razlog, osim godišnjeg odmora", "GET", `${K}/odsutnosti`, "cita", z.object({ tvrtkaId, godina }),
    async ({ knjige, korisnik }, u) => {
      const radnici = new Map((await knjige.radnici()).map((r) => [r.id, r]));
      return (await knjige.odsutnosti()).filter((o) => o.od <= `${u.godina}-12-31` && o.do >= `${u.godina}-01-01`).map((o) => vidiOdsutnost(korisnik, o, radnici.get(o.radnikId)!));
    }),
  alat("odsutnosti_predlozi", `Predlaže godišnje odmore, bolovanja i druge odsutnosti, na primjer iz tablice. Osoba ih potvrđuje. ${UZ_DOPUNU}`, "POST", `${K}/odsutnosti/prijedlozi`, "predlaze", z.object({ tvrtkaId, odsutnosti: z.array(opusti(novaOdsutnost).extend({ dopunaId })).min(1).max(500) }),
    async ({ knjige, korisnik }, u) => {
      const { puni, spremi } = await razvrstaj(knjige, korisnik.id, "odsutnost", novaOdsutnost, u.odsutnosti), id = await poSifri(knjige), nove = puni.map(({ sifra: s, ...o }) => ({ ...o, radnikId: id(s) }));
      await provjeriOdsutnosti(knjige, nove);
      const odsutnosti = nove.length ? await knjige.dodajOdsutnosti(nove, korisnik.id) : [];
      return uzDopune({ odsutnosti }, await spremi());
    }),
  radnja("odsutnost_dodaj", "Upisuje odsutnost radnika", "POST", `${K}/odsutnosti`, "knjizi", z.object({ tvrtkaId, radnikId: z.uuid(), ...odsutnost }),
    async ({ knjige, korisnik }, { tvrtkaId: _, ...o }) => {
      await provjeriOdsutnosti(knjige, [o]);
      return { id: (await knjige.dodajOdsutnosti([o], korisnik.id, korisnik.id))[0] };
    }),
  radnja("odsutnosti_potvrdi", "Potvrđuje predložene odsutnosti", "POST", `${K}/odsutnosti/potvrdi`, "knjizi", z.object({ tvrtkaId, odsutnosti: z.array(z.uuid()).min(1).max(1000) }), ({ knjige, korisnik }, u) => knjige.potvrdiOdsutnosti(u.odsutnosti, korisnik.id)),
  radnja("odsutnost_obrisi", "Briše odsutnost", "POST", `${K}/odsutnosti/:odsutnostId/obrisi`, "knjizi", z.object({ tvrtkaId, odsutnostId: z.uuid() }), ({ knjige }, u) => knjige.obrisiOdsutnost(u.odsutnostId)),

  alat("radno_vrijeme_popis", "Sati svih radnika u mjesecu, s upozorenjima i podatkom je li evidencija potvrđena", "GET", V, "cita", z.object({ tvrtkaId, mjesec }),
    async ({ knjige, korisnik }, u) => {
      const za = await mjesecni(knjige, u.mjesec);
      return (await knjige.radnici()).filter((r) => r.potvrden && uMjesecu(r, u.mjesec)).map((r) => {
        const { zbroj, potvrda, upozorenja } = za(r);
        return { ...tko(korisnik, r), zbroj: korisnik.vrsta === "osoba" ? zbroj : bezVrste(zbroj), potvrda, upozorenja };
      });
    }),
  radnja("radno_vrijeme_pregledaj", "Evidencija radnog vremena jednog radnika po danima", "GET", `${V}/radnici/:radnikId`, "cita", z.object({ tvrtkaId, mjesec, radnikId: z.uuid() }),
    async ({ knjige, korisnik }, u) => {
      const r = await nadjiRadnika(knjige, u.radnikId);
      return { radnik: tko(korisnik, r), ...(await mjesecni(knjige, u.mjesec))(r) };
    }),
  radnja("radno_vrijeme_godina", "Svi dani jednog radnika u godini", "GET", `${K}/vrijeme/godina/:godina/radnici/:radnikId`, "cita", z.object({ tvrtkaId, godina, radnikId: z.uuid() }),
    async ({ knjige }, u) => {
      const r = await nadjiRadnika(knjige, u.radnikId), dani = [];
      for (let m = 1; m <= 12; m++) dani.push(...(await mjesecni(knjige, `${u.godina}-${String(m).padStart(2, "0")}`))(r).dani);
      return dani;
    }),
  alat("radno_vrijeme_upisi", "Upisuje sate po danima, na primjer iz tablice ili sa sata za prijavu. Dani koji se ne upišu računaju se prema tjednoj satnici. Osoba pregleda i potvrđuje mjesec", "POST", `${K}/vrijeme/upis`, "predlaze",
    z.object({ tvrtkaId, dani: z.array(dan.extend({ sifra })).min(1).max(5000) }),
    async ({ knjige, korisnik }, u) => {
      const id = await poSifri(knjige);
      u.dani.forEach(provjeriDan);
      await knjige.upisiDane(u.dani.map(({ sifra: s, ...d }) => ({ ...d, radnikId: id(s) })), korisnik.id);
      return { upisano: u.dani.length };
    }),
  radnja("radni_dan_spremi", "Upisuje sate jednog dana, ili bez sati vraća uobičajene", "POST", `${K}/vrijeme/dan`, "knjizi", dan.extend({ tvrtkaId, radnikId: z.uuid(), uobicajeno: z.boolean().default(false) }),
    async ({ knjige, korisnik }, { tvrtkaId: _, uobicajeno, ...d }) => {
      if (uobicajeno) return knjige.obrisiDan(d.radnikId, d.dan);
      provjeriDan(d);
      await knjige.upisiDane([d], korisnik.id);
    }),
  radnja("radni_mjesec_potvrdi", "Potvrđuje evidenciju radnog vremena", "POST", `${V}/potvrdi`, "knjizi", z.object({ tvrtkaId, mjesec, radnici: z.array(z.object({ radnikId: z.uuid(), sati: z.number().min(0) })).min(1).max(5000) }),
    ({ knjige, korisnik }, u) => potvrdiMjesec(knjige, korisnik.id, u.mjesec, u.radnici, danas())),
  radnja("radni_mjesec_otvori", "Ponovno otvara potvrđenu evidenciju radi ispravka", "POST", `${V}/otvori`, "knjizi", z.object({ tvrtkaId, mjesec, radnikId: z.uuid() }), ({ knjige }, u) => knjige.otvoriRadniMjesec(u.radnikId, u.mjesec)),
];
