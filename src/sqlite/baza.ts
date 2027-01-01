import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { type Pravilo, Prekrsaj } from "../knjige.ts";
import type { Pohrana, VrstaBaze } from "./pohrana.ts";

export type Baza = DatabaseSync;
export const NOVIJA = "Datoteku je napravila novija verzija Alda";

const mapaSheme = (vrsta: VrstaBaze) => new URL(`./migrations/${vrsta}/`, import.meta.url);
export const datotekeSheme = (vrsta: VrstaBaze): string[] => readdirSync(mapaSheme(vrsta)).filter((f) => f.endsWith(".sql")).sort().map((f) => readFileSync(new URL(f, mapaSheme(vrsta)), "utf8"));

export function otvoriBazu(putanja: string, vrsta: VrstaBaze, zadana = Infinity): Baza {
  const db = new DatabaseSync(putanja);
  try {
    db.exec(`pragma busy_timeout = 5000; pragma journal_mode = wal; pragma synchronous = full;
             pragma foreign_keys = on; pragma recursive_triggers = on;`);
    const mapa = mapaSheme(vrsta);
    const koraci = readdirSync(mapa).filter((f) => f.endsWith(".sql")).sort().slice(0, zadana);
    if (verzija(db) > koraci.length) throw new Error(NOVIJA);
    if (verzija(db) < koraci.length)
      uTransakciji(db, () => {
        for (let i = verzija(db); i < koraci.length; i++) {
          db.exec(readFileSync(new URL(koraci[i]!, mapa), "utf8"));
          db.exec(`pragma user_version = ${i + 1}`);
        }
      });
    return db;
  } catch (e) {
    db.close();
    throw e;
  }
}

const verzija = (db: Baza) => db.prepare("pragma user_version").get()!.user_version as number;

export function uTransakciji<T>(db: Baza, posao: () => T): T {
  db.exec("begin immediate");
  try {
    const r = posao();
    db.exec("commit");
    return r;
  } catch (e) {
    if (db.isTransaction) db.exec("rollback");
    throw uPrekrsaj(e);
  }
}

const STRANI_KLJUC = 787;
const VEC_POSTOJI = [1555 , 2067 ];
const NEISPRAVAN_PODATAK = [275 , 1299 , 3091 ];

function uPrekrsaj(e: unknown): unknown {
  if (!(e instanceof Error)) return e;
  const m = /^(KN\d{3}): (.*)$/s.exec(e.message);
  if (m) return new Prekrsaj(m[1] as Pravilo, m[2]!, { cause: e });
  const kod = (e as { errcode?: number }).errcode ?? 0;
  if (kod === STRANI_KLJUC) return new Prekrsaj("KN007", "Konto, partner ili korisnik ne postoji", { cause: e });
  if (VEC_POSTOJI.includes(kod)) return new Prekrsaj("KN008", "Takav zapis već postoji", { cause: e });
  if (NEISPRAVAN_PODATAK.includes(kod)) return new Prekrsaj("KN004", "Neispravan podatak", { cause: e });
  return e;
}

export function neispravna(putanja: string): string | null {
  const db = new DatabaseSync(putanja, { readOnly: true });
  try {
    const r = db.prepare("pragma integrity_check(1)").get()!.integrity_check as string;
    return r === "ok" ? null : r;
  } catch (e) { return (e as Error).message; } finally { db.close(); }
}

export function provjeriUred(mapa: string): string[] {
  let db: Baza;
  try { db = otvoriBazu(join(mapa, "ured.sqlite"), "ured"); } catch (e) {
    throw new Prekrsaj("KN004", (e as Error).message === NOVIJA ? "Kopiju je napravila novija verzija Alda. Prvo postavite tu verziju" : "Popis korisnika i klijenata u kopiji ne može se pročitati", { cause: e });
  }
  try {
    if (!db.prepare("select 1 from korisnik where administrator = 1").get()) throw new Prekrsaj("KN004", "U kopiji nema administratora, pa se s njom ne bi moglo prijaviti");
    return (db.prepare("select id, naziv, mapa from tvrtka order by naziv").all() as { id: string; naziv: string; mapa: string }[]).filter((t) => {
      const put = join(mapa, "tvrtke", t.mapa, "knjige.sqlite");
      if (!existsSync(put)) return true;
      try {
        const k = otvoriBazu(put, "tvrtka");
        try { return k.prepare("select id from tvrtka").get()?.id !== t.id; } finally { k.close(); }
      } catch { return true; }
    }).map((t) => t.naziv);
  } finally { db.close(); }
}

export function opisBaze(pohrana: Pohrana): { baza: string; sheme: string } {
  return { baza: pohrana.naziv, sheme: `ured ${datotekeSheme("ured").length}, tvrtka ${datotekeSheme("tvrtka").length}` };
}

export function tablice(b: Baza): { tablica: string; stupci: string[]; redniBroj: string | null }[] {
  return (b.prepare("select name, sql from sqlite_schema where type = 'table' and name not like 'sqlite_%'").all() as { name: string; sql: string }[]).map(({ name, sql }) => {
    const svi = b.prepare("select name, type, pk, hidden from pragma_table_xinfo(?)").all(name) as { name: string; type: string; pk: number; hidden: number }[];
    const stupci = svi.filter((s) => !s.hidden).map((s) => s.name), kljuc = svi.filter((s) => s.pk), broj = kljuc.length === 1 && kljuc[0]!.type.toLowerCase() === "integer" ? kljuc[0]!.name : null;
    const skriveni = !broj && !/without\s+rowid/i.test(sql);
    return { tablica: name, stupci: skriveni ? [...stupci, "rowid"] : stupci, redniBroj: broj ?? (skriveni ? "rowid" : null) };
  });
}

export function makniOkidace(b: Baza): () => void {
  const okidaci = b.prepare("select name, sql from sqlite_schema where type = 'trigger'").all() as { name: string; sql: string }[];
  for (const o of okidaci) b.exec(`drop trigger ${o.name}`);
  return () => { for (const o of okidaci) b.exec(o.sql); };
}
