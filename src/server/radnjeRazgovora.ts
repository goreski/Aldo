import { z } from "zod";
import { adresaModela, isprobaj } from "../razgovor.ts";
import { Odbijeno } from "../ured.ts";
import { danas, neobvezno, type Radnja, radnja, T, tekst, tvrtkaId } from "./radnja.ts";

const R = `${T}/razgovori/:razgovorId`, ovaj = z.object({ tvrtkaId, razgovorId: z.uuid() });

export const radnjeRazgovora: Radnja[] = [
  radnja("razgovor_dostupan", "Klijenti za koje je uključen razgovor s modelom", "GET", "/razgovor", "prijavljen", z.object({}),
    async ({ ured, korisnik }) => {
      const p = await ured.model();
      return p ? (await ured.tvrtke(korisnik.id)).filter((t) => p.tvrtke.includes(t.id)).map((t) => t.id) : [];
    }),
  radnja("razgovori_popis", "Vlastiti razgovori o klijentu", "GET", `${T}/razgovori`, "cita", z.object({ tvrtkaId }), ({ knjige, korisnik }) => knjige.razgovori(korisnik.id)),
  radnja("razgovor_pregledaj", "Poruke jednog razgovora", "GET", R, "cita", ovaj, ({ knjige, korisnik }, u) => knjige.razgovor(u.razgovorId, korisnik.id)),
  radnja("razgovor_obrisi", "Briše vlastiti razgovor. Prijedlozi i dokumenti iz njega ostaju", "POST", `${R}/obrisi`, "cita", ovaj, ({ knjige, korisnik }, u) => knjige.obrisiRazgovor(u.razgovorId, korisnik.id)),

  radnja("model_pregledaj", "Postavke modela za razgovor, bez ključa, i potrošnja u ovom mjesecu", "GET", "/model", "administrator", z.object({}),
    async ({ ured }) => {
      const p = await ured.model(), { kljuc: _, ...postavke } = p ?? { kljuc: "" };
      return { postavke: p && postavke, potrosnja: await ured.potrosnja(danas().slice(0, 7)), tvrtke: (await ured.sveTvrtke()).map(({ id, naziv, vrsta }) => ({ id, naziv, vrsta })) };
    }),
  radnja("model_spremi", "Isproba pružatelja modela i sprema postavke. Bez novog ključa ostaje prijašnji, ako je adresa ista", "POST", "/model", "administrator",
    z.object({ adresa: adresaModela, model: tekst(200), modelSlika: neobvezno(200), kljuc: neobvezno(500), granica: z.int().min(100_000, "Granica je najmanje 100.000 tokena").max(1e12), tvrtke: z.array(tvrtkaId).max(10_000), osobni: z.boolean().default(false) }),
    async ({ ured }, u) => {
      const prije = await ured.model(), kljuc = u.kljuc ?? (prije?.adresa === u.adresa ? prije.kljuc : undefined);
      if (!kljuc) throw new Odbijeno("Upišite ključ pružatelja");
      const p = { ...u, kljuc };
      if (!prije || kljuc !== prije.kljuc || u.adresa !== prije.adresa || u.model !== prije.model || u.modelSlika !== prije.modelSlika) await isprobaj(p);
      await ured.spremiModel(p);
    }),
  radnja("model_iskljuci", "Gasi razgovor i briše ključ pružatelja", "POST", "/model/iskljuci", "administrator", z.object({}), ({ ured }) => ured.spremiModel(null)),
];
