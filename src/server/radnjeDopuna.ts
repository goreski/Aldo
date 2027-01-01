import { z } from "zod";
import type { Dopuna } from "../dopune.ts";
import { type Knjige, Prekrsaj } from "../knjige.ts";
import type { Modul } from "../moduli.ts";
import { redDopune, stoNedostaje, vidiDopunu } from "./dopune.ts";
import { alat, type Radnja, radnja, T, tvrtkaId } from "./radnja.ts";
import { obracunAgenta } from "./radnjePutnih.ts";

const D = `${T}/dopune`, jedna = { tvrtkaId, dopunaId: z.uuid() };
const nadji = async (knjige: Knjige, id: string, nedostupni: Modul[]): Promise<Dopuna> => {
  const d = (await knjige.dopune()).find((x) => x.id === id);
  if (!d || !vidiDopunu(d, nedostupni)) throw new Prekrsaj("KN007", "Prijedlog ne postoji. Možda je već spremljen ili odbačen");
  return d;
};

export const radnjeDopuna: Radnja[] = [
  alat("dopune_popis", "Prijedlozi spremljeni bez obaveznog podatka, koje osoba dopunjuje u Aldu. Ako podatak doznate, pošaljite ga istim alatom uz dopunaId", "GET", D, "cita", z.object({ tvrtkaId }),
    async ({ knjige, korisnik, nedostupni }) => (await knjige.dopune()).filter((d) => vidiDopunu(d, nedostupni)).map((d) => {
      const { naslov, ...r } = redDopune(d);
      return korisnik.vrsta === "osoba" ? { ...r, naslov } : r;
    })),
  radnja("dopuna_pregledaj", "Nepotpun prijedlog sa svim podacima koje je agent upisao", "GET", `${D}/:dopunaId`, "cita", z.object(jedna), ({ knjige, nedostupni }, u) => nadji(knjige, u.dopunaId, nedostupni)),
  radnja("dopuna_zavrsi", "Uklanja prijedlog koji je osoba dopunila i spremila u modulu. Putni nalog s priloženim obračunom zatim traži i obračun", "POST", `${D}/:dopunaId/zavrsi`, "knjizi", z.object({ ...jedna, nalogId: z.uuid().optional() }),
    async ({ knjige, korisnik, nedostupni }, u) => {
      const d = await nadji(knjige, u.dopunaId, nedostupni), obracun = d.vrsta === "putni" && u.nalogId ? d.podaci.obracun : undefined;
      if (!obracun) { await knjige.obrisiDopunu(d.id); return { dalje: false }; }
      await knjige.spremiDopunu({ id: d.id, vrsta: "obracun", podaci: { nalogId: u.nalogId, obracun }, nedostaje: stoNedostaje(obracunAgenta, obracun, "obracun") }, korisnik.id);
      return { dalje: true };
    }),
  radnja("dopuna_obrisi", "Odbacuje nepotpun prijedlog", "POST", `${D}/:dopunaId/obrisi`, "knjizi", z.object(jedna), 
    async ({ knjige, nedostupni }, u) => {
      const d = await nadji(knjige, u.dopunaId, nedostupni);
      await knjige.obrisiDopunu(d.id);
      if (d.dokumentId) await knjige.oznaciDokument(d.dokumentId, { stanje: "spremljen", biljeska: "Prijedlog je odbačen" });
    }),
];
