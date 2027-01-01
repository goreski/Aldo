import { z } from "zod";
import { Prekrsaj } from "../knjige.ts";
import { VRSTE_PDV, type VrstaPdv } from "../racuni.ts";
import { type NacrtRobe, type NoviRobni, proknjiziNacrt, proknjiziRobni, racuniBezRobe, stanjeZaliha, VRSTE_ROBNIH, type VrstaRobnog } from "../roba.ts";
import { dopunaId, opusti, razvrstaj, uzDopune, UZ_DOPUNU } from "./dopune.ts";
import { alat, centi, datum, eura, konto, neobvezno, type Radnja, radnja, razdoblje, T, tekst, tvrtkaId } from "./radnja.ts";

const R = `${T}/roba`, brojKonta = konto.shape.broj;
const cijeli = z.int().min(-1e12).max(1e12);
const decimalno = (m: number, sto: string) => z.number().min(-1e9).max(1e9).refine((x) => Math.abs(x * m - Math.round(x * m)) < 1e-4, `${sto} ima previše decimala`).transform((x) => Math.round(x * m));
const vrsta = z.enum(Object.keys(VRSTE_ROBNIH) as [VrstaRobnog, ...VrstaRobnog[]])
  .describe("pocetno = zaliha iz drugog programa, već knjižena u glavnoj knjizi; primka = ulaz od dobavljača; izdatnica = prodaja ili utrošak; premjestaj = u drugo skladište; inventura = izbrojeno stanje");
const dokument = (iznos: z.ZodType<number>) => ({
  vrsta, datum, skladisteId: z.uuid(), uSkladisteId: z.uuid().optional().describe("Samo za premještaj"), racunId: z.uuid().optional().describe("Račun dobavljača uz primku ili račun kupcu uz izdatnicu, iz roba_racuni"),
  zavisni: iznos.refine((x) => x > 0, "Iznos mora biti veći od nule").optional().describe("Prijevoz, carina i drugo što ulazi u nabavnu vrijednost"), zavisniRacunId: z.uuid().optional().describe("Račun prijevoznika ili špeditera, ako zavisni troškovi nisu na računu za robu"), konto: brojKonta.optional().describe("Samo za izdatnicu koja ne ide na uobičajeni konto troška"), opis: neobvezno(300),
});
const stavka = { kolicina: cijeli, vrijednost: centi.optional() };
const upis = z.object({ tvrtkaId, ...dokument(centi), stavke: z.array(z.object({ artiklId: z.uuid(), ...stavka })).min(1).max(2000) });
const pdv = z.enum(Object.keys(VRSTE_PDV).filter((v) => VRSTE_PDV[v as VrstaPdv].smjer !== "ulazni") as [VrstaPdv, ...VrstaPdv[]]);

const noviDokument = z.object({
  ...dokument(eura), stavke: z.array(z.object({
    artiklId: z.uuid().optional().describe("Iz artikli_popis"), novi: z.object({ naziv: tekst(500), jm: tekst(20), cijena: decimalno(10_000, "Cijena").describe("Prodajna cijena bez PDV-a"), pdv }).optional().describe("Umjesto artiklId, za artikl kojeg nema u cjeniku"),
    kolicina: decimalno(1000, "Količina").describe("Kod inventure izbrojena količina"), vrijednost: eura.optional().describe("Ukupna nabavna vrijednost stavke"),
  }).refine((s) => !s.artiklId !== !s.novi, "Upišite ili artiklId ili novi")).min(1).max(2000),
      });

export const radnjeRobe: Radnja[] = [
  alat("skladista_popis", "Skladišta i njihova konta", "GET", `${R}/skladista`, "cita", z.object({ tvrtkaId }), ({ knjige }) => knjige.skladista()),
  radnja("skladiste_spremi", "Dodaje ili mijenja skladište", "POST", `${R}/skladista`, "knjizi",
    z.object({ tvrtkaId, id: z.uuid().optional(), naziv: tekst(100), konto: brojKonta, kontoNabave: brojKonta, kontoTroska: brojKonta, kontoManjka: brojKonta, kontoViska: brojKonta }),
    async ({ knjige }, { tvrtkaId: _, id, ...s }) => {
      if (s.konto === s.kontoNabave) throw new Prekrsaj("KN004", "Račun dobavljača mora ići na drugi konto, a ne izravno na zalihu");
      return { id: await knjige.spremiSkladiste(s, id) };
    }),
  alat("zalihe_stanje", "Količina, vrijednost i prosječna nabavna cijena po skladištu i artiklu na zadani dan, uz usporedbu s glavnom knjigom", "GET", R, "cita", z.object({ tvrtkaId, naDan: datum }), ({ knjige }, u) => stanjeZaliha(knjige, u.naDan)),
  alat("roba_kartica", "Svi ulazi i izlazi jednog artikla", "GET", `${R}/kartica`, "cita", z.object({ tvrtkaId, artiklId: z.uuid(), skladisteId: z.uuid().optional() }), ({ knjige }, u) => knjige.karticaRobe(u.artiklId, u.skladisteId)),
  alat("roba_dokumenti", "Primke, izdatnice, međuskladišnice i inventure u razdoblju", "GET", `${R}/dokumenti`, "cita", z.object(razdoblje), ({ knjige }, u) => knjige.robniDokumenti(u)),
  alat("roba_racuni", "Računi dobavljača bez primke i računi kupcima čija roba još nije skinuta sa zalihe", "GET", `${R}/racuni`, "cita", z.object({ tvrtkaId }), ({ knjige }) => racuniBezRobe(knjige)),
  alat("roba_predlozi", "Predlaže dokumente skladišta, koje osoba pregleda i knjiži. Vrijednost se upisuje samo za početno stanje i primku, a izlaz Aldo računa po prosječnoj cijeni. Dokumenti istog artikla moraju ići redom po datumu. " + UZ_DOPUNU,
    "POST", `${R}/prijedlozi`, "predlaze",
    z.object({
      tvrtkaId, dokumenti: z.array(opusti(noviDokument).extend({ dopunaId })).min(1).max(100),
    }),
    async ({ knjige, korisnik }, u) => {
      const { puni, spremi } = await razvrstaj(knjige, korisnik.id, "roba", noviDokument, u.dokumenti, {
        jos: (d) => (d.stavke ?? []).flatMap((s, i) => {
          if (s.artiklId && s.novi) throw new Prekrsaj("KN004", "Upišite ili artiklId ili novi");
          return s.artiklId || s.novi ? [] : [`stavke.${i + 1}.artiklId`];
        }),
      });
      const skladista = new Set((await knjige.skladista()).map((s) => s.id)), artikli = new Map((await knjige.artikli()).map((a) => [a.id, a]));
      for (const d of puni) {
        if (!skladista.has(d.skladisteId) || (d.uSkladisteId && !skladista.has(d.uSkladisteId))) throw new Prekrsaj("KN007", "Skladište ne postoji");
        for (const s of d.stavke) if (s.artiklId && !artikli.get(s.artiklId)?.zaliha) throw new Prekrsaj("KN007", `Artikl ${artikli.get(s.artiklId)?.naziv ?? s.artiklId} ne postoji ili se ne vodi na zalihi`);
      }
      const prijedlozi: string[] = [];
      for (const d of puni) prijedlozi.push(await knjige.spremiRobniNacrt(d as NacrtRobe, korisnik.id));
      return uzDopune({ prijedlozi }, await spremi());
    }),
  alat("roba_prijedlozi", "Dokumenti skladišta koji čekaju osobu", "GET", `${R}/prijedlozi`, "cita", z.object({ tvrtkaId }), ({ knjige }) => knjige.robniNacrti()),
  radnja("roba_prijedlog_proknjizi", "Knjiži predloženi dokument skladišta", "POST", `${R}/prijedlozi/:prijedlogId/proknjizi`, "knjizi", z.object({ tvrtkaId, prijedlogId: z.uuid() }), ({ knjige, korisnik }, u) => proknjiziNacrt(knjige, korisnik.id, u.prijedlogId)),
  radnja("roba_prijedlog_obrisi", "Odbacuje predloženi dokument skladišta", "POST", `${R}/prijedlozi/:prijedlogId/obrisi`, "knjizi", z.object({ tvrtkaId, prijedlogId: z.uuid() }), ({ knjige }, u) => knjige.obrisiRobniNacrt(u.prijedlogId)),
  alat("roba_pregledaj", "Jedan dokument skladišta sa stavkama", "GET", `${R}/dokumenti/:dokumentId`, "cita", z.object({ tvrtkaId, dokumentId: z.uuid() }), async ({ knjige }, u) => {
    const d = await knjige.robni(u.dokumentId);
    if (!d) throw new Prekrsaj("KN007", "Dokument ne postoji");
    return d;
  }),
  radnja("roba_proknjizi", "Upisuje i knjiži dokument skladišta", "POST", `${R}/dokumenti`, "knjizi", upis, ({ knjige, korisnik }, { tvrtkaId: _, ...n }) => proknjiziRobni(knjige, korisnik.id, n as NoviRobni)),
  radnja("roba_ponisti", "Poništava dokument skladišta iza kojeg nema novijih za istu robu", "POST", `${R}/dokumenti/:dokumentId/ponisti`, "knjizi", z.object({ tvrtkaId, dokumentId: z.uuid(), datum, razlog: tekst(300) }),
    ({ knjige, korisnik }, u) => knjige.ponistiRobni(u.dokumentId, korisnik.id, u.datum, u.razlog)),
];
