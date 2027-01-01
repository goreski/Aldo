import { createWriteStream, existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { slobodanPut, vrijemeKopije } from "./kopije.ts";
import { Prekrsaj } from "./knjige.ts";
import { otkljucajKopiju } from "./lozinkaKopije.ts";
import { raspakiraj } from "./raspakiraj.ts";
import { KLJUC_KOPIJE } from "./tajne.ts";

const PRIVREMENO = ".vracanje-", BAZA = "ured.sqlite";
const SADRZAJ = ["arhiva", "tvrtke", KLJUC_KOPIJE, `${BAZA}-wal`, `${BAZA}-shm`, BAZA];
const neispravna = (razlog: string, cause?: unknown) => new Prekrsaj("KN004", razlog, { cause });
const NIJE_KOPIJA = "Ovo nije sigurnosna kopija Alda. Odaberite datoteku čiji naziv počinje s aldo-kopija", OSTECENA = "Sigurnosna kopija je oštećena ili nije cijela. Preuzmite je ponovno";

const dopusten = (naziv: string) => naziv === BAZA || naziv === KLJUC_KOPIJE || (/^(tvrtke|arhiva)\/[^\\:\0]+$/.test(naziv) && naziv.split("/").every((d) => d && d !== "." && d !== ".."));

const odaberi = (nazivi: string[]): string[] => {
  const uKopiji = nazivi.filter((n) => n !== "KAKO-VRATITI.txt" && !n.endsWith("/"));
  if (!uKopiji.includes(BAZA) || !uKopiji.every(dopusten)) throw neispravna(NIJE_KOPIJA);
  return uKopiji;
};

export async function pripremiVracanje<T>(podaci: string, kopija: Readable, provjeri: (mapa: string) => T, lozinka?: string): Promise<{ mapa: string; nalaz: T }> {
  mkdirSync(podaci, { recursive: true });
  for (const m of readdirSync(podaci).filter((x) => x.startsWith(PRIVREMENO))) rmSync(join(podaci, m), { recursive: true, force: true });
  const privremeno = mkdtempSync(join(podaci, PRIVREMENO)), zip = join(privremeno, "kopija"), mapa = join(privremeno, "podaci");
  try {
    mkdirSync(mapa);
    await pipeline(kopija, createWriteStream(zip, { mode: 0o600 }));
    const otkljucano = await otkljucajKopiju(zip, lozinka);
    if (otkljucano !== zip) rmSync(zip);
    await raspakiraj(otkljucano, mapa, { nijeZip: () => neispravna(NIJE_KOPIJA), ostecen: (uzrok) => neispravna(OSTECENA, uzrok) }, odaberi);
    rmSync(otkljucano);
    return { mapa, nalaz: provjeri(mapa) };
  } catch (e) {
    rmSync(privremeno, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    if ((e as NodeJS.ErrnoException).code === "ENOSPC") throw new Prekrsaj("KN003", "Na disku nema dovoljno mjesta za vraćanje kopije", { cause: e });
    throw e;
  }
}

export function zamijeniPodatke(podaci: string, pripremljeno: string): void {
  const tvrtke = join(podaci, "tvrtke"), imaKlijenata = existsSync(tvrtke) && readdirSync(tvrtke).length > 0;
  const stari = imaKlijenata ? slobodanPut(join(podaci, `prije-vracanja-${vrijemeKopije()}`)) : join(dirname(pripremljeno), "stari"), premjesteno: [string, string][] = [];
  mkdirSync(stari);
  const premjesti = (iz: string, u: string) => { if (existsSync(iz)) { renameSync(iz, u); premjesteno.push([iz, u]); } };
  try {
    for (const d of SADRZAJ.toReversed()) premjesti(join(podaci, d), join(stari, d));
    for (const d of SADRZAJ) premjesti(join(pripremljeno, d), join(podaci, d));
  } catch (e) {
    for (const [iz, u] of premjesteno.reverse()) renameSync(u, iz);
    throw e;
  } finally {
    try { rmSync(dirname(pripremljeno), { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch (e) { console.error("Privremena mapa nije obrisana:", (e as Error).message); }
  }
}
