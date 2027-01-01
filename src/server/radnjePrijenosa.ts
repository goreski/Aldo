import { z } from "zod";
import { Prekrsaj } from "../knjige.ts";
import { odabrano } from "../preneseno.ts";
import { izradiPreneseni, pregledPrijenosa, sviPreneseni } from "./pregledPrijenosa.ts";
import { alat, danas, type Okolnosti, type Radnja, radnja, T, tvrtkaId } from "./radnja.ts";

const P = `${T}/prijenos`;
async function kontekst({ ured, korisnik, knjige, nedostupni }: Okolnosti, id: string) {
  const tvrtka = (await ured.tvrtke(korisnik.id)).find((t) => t.id === id)!;
  return { knjige, tvrtka, nedostupni, danas: danas(), sastavio: korisnik.ime };
}
const datoteka = (naziv: string, sadrzaj: Uint8Array) => ({ naziv, sadrzaj: Buffer.from(sadrzaj).toString("base64") });

export const radnjePrijenosa: Radnja[] = [
  alat("prijenos_pregledaj", "Za knjige prenesene iz drugog programa: koji dokumenti po godinama postoje, jesu li iz starog programa ili ih je Aldo sastavio iz knjiga, i što nedostaje. Nijedan nije dokaz da je prijava predana", "GET", P, "cita", z.object({ tvrtkaId }),
    async (o, u) => pregledPrijenosa(await kontekst(o, u.tvrtkaId))),
  radnja("prijenos_tvrtka", "Podaci tvrtke iz starog programa, za prvi upis", "GET", `${P}/tvrtka`, "cita", z.object({ tvrtkaId }), async ({ knjige }) => odabrano(await knjige.preneseno(), "tvrtka")[0] ?? null),
  radnja("prijenos_dokument", "Dokument prenesene godine", "GET", `${P}/:godina/dokument`, "cita", z.object({ tvrtkaId, godina: z.coerce.number().int().min(1990).max(2100), kljuc: z.string().max(60) }), async (o, u) => {
    const d = await izradiPreneseni(await kontekst(o, u.tvrtkaId), u.godina, u.kljuc);
    return datoteka(d.naziv, d.sadrzaj);
  }),
  radnja("prijenos_sve", "Svi dokumenti prenesenih godina u jednoj ZIP datoteci", "GET", `${P}/sve`, "cita", z.object({ tvrtkaId }), async (o, u) => {
    const k = await kontekst(o, u.tvrtkaId);
    if (!(await k.knjige.stanje()).preneseno) throw new Prekrsaj("KN007", "U ovoj tvrtki nema prenesenih knjiga");
    return datoteka(`${k.tvrtka.naziv} prijenos.zip`.replace(/[\\/:*?"<>|]+/g, " "), await sviPreneseni(k));
  }),
];
