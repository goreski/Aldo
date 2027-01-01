import { z } from "zod";
import { isteci } from "../arhiv.ts";
import { Prekrsaj } from "../knjige.ts";
import { DODATNE, type Dodatna, type Kalendar, moguceDodatne, OBLICI, type Oblik, plusDana, postavkeKalendara, rokovi } from "../rokovi.ts";
import { alat, datum, type Okolnosti, type Radnja, radnja, T, tekst, tvrtkaId } from "./radnja.ts";

const K = `${T}/kalendar`, NAJVISE_DANA = 400;
const vrstaKlijenta = async ({ ured, korisnik }: Okolnosti, id: string) => (await ured.tvrtke(korisnik.id)).find((t) => t.id === id)!.vrsta;

export const radnjeKalendara: Radnja[] = [
  alat("kalendar", "Zakonski rokovi klijenta, vlastiti podsjetnici i isteci iz osobnog arhiva u razdoblju", "GET", K, "cita",
    z.object({ tvrtkaId, od: datum, do: datum }).refine((u) => u.do <= plusDana(u.od, NAJVISE_DANA), "Razdoblje je predugo"),
    async (o, u): Promise<Kalendar> => {
      const { knjige, nedostupni } = o, p = await postavkeKalendara(knjige);
      return {
        rokovi: await rokovi(knjige, { vrsta: await vrstaKlijenta(o, u.tvrtkaId), nedostupni, kalendar: p.postavke }, u.od, u.do),
        podsjetnici: await knjige.podsjetnici(u), obavljeno: await knjige.obavljeniRokovi(), isteci: nedostupni.includes("arhiv") ? [] : isteci(await knjige.arhiv(), u.od, u.do), ...p,
      };
    }),
  radnja("kalendar_postavke_spremi", "Način oporezivanja i dodatne obveze po kojima se računaju rokovi", "POST", `${K}/postavke`, "knjizi",
    z.object({ tvrtkaId, oblik: z.enum(Object.keys(OBLICI) as [Oblik, ...Oblik[]]), dodatne: z.array(z.enum(Object.keys(DODATNE) as [Dodatna, ...Dodatna[]])).max(20) }),
    async (o, u) => {
      const moguce = moguceDodatne(await vrstaKlijenta(o, u.tvrtkaId), u.oblik);
      await o.knjige.spremiPostavkeKalendara({ oblik: u.oblik, dodatne: moguce.filter((d) => u.dodatne.includes(d)) });
    }),
  radnja("rok_oznaci", "Označava da je obveza obavljena ili to poništava. Ništa ne predaje i ne knjiži", "POST", `${K}/obavljeno`, "knjizi",
    z.object({ tvrtkaId, kljuc: z.string().trim().regex(/^[a-z0-9-]+:[\w-]{1,40}$/, "Oznaka roka nije ispravna"), obavljen: z.boolean() }),
    ({ knjige, korisnik }, u) => knjige.oznaciRok(u.kljuc, u.obavljen ? korisnik.id : null)),
  radnja("podsjetnik_spremi", "Dodaje vlastiti podsjetnik u kalendar klijenta", "POST", `${K}/podsjetnici`, "knjizi", z.object({ tvrtkaId, datum, tekst: tekst(200) }),
    async ({ knjige, korisnik }, u) => ({ id: await knjige.dodajPodsjetnik(u, korisnik.id) })),
  radnja("podsjetnik_obrisi", "Briše podsjetnik iz kalendara klijenta", "POST", `${K}/podsjetnici/:podsjetnikId/obrisi`, "knjizi", z.object({ tvrtkaId, podsjetnikId: z.uuid() }),
    async ({ knjige }, u) => { if (!(await knjige.obrisiPodsjetnik(u.podsjetnikId))) throw new Prekrsaj("KN007", "Podsjetnik ne postoji"); }),
];
