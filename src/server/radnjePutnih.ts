import { z } from "zod";
import { type Knjige, Prekrsaj } from "../knjige.ts";
import type { Radnik } from "../place.ts";
import {
  INOZEMNE, izracunajPut, type KontaPutnih, NAJVISA_DNEVNICA, NAJVISE_PO_KILOMETRU, NAZIVI_KONTA_PUTNIH, POCETNE, postavkeZaPut, proknjiziPut, provjeriNalog, type PutniNalog, stavkePuta, TROSKOVI_PUTA, type VrstaTroska, VOZILA, type Vozilo,
} from "../putni.ts";
import type { Korisnik } from "../ured.ts";
import { dopunaId, opusti, razvrstaj, uzDopune, UZ_DOPUNU } from "./dopune.ts";
import { alat, centi, danas, datum, eura, konto, neobvezno, type Radnja, radnja, T, tekst, tvrtkaId } from "./radnja.ts";

const P = `${T}/putni`, brojKonta = konto.shape.broj;
const vrijeme = z.string().trim().regex(/^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/, "Vrijeme pišite kao 2026-05-04T06:30").refine((t) => !Number.isNaN(Date.parse(`${t}Z`)), "Vrijeme nije ispravno");
const popis = (o: Record<string, string>) => Object.entries(o).map(([k, n]) => `${k} = ${n}`).join("; ");
const pozitivan = (iznos: z.ZodType<number>) => iznos.refine((x) => x > 0, "Iznos mora biti veći od nule"), nenegativan = (iznos: z.ZodType<number>) => iznos.refine((x) => x >= 0, "Iznos ne može biti manji od nule");

const nalog = (iznos: z.ZodType<number>) => z.object({
  datum: datum.describe("Dan izdavanja naloga, najkasnije dan polaska"), odrediste: tekst(200), svrha: tekst(500), od: datum.describe("Predviđeni polazak"), do: datum.describe("Predviđeni povratak"),
  vozilo: z.enum(Object.keys(VOZILA) as [Vozilo, ...Vozilo[]]).describe(popis(VOZILA)), automobil: neobvezno(100).describe("Marka i registracija, obavezno za privatni automobil"), predujam: nenegativan(iznos).describe("Odobreni predujam, 0 ako ga nema"), napomena: neobvezno(1000),
});
const obracun = (iznos: z.ZodType<number>, tecaj: z.ZodType<number>) => z.object({
  datum: datum.describe("Dan obračuna, ujedno dan knjiženja"), datumIsplate: datum, polazak: vrijeme.describe("Sva vremena su po hrvatskom vremenu"), povratak: vrijeme,
  drzave: z.array(z.object({ drzava: z.enum(Object.keys(INOZEMNE) as [string, ...string[]]), od: vrijeme })).max(30).default([]).describe("Strane države redom. Prva počinje prelaskom hrvatske granice, a zrakoplovom dva sata prije polijetanja iz Hrvatske. Prazno za put u zemlji"),
  granica: vrijeme.optional().describe("Povratak preko hrvatske granice"), tecajUsd: tecaj.optional().describe("Koliko dolara vrijedi jedan euro, samo za države s dnevnicom u dolarima"),
  udaljeno: z.boolean().default(true).describe("Odredište je udaljeno barem 30 km"), obroci: z.array(z.int().min(0).max(2)).max(400).default([]).describe("Koliko je glavnih obroka (ručak, večera) bilo osigurano, za svaku dnevnicu redom iz izračuna. Doručak se ne broji"),
  automobil: z.object({ brojiloOd: z.int().min(0).max(9_999_999), brojiloDo: z.int().min(0).max(9_999_999), kilometara: z.int().min(1).max(100_000), relacija: tekst(300) }).optional().describe("Samo za privatni automobil"),
  troskovi: z.array(z.object({ vrsta: z.enum(Object.keys(TROSKOVI_PUTA) as [VrstaTroska, ...VrstaTroska[]]).describe(popis(TROSKOVI_PUTA)), opis: tekst(300), iznos: pozitivan(iznos), platio: z.enum(["radnik", "tvrtka"]).describe("Radniku se vraća samo ono što je sam platio") })).max(200).default([]).describe("Računi s puta"),
  predujam: nenegativan(iznos).describe("Predujam koji je radnik stvarno primio"), izvjesce: z.string().trim().max(5000).default("").describe("Kratko izvješće o onome što je obavljeno"),
});
const nalogAgenta = nalog(eura);
export const obracunAgenta = obracun(eura, z.number().min(0.1).max(10).transform((x) => Math.round(x * 10_000)));
const samoObracun = z.object({ obracun: obracunAgenta }), oboje = z.object({ nalogId: z.uuid().optional(), radnik: tekst(20), nalog: nalogAgenta, obracun: opusti(obracunAgenta).optional() });

const nadji = async (knjige: Knjige, id: string): Promise<PutniNalog> => {
  const p = (await knjige.putni()).find((x) => x.id === id);
  if (!p) throw new Prekrsaj("KN007", "Putni nalog ne postoji");
  return p;
};
const radnikPo = async (knjige: Knjige, uvjet: (r: Radnik) => boolean): Promise<Radnik> => {
  const r = (await knjige.radnici()).find(uvjet);
  if (!r) throw new Prekrsaj("KN007", "Radnik ne postoji");
  return r;
};
const osobaNaloga = (k: Korisnik, r: Pick<Radnik, "sifra" | "ime" | "prezime" | "radnoMjesto">) => (k.vrsta === "osoba" ? { sifra: r.sifra, ime: `${r.ime} ${r.prezime}`, radnoMjesto: r.radnoMjesto } : { sifra: r.sifra });

async function pregled(knjige: Knjige, korisnik: Korisnik, id: string) {
  const { proknjizeno, ...p } = await nadji(knjige, id), postavke = await postavkeZaPut(knjige);
  const izracun = proknjizeno?.izracun ?? (p.obracun && izracunajPut(p.obracun, p.nalog.vozilo, postavke ?? POCETNE));
  return { ...p, radnik: osobaNaloga(korisnik, proknjizeno?.radnik ?? (await radnikPo(knjige, (r) => r.id === p.radnikId))), izracun, stavke: izracun && postavke && stavkePuta(p.obracun!, izracun, postavke.konta), kilometar: postavke?.kilometar ?? POCETNE.kilometar };
}

export const radnjePutnih: Radnja[] = [
  alat("putni_popis", "Putni nalozi tvrtke: nacrti koje osoba još nije izdala, izdani i proknjiženi", "GET", P, "cita", z.object({ tvrtkaId }),
    async ({ knjige, korisnik }) => {
      const radnici = new Map((await knjige.radnici()).map((r) => [r.id, r])), postavke = await knjige.postavkePutnih() ?? POCETNE;
      return (await knjige.putni()).map((p) => ({
        id: p.id, oznaka: p.oznaka, radnik: osobaNaloga(korisnik, radnici.get(p.radnikId)!), odrediste: p.nalog.odrediste, svrha: p.nalog.svrha, od: p.obracun?.polazak.slice(0, 10) ?? p.nalog.od, do: p.obracun?.povratak.slice(0, 10) ?? p.nalog.do,
        predlozio: p.predlozio, odAgenta: p.odAgenta || p.obracunOdAgenta, imaObracun: !!p.obracun, trosak: p.obracun && (p.proknjizeno?.izracun ?? izracunajPut(p.obracun, p.nalog.vozilo, postavke)).trosak, temeljnica: p.temeljnica, ponisten: p.ponisten,
      }));
    }),
  alat("putni_pregledaj", "Jedan putni nalog s obračunom, dnevnicama i knjiženjem", "GET", `${P}/nalozi/:nalogId`, "cita", z.object({ tvrtkaId, nalogId: z.uuid() }), ({ knjige, korisnik }, u) => pregled(knjige, korisnik, u.nalogId)),
  alat("putni_predlozi", "Priprema putni nalog, i odmah obračun ako je put završen. Osoba ga izdaje i knjiži. Uz nalogId mijenja svoj raniji prijedlog. Izdanom nalogu može se dodati samo obračun. " + UZ_DOPUNU, "POST", `${P}/prijedlozi`, "predlaze",
    z.object({ tvrtkaId, nalogId: z.uuid().optional(), dopunaId, radnik: tekst(20).optional().describe("Evidencijski broj radnika, uz nalog"), nalog: opusti(nalogAgenta).optional(), obracun: opusti(obracunAgenta).optional() }),
    async ({ knjige, korisnik }, u) => {
      const { tvrtkaId: _, ...poslano } = u, stara = u.dopunaId ? (await knjige.dopune()).find((d) => d.id === u.dopunaId) : undefined;
      let id = u.nalogId ?? (stara?.podaci.nalogId as string | undefined);
      if (!u.nalog && !(id && u.obracun) && !(stara && (u.radnik || u.obracun))) throw new Prekrsaj("KN004", "Pošaljite podatke naloga, ili nalogId i obračun");
      const uzNalog = u.nalog || stara?.vrsta === "putni" ? await razvrstaj(knjige, korisnik.id, "putni", oboje, [poslano as z.infer<typeof oboje>]) : null;
      if (uzNalog && !uzNalog.puni.length) {
        if (u.nalogId) throw new Prekrsaj("KN004", "Uz nalogId pošaljite cijeli nalog");
        return uzDopune({}, await uzNalog.spremi());
      }
      const n = uzNalog?.puni[0];
      if (!n && stara && stara.vrsta !== "obracun") throw new Prekrsaj("KN007", "Prijedlog za dopunu ne postoji");
      const uzObracun = n ? (n.obracun ? await razvrstaj(knjige, korisnik.id, "obracun", samoObracun, [{ obracun: n.obracun }]) : null) : await razvrstaj(knjige, korisnik.id, "obracun", samoObracun, [{ dopunaId: u.dopunaId, obracun: u.obracun! }], { opis: (x) => ({ podaci: { ...x, nalogId: id } }) });
      const gotov = uzObracun?.puni[0]?.obracun;
      if (gotov) izracunajPut(gotov, n?.nalog.vozilo ?? (await nadji(knjige, id!)).nalog.vozilo);
      if (n) {
        const r = await radnikPo(knjige, (x) => x.sifra === n.radnik);
        provjeriNalog(n.nalog, r);
        id = await knjige.spremiPutni({ id, radnikId: r.id, nalog: n.nalog }, korisnik.id);
      } else await nadji(knjige, id!);
      if (gotov) await knjige.spremiObracunPuta(id!, gotov, korisnik.id);
      await uzNalog?.spremi();
      const zaDopunu = await uzObracun?.spremi() ?? [];
      return uzDopune(await pregled(knjige, korisnik, id!), zaDopunu);
    }),
  radnja("putni_radnici", "Radnici kojima se može izdati putni nalog", "GET", `${P}/radnici`, "cita", z.object({ tvrtkaId }),
    async ({ knjige, korisnik }) => (await knjige.radnici()).filter((r) => r.potvrden && (!r.zaposlenDo || r.zaposlenDo >= danas())).map((r) => ({ id: r.id, ...osobaNaloga(korisnik, r) }))),
  radnja("putni_spremi", "Sprema nacrt putnog naloga", "POST", P, "knjizi", z.object({ tvrtkaId, id: z.uuid().optional(), radnikId: z.uuid(), nalog: nalog(centi) }),
    async ({ knjige, korisnik }, u) => {
      provjeriNalog(u.nalog, await radnikPo(knjige, (r) => r.id === u.radnikId));
      return { id: await knjige.spremiPutni(u, korisnik.id) };
    }),
  radnja("putni_izdaj", "Izdaje putni nalog i dodjeljuje mu broj", "POST", `${P}/nalozi/:nalogId/izdaj`, "knjizi", z.object({ tvrtkaId, nalogId: z.uuid(), verzija: z.int() }), async ({ knjige, korisnik }, u) => ({ oznaka: await knjige.izdajPutni(u.nalogId, u.verzija, korisnik.id) })),
  radnja("putni_obracun_spremi", "Sprema obračun putnog naloga", "POST", `${P}/nalozi/:nalogId/obracun`, "knjizi", z.object({ tvrtkaId, nalogId: z.uuid(), obracun: obracun(centi, z.int().min(1_000).max(100_000)) }),
    async ({ knjige, korisnik }, u) => {
      izracunajPut(u.obracun, (await nadji(knjige, u.nalogId)).nalog.vozilo);
      await knjige.spremiObracunPuta(u.nalogId, u.obracun, korisnik.id);
    }),
  radnja("putni_proknjizi", "Knjiži obračun putnog naloga", "POST", `${P}/nalozi/:nalogId/proknjizi`, "knjizi", z.object({ tvrtkaId, nalogId: z.uuid(), verzija: z.int(), zaIsplatu: centi }), ({ knjige, korisnik }, u) => proknjiziPut(knjige, korisnik.id, u.nalogId, u)),
  radnja("putni_ponisti", "Poništava izdan putni nalog. Broj ostaje u nizu", "POST", `${P}/nalozi/:nalogId/ponisti`, "knjizi", z.object({ tvrtkaId, nalogId: z.uuid(), razlog: tekst(300) }), ({ knjige }, u) => knjige.ponistiPutni(u.nalogId, u.razlog)),
  radnja("putni_obrisi", "Briše nacrt putnog naloga", "POST", `${P}/nalozi/:nalogId/obrisi`, "knjizi", z.object({ tvrtkaId, nalogId: z.uuid() }), ({ knjige }, u) => knjige.obrisiPutni(u.nalogId)),
  radnja("putni_postavke", "Konta i iznosi za putne naloge", "GET", `${P}/postavke`, "cita", z.object({ tvrtkaId }), ({ knjige }) => postavkeZaPut(knjige)),
  radnja("putni_postavke_spremi", "Sprema konta i iznose za putne naloge", "POST", `${P}/postavke`, "knjizi",
    z.object({
      tvrtkaId, konta: z.object(Object.fromEntries(Object.keys(NAZIVI_KONTA_PUTNIH).map((k) => [k, brojKonta])) as Record<keyof KontaPutnih, typeof brojKonta>),
      dnevnica: z.int().min(0).max(NAJVISA_DNEVNICA, "Neoporeziva dnevnica u zemlji je najviše 30 eura"), kilometar: z.int().min(0).max(NAJVISE_PO_KILOMETRU, "Neoporezivo je najviše 0,50 eura po kilometru"),
    }),
    async ({ knjige }, { tvrtkaId: _, ...p }) => {
      const ima = new Set((await knjige.konta()).map((k) => k.broj)), nema = Object.values(p.konta).find((k) => !ima.has(k));
      if (nema) throw new Prekrsaj("KN007", `Konto ${nema} ne postoji`);
      await knjige.spremiPostavkePutnih(p);
    }),
];
