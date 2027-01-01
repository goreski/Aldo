import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { Prekrsaj } from "./knjige.ts";
import { neispravna } from "./sqlite/baza.ts";
import { type Pohrana, SqlitePohrana } from "./sqlite/pohrana.ts";

export const putIzbora = (podaci: string) => `${resolve(podaci)}.baza`;
const JE_POSTGRES = /^postgres(ql)?:\/\//, SQLITE = "ured.sqlite";

export interface Izbor { adresa: string | null; odakle: "varijabla" | "datoteka" | null }
export function izborBaze(podaci: string): Izbor {
  const v = process.env.ALDO_BAZA, put = putIzbora(podaci);
  if (v) {
    if (!JE_POSTGRES.test(v)) throw new Error("ALDO_BAZA mora biti adresa oblika postgres://korisnik:lozinka@server/baza");
    return { adresa: v, odakle: "varijabla" };
  }
  if (!existsSync(put)) return { adresa: null, odakle: null };
  const adresa = readFileSync(put, "utf8").trim();
  if (!JE_POSTGRES.test(adresa)) throw new Error(`U datoteci ${put} mora biti adresa oblika postgres://korisnik:lozinka@server/baza`);
  return { adresa, odakle: "datoteka" };
}
function zapisi(podaci: string, adresa: string | null): void {
  const put = putIzbora(podaci);
  if (!adresa) return rmSync(put, { force: true });
  const novi = `${put}.novi`;
  rmSync(novi, { force: true });
  writeFileSync(novi, `${adresa}\n`, { mode: 0o600, flush: true });
  renameSync(novi, put);
}

export async function odaberiPohranu(podaci: string): Promise<Pohrana> {
  const { adresa, odakle } = izborBaze(podaci);
  if (!adresa) return new SqlitePohrana();
  try { return new (await import("./postgres/baza.ts")).PgPohrana(adresa, podaci); } catch (e) {
    if (odakle === "datoteka") (e as Error).message += `\nAdresa baze zapisana je u datoteci ${putIzbora(podaci)}`;
    throw e;
  }
}

export function opisAdrese(adresa: string): { posluzitelj: string; baza: string; korisnik: string } {
  const u = new URL(adresa);
  return { posluzitelj: u.host, baza: decodeURIComponent(u.pathname.slice(1)), korisnik: decodeURIComponent(u.username) };
}

export async function prijediNa(podaci: string, adresa: string | null): Promise<void> {
  const sada = izborBaze(podaci);
  if (sada.odakle === "varijabla") throw new Prekrsaj("KN003", "Bazu određuje varijabla ALDO_BAZA");
  if (!!sada.adresa === !!adresa) throw new Prekrsaj("KN003", "Aldo već koristi tu vrstu baze");
  if (adresa) {
    const { provjeriVezu } = await import("./postgres/baza.ts");
    provjeriVezu(adresa, podaci);
    zapisi(podaci, adresa);
    try { new (await import("./postgres/baza.ts")).PgPohrana(adresa, podaci, true).zatvori(); } catch (e) {
      zapisi(podaci, null);
      throw e;
    }
    return;
  }
  const stara = await odaberiPohranu(podaci);
  try {
    uSqlite(podaci, stara);
    zapisi(podaci, null);
    try { stara.umirovi(); } catch (e) { console.error("Stari podaci u PostgreSQL-u nisu preimenovani:", (e as Error).message); }
  } finally { stara.zatvori(); }
}

function uSqlite(podaci: string, stara: Pohrana): void {
  const privremeno = mkdtempSync(join(podaci, ".selidba-"));
  try {
    const ured = stara.otvori(join(podaci, SQLITE), "ured"), spremno: string[] = [];
    const prenesi = (u: string, vrsta: "ured" | "tvrtka") => {
      const cilj = join(privremeno, u);
      mkdirSync(dirname(cilj), { recursive: true });
      stara.uDatoteku(vrsta === "ured" ? ured : stara.otvori(join(podaci, u), vrsta), cilj);
      const greska = neispravna(cilj);
      if (greska) throw new Error(`Prijepis baze ${u} nije ispravan: ${greska}`);
      spremno.push(u);
    };
    for (const { mapa } of ured.prepare("select mapa from tvrtka").all() as { mapa: string }[]) {
      const u = join("tvrtke", mapa, "knjige.sqlite");
      if (stara.postoji(join(podaci, u))) prenesi(u, "tvrtka");
    }
    prenesi(SQLITE, "ured");
    for (const u of spremno) {
      const cilj = join(podaci, u);
      mkdirSync(dirname(cilj), { recursive: true });
      for (const n of ["-wal", "-shm"]) rmSync(cilj + n, { force: true });
      renameSync(join(privremeno, u), cilj);
    }
  } finally { rmSync(privremeno, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
}
