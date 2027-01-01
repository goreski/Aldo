import { z } from "zod";
import type { Alat, Izvor } from "../mcp/posluzitelj.ts";
import { Prekrsaj } from "../knjige.ts";
import type { AlatiRazgovora } from "../razgovor.ts";
import { type Korisnik, Odbijeno, type Razina, type Tvrtka, type Ured } from "../ured.ts";
import { Necitljivo } from "../uvoz/tablica.ts";
import { uEure } from "./euri.ts";
import { izvediRadnju } from "./izvedi.ts";
import { type Radnja, T } from "./radnja.ts";
import { MODULI, moduliPuta, moduliZa } from "../moduli.ts";
import { PREDLOZIVO } from "./predlozivo.ts";
import { PRIJEDLOZI, predmetiZa } from "./povijest.ts";
import { radnje } from "./radnje.ts";
import { kakoDalje } from "./zaAgenta.ts";

export { izvediRadnju };

const alati = new Map(radnje.filter((r) => r.alat).map((r) => [r.ime, r]));
const uAlat = (r: Radnja): Alat => ({
  name: r.ime, description: r.opis, inputSchema: z.toJSONSchema(r.ulaz, { io: "input" }) as Alat["inputSchema"],
  annotations: { readOnlyHint: r.metoda === "GET", destructiveHint: false, openWorldHint: false },
});
const popis = [...alati.values()].map(uAlat);

const NAJDULJE = 120_000;
export const alatiZa = (ured: Ured, korisnik: Korisnik, adresa?: string): Izvor => ({
  popis: async () => popis,
  pozovi: async (ime, ulaz) => {
    const trag = { korisnikId: korisnik.id, tvrtkaId: typeof ulaz.tvrtkaId === "string" ? ulaz.tvrtkaId : null, radnja: ime.slice(0, 100), ulaz: ukratko(ulaz) };
    try {
      const r = alati.get(ime);
      if (!r) throw new Odbijeno(kakoDalje(ime));
      const ishod = uzAdresu(uEure(await izvediRadnju(ured, korisnik, r, ulaz)), adresa);
      if (JSON.stringify(ishod, bezSlike).length > NAJDULJE) throw new Odbijeno("Odgovor je prevelik. Suzite razdoblje ili tražite manje redaka.");
      await ured.zabiljezi({ ...trag, greska: null, predmeti: predmetiZa(PRIJEDLOZI[ime]?.predmeti, ulaz, ishod) });
      return ishod;
    } catch (e) {
      const greska = porukaGreske(e) ?? "Greška na serveru";
      await ured.zabiljezi({ ...trag, greska });
      if (porukaGreske(e) === null) throw e;
      throw new Odbijeno(greska, { cause: e });
    }
  },
});

const uzAdresu = (x: unknown, adresa?: string): unknown =>
  Array.isArray(x) ? x.map((y) => uzAdresu(y, adresa))
    : x && typeof x === "object" && "poveznica" in x ? { ...x, poveznica: adresa && `${adresa}/${x.poveznica}` } : x;
const bezSlike = (k: string, v: unknown) => (k === "slika" ? undefined : v);
const ukratko = ({ tvrtkaId, ...svi }: Record<string, unknown>) => {
  const ulaz = typeof svi.radnja === "string" && PREDLOZIVO[svi.radnja]?.osobno ? { radnja: svi.radnja, izmjenaId: svi.izmjenaId, ulaz: "Osobni podaci se ne bilježe" } : svi;
  const t = JSON.stringify(ulaz, (k, v) => ((k === "radnici" || k === "osobe" || k === "odsutnosti") && Array.isArray(v) ? `${v.length} zapisa o osobama, podaci se ne bilježe` : (k === "tekst" || k === "base64") && typeof v === "string" ? `${v.length} znakova` : v));
  return t.length > 1000 ? `${t.slice(0, 1000)}…` : t;
};

export function porukaGreske(e: unknown): string | null {
  if (e instanceof z.ZodError) return [...new Set(e.issues.map((i) => (i.path.length ? `${i.path.join(".")}: ${i.message}` : i.message)))].slice(0, 10).join(". ");
  return e instanceof Error && (e instanceof Odbijeno || e instanceof Prekrsaj || e instanceof Necitljivo) ? e.message : null;
}

const NAZIVI_PODRUCJA: [string, string][] = [["paket", "Provjera"], ["dokument", "Dokumenti"], ["racun", "Računi"], ["konta", "Kontni plan"], ["zadana", "Kontni plan"], ["izmjen", "Provjera"], ["artikli", "Cjenik"], ["postavke", "Podaci tvrtke"], ["stanje", MODULI.financijsko]];
const moduliAlata = (r: Radnja) => moduliPuta(r.put.slice(T.length));

export function alatiRazgovora(ured: Ured, osoba: Korisnik, pomocnik: Korisnik, tvrtka: Tvrtka): AlatiRazgovora {
  const razina: Razina = tvrtka.razina === "cita" ? "cita" : "predlaze";
  const uzPravaOsobe = new Proxy(ured, {
    get(u, ime) {
      if (ime === "tvrtke") return async () => (await u.tvrtke(osoba.id)).filter((t) => t.id === tvrtka.id).map((t) => ({ ...t, razina }));
      if (ime === "knjige") return async (_: string, id: string, trazena: Razina = "cita") => {
        if (id !== tvrtka.id || trazena === "knjizi") throw new Odbijeno("Razgovor smije čitati i predlagati samo za otvorenog klijenta");
        return u.knjige(osoba.id, id, trazena);
      };
      const x = Reflect.get(u, ime, u);
      return typeof x === "function" ? x.bind(u) : x;
    },
  });
  const izvor = alatiZa(uzPravaOsobe, pomocnik), osnovni: Alat[] = [], moduli: Record<string, Alat[]> = {};
  for (const r of alati.values()) {
    if (r.pravo === "prijavljen" || r.ime === "dokument_dodaj" || (r.pravo === "predlaze" && razina === "cita")) continue;
    const a = { ...uAlat(r), inputSchema: skrati(uAlat(r).inputSchema) as Alat["inputSchema"] }, svi = moduliAlata(r);
    if (!svi.length) osnovni.push(a);
    for (const m of svi) if (moduliZa(tvrtka.vrsta).includes(m) && !tvrtka.nedostupni.includes(m)) (moduli[m] ??= []).push(a);
  }
  return {
    osnovni, moduli,
    podrucje: (ime) => {
      const r = alati.get(ime), m = r && moduliAlata(r)[0];
      return m ? MODULI[m] : NAZIVI_PODRUCJA.find(([p]) => ime.startsWith(p))?.[1] ?? "Partneri";
    },
    pozovi: (ime, { tvrtkaId: _, ...ulaz }) => izvor.pozovi(ime, { ...ulaz, tvrtkaId: tvrtka.id }),
  };
}
const skrati = (x: unknown, polja = false): unknown =>
  Array.isArray(x) ? x.map((y) => skrati(y))
    : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).flatMap(([k, v]) => {
      if (polja ? k === "tvrtkaId" : ["$schema", "minLength", "maxLength", "minItems", "maxItems"].includes(k) || (k === "pattern" && "format" in x)) return [];
      return [[k, k === "required" && !polja ? (v as string[]).filter((y) => y !== "tvrtkaId") : skrati(v, k === "properties" && !polja)]];
    }))
    : x;
