import init, { type Sqlite3Static } from "@sqlite.org/sqlite-wasm";
import fs from "./datoteke.ts";

type Vrijednost = string | number | bigint | null | Uint8Array;
type Red = Record<string, Vrijednost>;
type Skladiste = Awaited<ReturnType<Sqlite3Static["installOpfsSAHPoolVfs"]>>;
let S: Sqlite3Static;
export let skladiste: Skladiste | null = null;
let trajno: Skladiste | null = null;
const PUT_UREDA = "/podaci/ured.sqlite";
export const trajne = new Set<string>();

export async function pokreni(): Promise<{ trajno: boolean; prvi: boolean }> {
  S = await init();
  try { trajno = await S.installOpfsSAHPoolVfs({ name: "aldo", directory: "aldo-proba", initialCapacity: 16 }); } catch (e) { console.warn("Podaci se ne mogu trajno spremiti:", (e as Error).message); }
  const prvi = !trajno?.getFileNames().includes(PUT_UREDA);
  if (prvi) await trajno?.wipeFiles(); else skladiste = trajno;
  return { trajno: !!trajno, prvi };
}
export async function uTrajno(): Promise<void> {
  if (!trajno) return;
  const baze = [...trajne].sort((a, b) => Number(a === PUT_UREDA) - Number(b === PUT_UREDA));
  await trajno.reserveMinimumCapacity(2 * baze.length + 8);
  for (const put of baze) {
    const b = new DatabaseSync(put), s = sadrzaj(b);
    b.close();
    trajno.importDb(put, s);
  }
  skladiste = trajno;
}
export async function osigurajMjesta(): Promise<void> {
  if (skladiste && skladiste.getCapacity() - skladiste.getFileCount() < 6) await skladiste.addCapacity(10);
}
export async function obrisiSve(): Promise<void> { await trajno?.removeVfs(); }
export const sadrzaj = (b: DatabaseSync) => S.capi.sqlite3_js_db_export(b.db);

const broj = (v: unknown) => (typeof v === "bigint" && v <= Number.MAX_SAFE_INTEGER && v >= Number.MIN_SAFE_INTEGER ? Number(v) : v) as Vrijednost;
function greska(e: any): unknown {
  if (e?.resultCode === undefined) return e;
  return Object.assign(new Error(String(e.message).replace(/^.*?sqlite3 result code \d+: /s, "")), { code: "ERR_SQLITE_ERROR", errcode: e.resultCode });
}

const ciscenje = new FinalizationRegistry<{ finalize(): void }>((s) => { try { s.finalize(); } catch { } });

class Naredba {
  readonly #db: any;
  readonly #s: any;
  constructor(db: any, sql: string) { this.#db = db; this.#s = db.prepare(sql); ciscenje.register(this, this.#s); }

  #izvedi<T>(ulaz: (Vrijednost | Record<string, Vrijednost>)[], posao: (s: any) => T): T {
    const s = this.#s;
    try {
      s.reset(true);
      const [prvi, ...ostali] = ulaz, imenovani = prvi !== null && typeof prvi === "object" && !(prvi instanceof Uint8Array) ? prvi : null;
      if (imenovani) for (const [ime, v] of Object.entries(imenovani)) s.bind(s.getParamIndex(ime) ?? s.getParamIndex(`$${ime}`), v);
      (imenovani ? ostali : ulaz).forEach((v, i) => s.bind(i + 1, v instanceof Uint8Array ? new Uint8Array(v) : v));
      return posao(s);
    } catch (e) { throw greska(e); } finally { try { s.reset(true); } catch { } }
  }
  #red(s: any): Red {
    const r: Red = Object.create(null);
    for (let i = 0; i < s.columnCount; i++) r[s.getColumnName(i)] = broj(s.get(i));
    return r;
  }
  all(...u: any[]): Red[] { return this.#izvedi(u, (s) => { const r: Red[] = []; while (s.step()) r.push(this.#red(s)); return r; }); }
  get(...u: any[]): Red | undefined { return this.#izvedi(u, (s) => (s.step() ? this.#red(s) : undefined)); }
  iterate(...u: any[]) { return this.all(...u).values(); }
  run(...u: any[]) { return this.#izvedi(u, (s) => { while (s.step()); return { changes: this.#db.changes(), lastInsertRowid: Number(S.capi.sqlite3_last_insert_rowid(this.#db)) }; }); }
}

export class DatabaseSync {
  readonly db: any;
  readonly #put: string;
  readonly #datoteka: boolean;

  constructor(put: string, o: { readOnly?: boolean } = {}) {
    this.#put = put;
    this.#datoteka = put !== ":memory:" && !trajne.has(put) && !o.readOnly;
    if (trajne.has(put)) this.db = skladiste ? new skladiste.OpfsSAHPoolDb(put) : new S.oo1.DB(`/${put.replaceAll("/", "_")}`, "c");
    else {
      this.db = new S.oo1.DB(":memory:", "c");
      if (put !== ":memory:" && fs.existsSync(put)) this.#ucitaj(new Uint8Array(fs.readFileSync(put) as Buffer));
    }
    S.capi.sqlite3_extended_result_codes(this.db, 1);
  }
  #ucitaj(b: Uint8Array): void {
    if (!b.length) return;
    if (b[18] === 2) b[18] = b[19] = 1;
    const p = S.wasm.allocFromTypedArray(b);
    S.capi.sqlite3_deserialize(this.db, "main", p, b.length, b.length, S.capi.SQLITE_DESERIALIZE_FREEONCLOSE | S.capi.SQLITE_DESERIALIZE_RESIZEABLE);
  }
  prepare(sql: string): Naredba { try { return new Naredba(this.db, sql); } catch (e) { throw greska(e); } }
  exec(sql: string): void { try { this.db.exec(sql); } catch (e) { throw greska(e); } }
  get isTransaction(): boolean { return !S.capi.sqlite3_get_autocommit(this.db); }
  location(): string { return this.#put; }
  close(): void {
    if (this.#datoteka) fs.writeFileSync(this.#put, sadrzaj(this));
    this.db.close();
  }
}
