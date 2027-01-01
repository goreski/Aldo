import { z } from "zod";
import { type Izbor, izborBaze, opisAdrese } from "../izborBaze.ts";
import { Prekrsaj } from "../knjige.ts";
import type { StanjeBaze } from "../ured.ts";
import { provjeriLozinku } from "./prijava.ts";
import { mojaLozinka, type Radnja, radnja, tekst } from "./radnja.ts";

export const upravljanje: { podaci: string | null; pokretanje: "program" | "server" | "kod"; prijedi: ((adresa: string | null, korisnikId: string) => Promise<void>) | null } = { podaci: null, pokretanje: "kod", prijedi: null };

export interface UpravljanjeBazom extends StanjeBaze {
  vrsta: "sqlite" | "postgres";
  adresa: ReturnType<typeof opisAdrese> | null;
  mijenja: "ekran" | "server" | "varijabla" | null;
}
const gdje = (i: Izbor): UpravljanjeBazom["mijenja"] => !upravljanje.prijedi ? null : upravljanje.pokretanje === "server" ? "server" : i.odakle === "varijabla" ? "varijabla" : "ekran";

export const adresaPostgresa = (u: { posluzitelj: string; vrata: number; baza: string; korisnik: string; lozinka: string; sifrirano: boolean }): string => {
  const e = encodeURIComponent, p = u.posluzitelj.includes(":") ? `[${u.posluzitelj}]` : u.posluzitelj;
  return `postgres://${e(u.korisnik)}:${e(u.lozinka)}@${p}:${u.vrata}/${e(u.baza)}${u.sifrirano ? "?sslmode=verify-full" : ""}`;
};
const NOVA = z.discriminatedUnion("vrsta", [
  z.object({ vrsta: z.literal("sqlite") }),
  z.object({
    vrsta: z.literal("postgres"), posluzitelj: z.string().trim().regex(/^([\p{L}\p{N}._-]{1,253}|[0-9a-f:.]{2,45})$/iu, "Poslužitelj je samo naziv ili IP adresa, bez vrata i kose crte"),
    vrata: z.coerce.number().int().min(1).max(65_535), baza: tekst(63), korisnik: tekst(63), lozinka: z.string().min(1, "Obavezno polje").max(500), sifrirano: z.boolean(),
  }),
]);

export const radnjeBaze: Radnja[] = [
  radnja("baza_stanje", "U kojoj su bazi podaci, kolika je i gdje se može promijeniti", "GET", "/baza", "administrator", z.object({}), async ({ ured }): Promise<UpravljanjeBazom> => {
    const i: Izbor = upravljanje.podaci ? izborBaze(upravljanje.podaci) : { adresa: null, odakle: null }, stanje = await ured.baza();
    return { ...stanje, vrsta: i.adresa ? "postgres" : "sqlite", adresa: i.adresa ? opisAdrese(i.adresa) : null, mijenja: gdje(i) };
  }),
  radnja("baza_provjeri", "Provjerava jesu li knjige svih klijenata u bazi čitave i ispravne", "POST", "/baza/provjera", "administrator", z.object({}), ({ ured }) => ured.provjeriBazu()),
  radnja("baza_prijedi", "Seli sve podatke u drugu bazu, sve ili ništa. Stara baza ostaje sa strane", "POST", "/baza", "administrator", z.object({ mojaLozinka, nova: NOVA }), async ({ ured, korisnik }, { nova, ...u }) => {
    await provjeriLozinku(ured, korisnik, u.mojaLozinka);
    if (!upravljanje.prijedi || gdje(izborBaze(upravljanje.podaci!)) !== "ekran") throw new Prekrsaj("KN003", "Na ovoj se instalaciji baza ne mijenja na ekranu");
    await upravljanje.prijedi(nova.vrsta === "postgres" ? adresaPostgresa(nova) : null, korisnik.id);
    return null;
  }),
];
