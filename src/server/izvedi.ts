import type { Knjige } from "../knjige.ts";
import { MODULI, moduliPuta } from "../moduli.ts";
import { type Korisnik, Odbijeno, type Razina, type Ured } from "../ured.ts";
import { type Radnja, T } from "./radnja.ts";

export async function izvediRadnju(ured: Ured, korisnik: Korisnik, r: Radnja, ulaz: unknown): Promise<unknown> {
  if (r.pravo === "administrator" && !korisnik.administrator) throw new Odbijeno("Ovo smije samo administrator");
  const u: any = r.ulaz.parse(ulaz);
  const razina = r.pravo === "cita" || r.pravo === "predlaze" || r.pravo === "knjizi" ? (r.pravo satisfies Razina) : null;
  const knjige = razina ? await ured.knjige(korisnik.id, u.tvrtkaId, razina) : (undefined as unknown as Knjige);
  const moduli = razina ? moduliPuta(r.put.slice(T.length)) : [];
  const nedostupni = razina ? (await ured.tvrtke(korisnik.id)).find((t) => t.id === u.tvrtkaId)?.nedostupni ?? [] : [];
  if (moduli.length && moduli.every((m) => nedostupni.includes(m))) throw new Odbijeno(`Modul ${MODULI[moduli[0]!]} nije uključen`);
  return (await r.izvedi({ ured, korisnik, knjige, nedostupni }, u)) ?? null;
}
