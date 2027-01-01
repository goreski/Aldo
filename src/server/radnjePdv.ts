import { randomUUID } from "node:crypto";
import { z } from "zod";
import { evidencija, pregledajPrijavu, provjeriRucno, razdobljaGodine, razdobljePdv, REDCI, redciZapisa, sastaviObrazac, zakljuciPrijavu, zbirne } from "../pdv.ts";
import { pdvXml, zbirnaXml } from "../pdvXml.ts";
import { Prekrsaj } from "../knjige.ts";
import { obrazacPdv } from "../obrasci/pdv.ts";
import { obrazacZbirna } from "../obrasci/zbirna.ts";
import { alat, danas, centi, datum, eura, konto, pdf, type Radnja, radnja, sada, T, tekst, tvrtkaId } from "./radnja.ts";

const razdoblje = z.string().trim().regex(/^\d{4}-(0[1-9]|1[0-2]|T[1-4])$/, "Razdoblje pišite kao 2026-11 ili 2026-T4").describe("Mjesec kao 2026-11 ili tromjesečje kao 2026-T4");
const P = `${T}/pdv/:razdoblje`, uPrijavi = { tvrtkaId, razdoblje };
const redak = z.string().refine((r) => REDCI[r] && !REDCI[r].zbroj, "Taj redak ne postoji ili se sam zbraja")
  .describe(`Redak obrasca: ${Object.entries(REDCI).filter(([, r]) => !r.zbroj).map(([k, r]) => `${k} ${r.naziv}`).join("; ")}`);
const rucni = (iznos: z.ZodType<number>) => z.array(z.object({
  redak, vrijednost: iznos, porez: iznos.describe("Samo za retke II. i III. Kod darovane hrane je vrijednost pri prodaji"),
  konto: konto.shape.broj.optional().describe("Konto na kojem je porez knjižen"), opis: tekst(300).describe("Odakle je podatak, na primjer broj carinske deklaracije"),
})).max(200);

export const radnjePdv: Radnja[] = [
  alat("pdv_razdoblja", "Razdoblja PDV-a u godini: iznos za uplatu (pozitivan) ili povrat (negativan), rok predaje i je li prijava zaključena", "GET", `${T}/pdv`, "cita",
    z.object({ tvrtkaId, godina: z.coerce.number().int().min(2000).max(2100) }),
    async ({ knjige }, u) => {
      const p = await knjige.postavke(), d = danas();
      if (!p) throw new Prekrsaj("KN004", "Prvo ispunite podatke tvrtke");
      if (!p.uSustavuPdv) return { uSustavuPdv: false, razdoblja: [] };
      const razdoblja = [];
      for (const r of razdobljaGodine(u.godina, p)) {
        if (r.od > d) break;
        const { neto } = sastaviObrazac(await evidencija(knjige, r), (await knjige.pdvRucno(r.oznaka))?.podaci ?? []), z = (await knjige.pdvPrijave(r.oznaka))[0];
        razdoblja.push({ ...r, neto, traje: r.do >= d, zakljuceno: z ? { verzija: z.verzija, kada: z.kada, neto: z.podaci.obrazac.neto } : null });
      }
      return { uSustavuPdv: true, razdoblja };
    }),
  alat("pdv_prijava", "Prijava PDV-a za razdoblje po redcima obrasca, s upozorenjima i razlikama prema zaključenoj prijavi", "GET", P, "cita", z.object(uPrijavi),
    ({ knjige }, u) => pregledajPrijavu(knjige, u.razdoblje, danas())),
  alat("pdv_evidencija", "Evidencija izdanih i primljenih računa za PDV: iz čega je nastala prijava. Uz redak vraća samo račune tog retka", "GET", `${P}/evidencija`, "cita",
    z.object({ ...uPrijavi, smjer: z.enum(["izlazni", "ulazni"]).optional(), redak: z.string().optional().describe("Na primjer III.3") }),
    async ({ knjige }, u) => (await evidencija(knjige, razdobljePdv(u.razdoblje)))
      .filter((z) => (!u.smjer || z.smjer === u.smjer) && (!u.redak || redciZapisa(z).some((r) => r.redak === u.redak)))),
  alat("pdv_zbirne", "Podaci po partneru za zbirnu prijavu (ZP) i prijavu PDV-S. Predaju se mjesečno", "GET", `${P}/zbirne`, "cita", z.object(uPrijavi),
    async ({ knjige }, u) => zbirne(await evidencija(knjige, razdobljePdv(u.razdoblje)))),
  alat("pdv_rucno_spremi", "Zamjenjuje ručne podatke prijave: uvoz, ispravke pretporeza i drugo čega nema na računima. Prvo pročitajte postojeće iz pdv_prijava i pošaljite cijeli popis. Osoba ih vidi prije zaključenja",
    "POST", `${P}/rucno-eura`, "predlaze", z.object({ ...uPrijavi, stavke: rucni(eura) }),
    async ({ knjige, korisnik }, u) => {
      provjeriRucno(u.stavke, new Set((await knjige.konta()).map((k) => k.broj)));
      await knjige.spremiPdvRucno(u.razdoblje, u.stavke, korisnik.id);
      return pregledajPrijavu(knjige, u.razdoblje, danas());
    }),
  radnja("pdv_rucno", "Sprema ručne podatke prijave", "POST", `${P}/rucno`, "knjizi", z.object({ ...uPrijavi, stavke: rucni(centi) }),
    async ({ knjige, korisnik }, u) => {
      provjeriRucno(u.stavke, new Set((await knjige.konta()).map((k) => k.broj)));
      await knjige.spremiPdvRucno(u.razdoblje, u.stavke, korisnik.id);
    }),
  radnja("pdv_zakljuci", "Zaključuje prijavu i knjiži obračun PDV-a", "POST", `${P}/zakljuci`, "knjizi",
    z.object({ ...uPrijavi, datumKnjizenja: datum, neto: centi, verzija: z.int().min(1) }), ({ knjige, korisnik }, u) => zakljuciPrijavu(knjige, korisnik.id, u, danas())),
  radnja("pdv_obrazac", "Obrazac PDV kao PDF: zadnja zaključena prijava, a dok je nema, nacrt", "GET", `${P}/obrazac`, "cita", z.object({ ...uPrijavi, povrat: z.enum(["racun", "predujam"]).default("racun") }),
    async ({ knjige, korisnik }, u) => {
      const p = await knjige.postavke(), z = (await knjige.pdvPrijave(u.razdoblje))[0];
      if (!p) throw new Prekrsaj("KN004", "Prvo ispunite podatke tvrtke");
      if (u.razdoblje < "2026") throw new Prekrsaj("KN004", "Obrazac je za razdoblja od 2026., jer su raniji drukčiji");
      return pdf(`PDV-${u.razdoblje}`, await obrazacPdv(razdobljePdv(u.razdoblje), z?.podaci ?? (await pregledajPrijavu(knjige, u.razdoblje, danas())), p, { povrat: u.povrat, sastavio: korisnik.ime, nacrt: !z }));
    }),
  radnja("pdv_zbirna_obrazac", "Obrazac ZP ili PDV-S za mjesec kao PDF", "GET", `${P}/zbirne/obrazac`, "cita", z.object({ ...uPrijavi, obrazac: z.enum(["zp", "pdv-s"]) }),
    async ({ knjige, korisnik }, u) => {
      const p = await knjige.postavke(), r = razdobljePdv(u.razdoblje);
      if (!p) throw new Prekrsaj("KN004", "Prvo ispunite podatke tvrtke");
      const { zp, pdvS } = zbirne(await evidencija(knjige, r));
      return pdf(`${u.obrazac.toUpperCase()}-${u.razdoblje}`, await obrazacZbirna(u.obrazac, r, u.obrazac === "zp" ? zp : pdvS, p, korisnik.ime));
    }),
  radnja("pdv_datoteka", "Zadnja zaključena prijava PDV-a kao XML za ePoreznu", "GET", `${P}/datoteka`, "knjizi", z.object({ ...uPrijavi, povrat: z.enum(["racun", "predujam"]).default("racun") }),
    async ({ knjige, korisnik }, u) => {
      const p = await knjige.postavke(), z = (await knjige.pdvPrijave(u.razdoblje))[0];
      if (!p) throw new Prekrsaj("KN004", "Prvo ispunite podatke tvrtke");
      if (!z) throw new Prekrsaj("KN004", "Prvo zaključite prijavu");
      return { naziv: `PDV-${u.razdoblje}.xml`, sadrzaj: pdvXml(razdobljePdv(u.razdoblje), z.podaci, p, u.povrat, { id: randomUUID(), vrijeme: sada(), autor: korisnik.ime }) };
    }),
  radnja("pdv_zbirna_datoteka", "Zbirna prijava ili PDV-S za mjesec kao XML za ePoreznu", "GET", `${P}/zbirne/datoteka`, "knjizi", z.object({ ...uPrijavi, obrazac: z.enum(["zp", "pdv-s"]) }),
    async ({ knjige, korisnik }, u) => {
      const p = await knjige.postavke(), r = razdobljePdv(u.razdoblje);
      if (!p) throw new Prekrsaj("KN004", "Prvo ispunite podatke tvrtke");
      if (r.do >= danas()) throw new Prekrsaj("KN004", "Mjesec još traje, pa se iznosi mogu promijeniti");
      const { zp, pdvS } = zbirne(await evidencija(knjige, r));
      return { naziv: `${u.obrazac.toUpperCase()}-${u.razdoblje}.xml`, sadrzaj: zbirnaXml(u.obrazac, r, u.obrazac === "zp" ? zp : pdvS, p, { id: randomUUID(), vrijeme: sada(), autor: korisnik.ime }) };
    }),
];
