import { randomUUID } from "node:crypto";
import { z } from "zod";
import { Prekrsaj } from "../knjige.ts";
import { obrazacPotrosnja } from "../obrasci/potrosnja.ts";
import { mjesecPotrosnje, potrosnjaXml, pregledajPotrosnju, sastaviRetke } from "../potrosnja.ts";
import { alat, danas, pdf, type Radnja, radnja, sada, T, tvrtkaId } from "./radnja.ts";

const mjesec = z.string().trim().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Mjesec pišite kao 2026-11").describe("Mjesec kao 2026-11"), P = `${T}/potrosnja`, uMjesecu = z.object({ tvrtkaId, mjesec });

export const radnjePotrosnje: Radnja[] = [
  alat("potrosnja_godina", "Porez na potrošnju ugostitelja po mjesecima: osnovica, porez te rokovi za Obrazac PP-MI-PO i uplatu", "GET", P, "cita",
    z.object({ tvrtkaId, godina: z.coerce.number().int().min(2000).max(2100) }),
    async ({ knjige }, u) => {
      const p = await knjige.postavke(), d = danas();
      if (!p) throw new Prekrsaj("KN004", "Prvo ispunite podatke tvrtke");
      const racuni = await knjige.racuniPotrosnje({ od: `${u.godina}-01-01`, do: `${u.godina}-12-31` });
      const mjeseci = Array.from({ length: 12 }, (_, i) => mjesecPotrosnje(`${u.godina}-${String(i + 1).padStart(2, "0")}`)).filter((m) => m.od <= d).map((m) => {
        const redci = sastaviRetke(racuni.filter((r) => r.datum >= m.od && r.datum <= m.do), p);
        return { ...m, traje: m.do >= d, osnovica: redci.reduce((a, r) => a + r.osnovica, 0), porez: redci.reduce((a, r) => a + r.porez, 0) };
      });
      return { obveznik: !!p.porezNaPotrosnju || racuni.length > 0, mjeseci };
    }),
  alat("potrosnja_mjesec", "Obrazac PP-MI-PO za mjesec: redci po općini i stopi, računi od kojih je nastao i upozorenja", "GET", `${P}/:mjesec`, "cita", uMjesecu,
    ({ knjige }, u) => pregledajPotrosnju(knjige, u.mjesec, danas())),
  radnja("potrosnja_obrazac", "Obrazac PP-MI-PO za mjesec kao PDF", "GET", `${P}/:mjesec/obrazac`, "cita", uMjesecu,
    async ({ knjige }, u) => {
      const d = await pregledajPotrosnju(knjige, u.mjesec, danas());
      return pdf(`PP-MI-PO-${u.mjesec}`, await obrazacPotrosnja(d, (await knjige.postavke())!, d.mjesec.do >= danas()));
    }),
  radnja("potrosnja_datoteka", "Obrazac PP-MI-PO za mjesec kao XML za ePoreznu", "GET", `${P}/:mjesec/datoteka`, "knjizi", uMjesecu,
    async ({ knjige, korisnik }, u) => {
      const d = await pregledajPotrosnju(knjige, u.mjesec, danas());
      if (d.mjesec.do >= danas()) throw new Prekrsaj("KN004", "Mjesec još traje, pa se iznosi mogu promijeniti");
      return { naziv: `PP-MI-PO-${u.mjesec}.xml`, sadrzaj: potrosnjaXml(d, (await knjige.postavke())!, { id: randomUUID(), vrijeme: sada(), autor: korisnik.ime }) };
    }),
];
