import { z } from "zod";
import { type Knjige, Prekrsaj } from "../knjige.ts";
import { type NoviPrimitak, provjeriPrimitak } from "../primici.ts";
import { type NovoUlaganje, provjeriUlaganje } from "../ulaganja.ts";
import { PLATFORME, procitajIzvodPlatforme, type StanjeRetka, uskladiSaKnjigama } from "../uvoz/platforme/index.ts";
import type { PosaoIzvoda, PrimitakIzvoda, Procitano } from "../uvoz/platforme/platforma.ts";
import { danas, datum, radnja, type Radnja, T, tekst, tvrtkaId } from "./radnja.ts";
import { IZVORI_TECAJA, kljucPara, type Par, tecajevi, ZADANI_IZVOR } from "./tecajevi/index.ts";

const U = `${T}/ulaganja/platforme`, NAJVECI = 4_000_000;
const datoteka = z.object({ naziv: tekst(255), sadrzaj: z.base64().max(NAJVECI, "Datoteka je prevelika") });
const EURO = 1_000_000;

export interface PregledIzvodaPlatforme extends Pick<Procitano, "rucno" | "bezUcinka"> {
  platforma: string;
  naziv: string;
  od: string | null;
  do: string | null;
  poslovi: (PosaoIzvoda & { stanje: StanjeRetka; tecaj: number | null })[];
  primici: (PrimitakIzvoda & { stanje: StanjeRetka; tecaj: number | null })[];
  izvorTecaja: string;
  bezTecaja: Par[];
}

async function pregledaj(knjige: Knjige, d: z.infer<typeof datoteka>, rucni: (Par & { tecaj: number })[] = []): Promise<PregledIzvodaPlatforme> {
  const { platforma, rucno, bezUcinka, ...p } = await procitajIzvodPlatforme(d.naziv, Buffer.from(d.sadrzaj, "base64"));
  const x = uskladiSaKnjigama({ rucno, bezUcinka, ...p }, await knjige.ulaganja(), await knjige.primiciKapitala()), svi = [...x.poslovi, ...x.primici], upisani = new Map(rucni.map((t) => [kljucPara(t), t.tecaj]));
  const treba = svi.filter((y) => y.stanje !== "upisano" && !upisani.has(kljucPara(y))), nadeni = await tecajevi(treba);
  const tecaj = (y: Par) => (y.valuta === "EUR" ? EURO : upisani.get(kljucPara(y)) ?? nadeni.get(kljucPara(y)) ?? null);
  const dani = svi.map((y) => y.datum).sort();
  return {
    platforma, naziv: PLATFORME[platforma]!.naziv, od: dani[0] ?? null, do: dani.at(-1) ?? null, rucno, bezUcinka, izvorTecaja: IZVORI_TECAJA[ZADANI_IZVOR]!.naziv,
    poslovi: x.poslovi.map((y) => ({ ...y, tecaj: tecaj(y) })), primici: x.primici.map((y) => ({ ...y, tecaj: tecaj(y) })),
    bezTecaja: [...new Map(treba.filter((y) => tecaj(y) === null).map(({ valuta, datum: dan }) => [kljucPara({ valuta, datum: dan }), { valuta, datum: dan }])).values()].sort((a, b) => a.datum.localeCompare(b.datum)),
  };
}

export const radnjePlatformi: Radnja[] = [
  radnja("platforme_popis", "Platforme za ulaganje čije izvode Aldo čita", "GET", U, "cita", z.object({ tvrtkaId }), async () => Object.entries(PLATFORME).map(([id, p]) => ({ id, naziv: p.naziv, uputa: p.uputa }))),
  radnja("platforma_pregledaj", "Čita izvod s platforme i pokazuje što bi se upisalo. Ništa ne sprema", "POST", `${U}/pregled`, "knjizi", z.object({ tvrtkaId, datoteka }), ({ knjige }, u) => pregledaj(knjige, u.datoteka)),
  radnja("platforma_uvezi", "Upisuje poslove, dividende i kamate iz izvoda. Što je već upisano, ne upisuje se ponovno", "POST", `${U}/uvoz`, "knjizi",
    z.object({ tvrtkaId, datoteka, tecajevi: z.array(z.object({ valuta: z.string().trim().regex(/^[A-Z]{3}$/, "Valuta ima tri velika slova"), datum, tecaj: z.int().positive() })).max(5000).default([]), bez: z.array(z.string().max(200)).max(20_000).default([]) }),
    async ({ knjige, korisnik }, u) => {
      const p = await pregledaj(knjige, u.datoteka, u.tecajevi), bez = new Set(u.bez), birano = <X extends { referenca: string; stanje: StanjeRetka }>(x: X[]) => x.filter((y) => y.stanje !== "upisano" && !bez.has(y.referenca));
      const poslovi = birano(p.poslovi), primici = birano(p.primici), nema = [...poslovi, ...primici].find((y) => y.tecaj === null);
      if (nema) throw new Prekrsaj("KN004", `Upišite tečaj za ${nema.valuta} na dan ${nema.datum}`);
      const ulaganja = poslovi.map(({ stanje: _, provjeri: __, ...y }) => y as NovoUlaganje), novi = primici.map(({ stanje: _, ...y }) => y as NoviPrimitak);
      for (const y of ulaganja) provjeriUlaganje(y, danas());
      for (const y of novi) provjeriPrimitak(y, danas());
      if (ulaganja.length) await knjige.spremiUlaganja(ulaganja, korisnik.id, korisnik.id);
      if (novi.length) await knjige.spremiPrimitkeKapitala(novi, korisnik.id, korisnik.id);
      return { poslova: ulaganja.length, primitaka: novi.length };
    }),
];
