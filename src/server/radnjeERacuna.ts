import { z } from "zod";
import { type Okolina, OKOLINE, VRSTE_ODBIJANJA } from "../fiskal.ts";
import { Prekrsaj } from "../knjige.ts";
import { alat, danas, datum, type Radnja, radnja, T, tekst, tvrtkaId } from "./radnja.ts";
import { nasRacun, osvjeziStanja, posaljiERacun, posrednikZa, preuzmiPrimljene, uzPosrednika, xmlRacuna } from "./otprema.ts";
import { POSREDNICI } from "./posrednici/index.ts";
import type { VrstaOdbijanja } from "./posrednici/posrednik.ts";

const E = `${T}/eracuni`;
const nema = (): never => { throw new Prekrsaj("KN004", "Klijent nema odabranog posrednika za eRačune"); };
const vrsta = z.enum(Object.keys(POSREDNICI) as [string, ...string[]]);
const racunId = z.uuid();
const prijeDana = (n: number) => new Date(Date.parse(danas()) - n * 86_400_000).toISOString().slice(0, 10);

export const radnjeERacuna: Radnja[] = [
  alat("posrednik_pregledaj", "Odabrani posrednik za eRačune i oni koji se mogu odabrati. Pristupni podaci se ne pokazuju", "GET", `${T}/posrednik`, "cita", z.object({ tvrtkaId }),
    async ({ ured }, u) => {
      const p = await ured.posrednik(u.tvrtkaId);
      return { odabran: p && { vrsta: p.vrsta, okolina: p.okolina }, moguci: Object.entries(POSREDNICI).map(([vrsta, { naziv, polja }]) => ({ vrsta, naziv, polja })) };
    }),
  radnja("posrednik_spremi", "Odabire posrednika za eRačune i provjerava prijavu kod njega", "POST", `${T}/posrednik`, "administrator",
    z.object({ tvrtkaId, vrsta, okolina: z.enum(Object.keys(OKOLINE) as [Okolina, ...Okolina[]]), pristup: z.record(z.string().max(40), z.string().trim().max(500)) }),
    async ({ ured }, u) => {
      await ured.smijeVan(u.tvrtkaId);
      const p = POSREDNICI[u.vrsta]!, oib = (await (await ured.knjigeZaAldo(u.tvrtkaId)).postavke())?.oib;
      if (!oib) throw new Prekrsaj("KN004", "Prije odabira posrednika ispunite podatke tvrtke");
      const pristup = Object.fromEntries(p.polja.flatMap(({ ime, naziv, neobvezno }) => {
        if (!u.pristup[ime] && !neobvezno) throw new Prekrsaj("KN004", `Nedostaje podatak: ${naziv}`);
        return u.pristup[ime] ? [[ime, u.pristup[ime]]] : [];
      }));
      await uzPosrednika(() => p.provjeri({ okolina: u.okolina, oib, pristup }));
      await ured.spremiPosrednika(u.tvrtkaId, { vrsta: u.vrsta, okolina: u.okolina, pristup });
    }),
  radnja("posrednik_ukloni", "Briše posrednika i pristupne podatke. Novi se računi više ne šalju", "POST", `${T}/posrednik/ukloni`, "administrator", z.object({ tvrtkaId }), ({ ured }, u) => ured.spremiPosrednika(u.tvrtkaId, null)),

  radnja("eracun_posalji", "Ponovno šalje eRačun koji nije otišao", "POST", `${T}/racuni/izlazni/:racunId/eracun`, "knjizi", z.object({ tvrtkaId, racunId }), ({ ured }, u) => posaljiERacun(ured, u.tvrtkaId, u.racunId)),
  radnja("eracun_xml", "eRačun u obliku UBL: poslani, ili onakav kakav će otići", "GET", `${T}/racuni/izlazni/:racunId/eracun`, "cita", z.object({ tvrtkaId, racunId }),
    async ({ knjige }, u) => {
      const r = await knjige.racun(u.racunId);
      if (!r?.eracun) throw new Prekrsaj("KN007", "Taj račun ne ide kao eRačun");
      return { naziv: `eracun-${r.oznaka}.xml`, sadrzaj: (await knjige.poslaniXml(u.racunId)) ?? xmlRacuna(r, r.eracun) };
    }),
  radnja("eracuni_osvjezi", "Pita posrednika što je s poslanim eRačunima", "POST", `${T}/racuni/izlazni/osvjezi`, "knjizi", z.object({ tvrtkaId }), ({ ured }, u) => uzPosrednika(() => osvjeziStanja(ured, u.tvrtkaId))),

  alat("naplate_popis", "Naplate eRačuna koje treba prijaviti Poreznoj upravi", "GET", `${T}/racuni/izlazni/naplate`, "cita", z.object({ tvrtkaId, doDatuma: datum }), ({ knjige }, u) => knjige.naplateZaPrijavu(u.doDatuma)),
  radnja("naplate_prijavi", "Prijavljuje naplate Poreznoj upravi preko posrednika", "POST", `${T}/racuni/izlazni/naplate`, "knjizi", z.object({ tvrtkaId, doDatuma: datum }),
    async ({ ured, knjige, korisnik }, u) => {
      const x = await posrednikZa(ured, u.tvrtkaId, knjige) ?? nema();
      let prijavljeno = 0, preskoceno = 0;
      for (const n of await knjige.naplateZaPrijavu(u.doDatuma)) {
        const r = (await knjige.racun(n.racunId))!, e = r.eracun;
        if (e!.posrednik !== x.vrsta || e!.okolina !== x.veza.okolina) { preskoceno++; continue; }
        await uzPosrednika(() => x.p.prijaviNaplatu(x.veza, e!.vanjskiId!, { datum: n.datum, iznos: n.iznos / 100, nacin: r.sadrzaj.nacinPlacanja === "O" ? "Z" : "T" }, nasRacun(r)));
        await knjige.zabiljeziNaplatu(n.racunId, n.datum, n.iznos, korisnik.id);
        prijavljeno++;
      }
      return { prijavljeno, preskoceno };
    }),

  alat("eracuni_primljeni", "eRačuni koje su poslali dobavljači", "GET", E, "cita", z.object({ tvrtkaId }), ({ knjige }) => knjige.primljeniERacuni()),
  radnja("eracuni_preuzmi", "Preuzima nove eRačune dobavljača od posrednika među dokumente", "POST", `${E}/preuzmi`, "predlaze", z.object({ tvrtkaId, od: datum.optional() }),
    async ({ ured, knjige, korisnik }, u) => ({ novih: await preuzmiPrimljene(ured, u.tvrtkaId, knjige, korisnik.id, u.od ?? prijeDana(60)) })),
  radnja("eracun_odbij", "Odbija primljeni eRačun i to prijavljuje Poreznoj upravi. Ne može se poništiti", "POST", `${E}/odbij`, "knjizi",
    z.object({ tvrtkaId, dokumentId: z.uuid(), vrsta: z.enum(Object.keys(VRSTE_ODBIJANJA) as [VrstaOdbijanja, ...VrstaOdbijanja[]]), razlog: tekst(1000) }),
    async ({ ured, knjige, korisnik }, u) => {
      const x = await posrednikZa(ured, u.tvrtkaId, knjige) ?? nema(), e = (await knjige.primljeniERacuni()).find((y) => y.dokumentId === u.dokumentId);
      if (!e || e.odbijen) throw new Prekrsaj("KN007", "Taj eRačun nije primljen ili je već odbijen");
      if (e.posrednik !== x.vrsta || e.okolina !== x.veza.okolina) throw new Prekrsaj("KN004", "eRačun je stigao preko drugog posrednika, pa ga odbijte kod njega");
      await uzPosrednika(() => x.p.odbij(x.veza, e.vanjskiId, { datum: danas(), vrsta: u.vrsta, razlog: u.razlog }));
      await knjige.zabiljeziOdbijanje(e, u.razlog, korisnik.id);
    }),
];
