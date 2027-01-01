import { mkdtemp, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { izvezi } from "../izvoz.ts";
import { Prekrsaj } from "../knjige.ts";
import { ponudi, VRIJEDI_MINUTA } from "./preuzimanja.ts";
import { provjeriLozinku } from "./prijava.ts";
import { danas, lozinka, mojaLozinka, type Radnja, radnja, T, tvrtkaId } from "./radnja.ts";

const POCETAK = "aldo-izvoz-";
async function ocistiStare(): Promise<void> {
  for (const f of (await readdir(tmpdir())).filter((x) => x.startsWith(POCETAK))) {
    const put = join(tmpdir(), f);
    try { if ((await stat(put)).mtimeMs < Date.now() - 6 * VRIJEDI_MINUTA * 60_000) await rm(put, { recursive: true, force: true }); } catch { }
  }
}

export const radnjeKopija: Radnja[] = [
  radnja("kopija_stanje", "Gdje stoje sigurnosne kopije i kad je zadnja napravljena", "GET", "/kopija", "administrator", z.object({}), ({ ured }) => ured.kopije()),
  radnja("kopija_napravi", "Sprema cijeli ured u jednu datoteku zaključanu zadanom lozinkom, u mapu backup, i vraća poveznicu za preuzimanje", "POST", "/kopija", "administrator", z.object({ mojaLozinka, lozinka }),
    async ({ ured, korisnik }, u) => {
      await provjeriLozinku(ured, korisnik, u.mojaLozinka);
      const { put, naziv, velicina, upozorenja } = await ured.napraviKopiju(u.lozinka);
      await ured.zabiljezi({ korisnikId: korisnik.id, tvrtkaId: null, radnja: "kopija_napravi", ulaz: JSON.stringify({ naziv }), greska: null });
      return { naziv, put, velicina, upozorenja, zeton: ponudi({ korisnikId: korisnik.id, put, naziv }), minuta: VRIJEDI_MINUTA };
    }),
  radnja("izvoz_napravi", "Izvozi podatke jednog klijenta u Excel i JSON, zajedno s dokumentima, i vraća poveznicu za preuzimanje", "POST", `${T}/izvoz`, "administrator", z.object({ tvrtkaId, mojaLozinka }),
    async ({ ured, korisnik }, u) => {
      const knjige = await ured.knjige(korisnik.id, u.tvrtkaId), klijent = (await ured.tvrtke(korisnik.id)).find((t) => t.id === u.tvrtkaId)!;
      await provjeriLozinku(ured, korisnik, u.mojaLozinka);
      await ocistiStare();
      const naziv = `${POCETAK}${klijent.naziv.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 60) || "klijent"}-${danas()}.zip`;
      const mapa = await mkdtemp(join(tmpdir(), POCETAK)), put = join(mapa, "izvoz.zip");
      try {
        const { velicina, manjkaju } = await izvezi(knjige, klijent, put);
        await ured.zabiljezi({ korisnikId: korisnik.id, tvrtkaId: u.tvrtkaId, radnja: "izvoz_napravi", ulaz: JSON.stringify({ naziv }), greska: null });
        return { naziv, velicina, manjkaju, zeton: ponudi({ korisnikId: korisnik.id, put, naziv, mapa }), minuta: VRIJEDI_MINUTA };
      } catch (e) {
        await rm(mapa, { recursive: true, force: true });
        if ((e as NodeJS.ErrnoException).code === "ENOSPC") throw new Prekrsaj("KN003", "Na disku nema dovoljno mjesta za izvoz", { cause: e });
        throw e;
      }
    }),
];
