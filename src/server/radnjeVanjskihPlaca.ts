import { z } from "zod";
import { Prekrsaj } from "../knjige.ts";
import { IZVORI_PLACE } from "../uvoz/place/index.ts";
import { type KontaVanjske, NAZIVI_KONTA_VANJSKE, proknjiziVanjsku, VRSTE_OBRACUNA, type VrstaObracuna } from "../vanjskePlace.ts";
import { ZADANA_VANJSKE, zadanaKonta } from "../zadanaKonta.ts";
import { alat, datum, konto, type Okolnosti, type Radnja, radnja, T, tekst, tvrtkaId } from "./radnja.ts";

const P = `${T}/place/vanjske`, brojKonta = konto.shape.broj;
const izvor = z.enum(Object.keys(IZVORI_PLACE) as [string, ...string[]]).describe("Sustav u kojem je plaća obračunata");
const datoteke = z.array(z.object({ naziv: tekst(200), sadrzaj: z.base64().max(20_000_000, "Datoteka je prevelika") })).min(1, "Dodajte datoteku").max(10);
const mjesec = z.string().trim().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Mjesec pišite kao 2026-12");
const konta = z.object(Object.fromEntries(Object.keys(NAZIVI_KONTA_VANJSKE).map((k) => [k, brojKonta])) as Record<keyof KontaVanjske, typeof brojKonta>);

const klijent = async ({ ured, korisnik }: Okolnosti, id: string) => (await ured.tvrtke(korisnik.id)).find((t) => t.id === id)!;
async function procitaj(o: Okolnosti, u: { tvrtkaId: string; izvor: string; datoteke: z.infer<typeof datoteke> }) {
  const t = await klijent(o, u.tvrtkaId), i = IZVORI_PLACE[u.izvor]!;
  if (!i.vrste.includes(t.vrsta)) throw new Prekrsaj("KN004", `${i.naziv} se ne koristi za ovu vrstu klijenta`);
  return i.procitaj(u.datoteke.map((d) => ({ naziv: d.naziv, sadrzaj: new Uint8Array(Buffer.from(d.sadrzaj, "base64")) })), { oib: t.oib ?? (await o.knjige.postavke())?.oib });
}

export const radnjeVanjskihPlaca: Radnja[] = [
  alat("vanjske_place_popis", "Plaće obračunate u drugom sustavu i proknjižene u Aldu, i sustavi iz kojih klijent može učitati obračun, na primjer COP za proračunske korisnike", "GET", P, "cita", z.object({ tvrtkaId }),
    async (o, u) => {
      const { vrsta } = await klijent(o, u.tvrtkaId);
      return {
        izvori: Object.entries(IZVORI_PLACE).filter(([, i]) => i.vrste.includes(vrsta)).map(([id, { naziv, adresa, uputa }]) => ({ id, naziv, adresa, uputa })),
        place: (await o.knjige.vanjskePlace()).map(({ obracun: { bruto, zaIsplatu }, ...p }) => ({ ...p, bruto, zaIsplatu })),
      };
    }),
  radnja("vanjska_placa_pregledaj", "Čita obračun plaće iz datoteka drugog sustava i predlaže konta. Ništa se ne sprema", "POST", `${P}/pregled`, "knjizi", z.object({ tvrtkaId, izvor, datoteke }),
    async (o, u) => ({ obracun: (await procitaj(o, u)).obracun, postavke: await o.knjige.postavkeVanjskePlace(u.izvor) ?? { konta: zadanaKonta(await o.knjige.konta(), ZADANA_VANJSKE), elementi: {} } })),
  radnja("vanjska_placa_proknjizi", "Knjiži obračun iz drugog sustava i pamti odabrana konta", "POST", `${P}/proknjizi`, "knjizi",
    z.object({ tvrtkaId, izvor, datoteke, mjesec, vrsta: z.enum(Object.keys(VRSTE_OBRACUNA) as [VrstaObracuna, ...VrstaObracuna[]]), datum, konta, elementi: z.record(z.string().regex(/^\d{3,5}$/), brojKonta) }),
    async (o, u) => proknjiziVanjsku(o.knjige, o.korisnik.id, IZVORI_PLACE[u.izvor]!, { izvor: u.izvor, mjesec: u.mjesec, vrsta: u.vrsta, datum: u.datum, postavke: { konta: u.konta, elementi: u.elementi } }, await procitaj(o, u))),
];
