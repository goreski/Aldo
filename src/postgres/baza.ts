import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { mapaKopija, slobodanPut, vrijemeKopije } from "../kopije.ts";
import { type Baza, datotekeSheme, makniOkidace, NOVIJA, otvoriBazu, tablice } from "../sqlite/baza.ts";
import type { Pohrana, VrstaBaze } from "../sqlite/pohrana.ts";
import { prevediMigraciju, prevediUpit } from "./prijevod.ts";
import { Prekrsaj } from "../knjige.ts";
import { citat, GreskaBaze, Veza } from "./veza.ts";

const PRVE: Record<VrstaBaze, number> = { ured: 17, tvrtka: 38 };
export const odabir = { oznaka: (_mapa: string): string => process.env.ALDO_BAZA_OZNAKA || "aldo" };

type Redak = Record<string, unknown>;
class PgBaza {
  readonly veza: Veza;
  readonly shema: string;
  readonly vrsta: VrstaBaze;

  constructor(veza: Veza, shema: string, vrsta: VrstaBaze) {
    this.veza = veza;
    this.shema = shema;
    this.vrsta = vrsta;
  }

  prepare(sql: string) {
    if (sql.startsWith("pragma")) return { get: () => undefined, all: () => [], iterate: () => [].values(), run: () => ({ changes: 0, lastInsertRowid: 0 }) };
    const u = prevediUpit(sql);
    const izvrsi = (a: unknown[]) => {
      const imena = a.length === 1 && a[0] !== null && typeof a[0] === "object" && !ArrayBuffer.isView(a[0]) ? (a[0] as Redak) : null;
      return this.veza.upit(u.sql, u.parametri.map((p) => { const x = imena ? imena[p as string] ?? imena[`$${p}`] : a[p as number]; return ArrayBuffer.isView(x) ? Buffer.from(x.buffer, x.byteOffset, x.byteLength) : x ?? null; }), this.shema);
    };
    return {
      get: (...a: unknown[]) => izvrsi(a).redovi[0],
      all: (...a: unknown[]) => izvrsi(a).redovi,
      iterate: (...a: unknown[]) => izvrsi(a).redovi.values(),
      run: (...a: unknown[]) => ({ changes: izvrsi(a).promjena, lastInsertRowid: 0 }),
    };
  }

  exec(sql: string): void {
    const s = sql.trim().toLowerCase();
    if (s.startsWith("begin")) {
      if (this.veza.transakcija) throw new Error("Druga promjena još traje");
      this.veza.upit("begin", null, this.shema);
      this.veza.transakcija = true;
    } else if (s === "commit" || s === "rollback") {
      this.veza.transakcija = false;
      this.veza.upit(s, null);
    } else this.veza.upit(prevediUpit(sql).sql, null, this.shema);
  }

  get isTransaction(): boolean { return this.veza.transakcija; }
  close(): void { }
}
const jePg = (b: Baza) => b as unknown as PgBaza;

function uPotezu<T>(v: Veza, posao: () => T): T {
  v.upit("begin");
  v.transakcija = true;
  try {
    const r = posao();
    v.upit("commit");
    return r;
  } catch (e) {
    try { v.upit("rollback"); } catch { }
    throw e;
  } finally { v.transakcija = false; }
}

function postaviFunkcije(v: Veza): void {
  const sql = readFileSync(new URL("./funkcije.sql", import.meta.url), "utf8").replaceAll("\r\n", "\n"), otisak = createHash("sha256").update(sql).digest("hex");
  const ista = () => v.upit("select obj_description(to_regnamespace('aldo_sqlite'), 'pg_namespace') as o").redovi[0]!.o === otisak;
  if (ista()) return;
  uPotezu(v, () => {
    v.upit("select pg_advisory_xact_lock(hashtext('aldo_sqlite'))");
    if (ista()) return;
    v.upit(`create schema if not exists aldo_sqlite; set local search_path to aldo_sqlite; ${sql}; comment on schema aldo_sqlite is '${otisak}'`);
  });
}

const migracije = new Map<string, { sql: string[]; pogledi: Map<string, string | null>[] }>();
function prevedene(vrsta: VrstaBaze) {
  let m = migracije.get(vrsta);
  if (!m) {
    const p = datotekeSheme(vrsta).map((sql, i) => prevediMigraciju(sql, i < PRVE[vrsta]));
    migracije.set(vrsta, m = { sql: p.map((x) => x.naredbe.join(";\n")), pogledi: p.map((x) => x.pogledi) });
  }
  return m;
}
function pogledi(vrsta: VrstaBaze, verzija: number): [string, string][] {
  const p = new Map<string, string>();
  for (const m of prevedene(vrsta).pogledi.slice(0, verzija)) for (const [n, sql] of m) { p.delete(n); if (sql) p.set(n, sql); }
  return [...p];
}

const NAJSTARIJI = 160_000;
const inacica = (v: Veza): { broj: number; naziv: string } => {
  const broj = Number(v.upit("select current_setting('server_version_num')::int as v").redovi[0]!.v);
  return { broj, naziv: `PostgreSQL ${Math.floor(broj / 10_000)}.${broj % 10_000}` };
};
const uPostavljenom = (e: unknown): Prekrsaj => {
  const { message, kod } = e as GreskaBaze;
  const poruka = kod === "28P01" || kod === "28000" ? "PostgreSQL ne prima to korisničko ime ili lozinku" : kod === "3D000" ? "Baza tog naziva ne postoji. Prvo je napravite na poslužitelju"
    : /self.signed|certificate|SSL|TLS/i.test(message) ? "Šifrirana veza nije uspjela. Provjerite ima li poslužitelj valjan certifikat" : "Do poslužitelja se ne može doći. Provjerite adresu, vrata i radi li PostgreSQL";
  return new Prekrsaj("KN004", poruka, { cause: e });
};
export function provjeriVezu(url: string, mapa: string): { naziv: string } {
  let v: Veza;
  try { v = new Veza(url); } catch (e) { throw uPostavljenom(e); }
  try {
    const { broj, naziv } = inacica(v), ured = `${odabir.oznaka(mapa)}_ured`;
    if (broj < NAJSTARIJI) throw new Prekrsaj("KN004", "Aldo treba PostgreSQL 16 ili noviji");
    const s = v.upit("select has_database_privilege(current_database(), 'CREATE') as smije, to_regnamespace($1) is not null as ima", [citat(ured)]).redovi[0]!;
    if (!s.smije) throw new Prekrsaj("KN004", "Taj korisnik u bazi ne smije stvarati sheme. Neka bude njezin vlasnik");
    if (s.ima) throw new Prekrsaj("KN004", "U toj bazi već su podaci nekog Alda. Odaberite praznu bazu");
    return { naziv };
  } finally { v.zatvori(); }
}

export class PgPohrana implements Pohrana {
  readonly datoteke = false;
  readonly naziv: string;
  readonly #mapa: string;
  readonly #oznaka: string;
  readonly #ured: Veza;
  #klijenti!: Veza;
  readonly #sve: boolean;

  constructor(url: string, mapa: string, sve = false) {
    this.#mapa = mapa;
    this.#sve = sve;
    this.#oznaka = odabir.oznaka(mapa);
    if (!/^[a-z][a-z0-9_]{0,11}$/.test(this.#oznaka)) throw new Error("ALDO_BAZA_OZNAKA smije imati najviše 12 malih slova, brojki i donjih crta, a počinje slovom");
    this.#ured = new Veza(url, (v) => {
      if (!v.upit("select pg_try_advisory_lock(hashtext($1)) as b", [`aldo:${this.#oznaka}`]).redovi[0]!.b) throw new Error("Drugi Aldo već radi s ovom bazom. Ugasite ga pa pokušajte ponovno.");
    });
    try {
      const { broj, naziv } = inacica(this.#ured);
      if (broj < NAJSTARIJI) throw new Error("Aldo treba PostgreSQL 16 ili noviji");
      this.naziv = naziv;
      postaviFunkcije(this.#ured);
      this.#klijenti = new Veza(url);
      this.#preseli();
    } catch (e) { this.zatvori(); throw e; }
  }

  #shema(put: string): string { return basename(put) === "ured.sqlite" ? `${this.#oznaka}_ured` : `${this.#oznaka}_t_${basename(dirname(put))}`; }
  #ima(v: Veza, shema: string): boolean { return v.upit("select to_regnamespace($1) is not null as ima", [citat(shema)]).redovi[0]!.ima === 1; }
  postoji(put: string): boolean { return this.#ima(this.#klijenti, this.#shema(put)); }

  otvori(put: string, vrsta: VrstaBaze, zadnja = datotekeSheme(vrsta).length): Baza {
    const veza = vrsta === "ured" ? this.#ured : this.#klijenti, shema = this.#shema(put), b = new PgBaza(veza, shema, vrsta) as unknown as Baza;
    const verzija = this.#ima(veza, shema) ? (veza.upit("select verzija from aldo_shema", null, shema).redovi[0]!.verzija as number) : 0;
    if (verzija > zadnja) throw new Error(NOVIJA);
    if (verzija === zadnja) return b;
    if (verzija) {
      mkdirSync(mapaKopija(this.#mapa), { recursive: true });
      const kopija = `${slobodanPut(join(mapaKopija(this.#mapa), `${shema}-prije-${vrijemeKopije()}`), ".sqlite")}.sqlite`;
      this.uDatoteku(b, kopija);
      console.log(`Prije nadogradnje podaci su kopirani u ${kopija}`);
    }
    uPotezu(veza, () => this.#nadogradi(veza, shema, vrsta, verzija, zadnja));
    return b;
  }

  #nadogradi(v: Veza, shema: string, vrsta: VrstaBaze, od: number, zadnja: number): void {
    const m = prevedene(vrsta), pocetak = od ? pogledi(vrsta, od).reverse().map(([n]) => `drop view ${n}`) : [`create schema ${citat(shema)}`, `set local search_path to ${citat(shema)}, aldo_sqlite`, "create table aldo_shema (verzija bigint not null)", "insert into aldo_shema values (0)"];
    v.upit([...pocetak, `set local search_path to ${citat(shema)}, aldo_sqlite`, ...m.sql.slice(od, zadnja), ...pogledi(vrsta, zadnja).map(([, sql]) => sql), `update aldo_shema set verzija = ${zadnja}`].filter(Boolean).join(";\n"));
  }

  uDatoteku(baza: Baza, put: string): void {
    if (existsSync(put)) throw new Error(`Datoteka ${put} već postoji`);
    const { veza, shema, vrsta } = jePg(baza), verzija = veza.upit("select verzija from aldo_shema", null, shema).redovi[0]!.verzija as number;
    const cilj = otvoriBazu(put, vrsta, verzija);
    const prenesi = () => {
      cilj.exec("pragma foreign_keys = off; begin");
      const vratiOkidace = makniOkidace(cilj);
      for (const { tablica, stupci } of tablice(cilj)) {
        const popis = stupci.map(citat).join(", "), upis = cilj.prepare(`insert into ${citat(tablica)} (${popis}) values (${stupci.map(() => "?").join(", ")})`);
        cilj.exec(`delete from ${citat(tablica)}`);
        veza.upit(`declare aldo_prijenos no scroll cursor for select ${popis} from ${citat(tablica)}`);
        for (let r: Redak[]; (r = veza.upit("fetch 5000 from aldo_prijenos").redovi).length;) for (const x of r) upis.run(...(stupci.map((s) => x[s]) as never[]));
        veza.upit("close aldo_prijenos");
      }
      vratiOkidace();
      cilj.exec("commit; pragma journal_mode = delete");
    };
    try { if (veza.transakcija) prenesi(); else uPotezu(veza, prenesi); } finally { cilj.close(); }
  }

  #prepisi(datoteka: string, put: string, vrsta: VrstaBaze, v: Veza): void {
    const izvor = otvoriBazu(datoteka, vrsta), shema = this.#shema(put);
    try {
      if (this.#ima(v, shema)) v.upit(`alter schema ${citat(shema)} rename to ${citat(`${shema.slice(0, 45)}_prije_${Date.now().toString(36)}`)}`);
      this.#nadogradi(v, shema, vrsta, 0, datotekeSheme(vrsta).length);
      v.upit("set constraints all deferred");
      for (const { tablica, stupci, redniBroj } of tablice(izvor)) {
        const t = citat(tablica), popis = stupci.map(citat).join(", "), odjednom = Math.min(1000, Math.floor(60_000 / stupci.length));
        v.upit(`alter table ${t} disable trigger user; delete from ${t}`);
        let red: unknown[][] = [];
        const upisi = () => {
          if (red.length) v.upit(`insert into ${t} (${popis}) values ${red.map((_, i) => `(${stupci.map((_, j) => `$${i * stupci.length + j + 1}`).join(", ")})`).join(", ")}`, red.flat());
          red = [];
        };
        for (const r of izvor.prepare(`select ${popis} from ${t}`).iterate()) {
          red.push(stupci.map((s) => { const x = (r as Redak)[s]; return x instanceof Uint8Array ? Buffer.from(x) : x; }));
          if (red.length === odjednom) upisi();
        }
        upisi();
        if (redniBroj) v.upit(`select setval(pg_get_serial_sequence($1, $2), coalesce((select max(${citat(redniBroj)}) from ${t}), 0) + 1, false)`, [t, redniBroj]);
      }
      v.upit("set constraints all immediate");
      for (const { tablica } of tablice(izvor)) v.upit(`alter table ${citat(tablica)} enable trigger user`);
    } finally { izvor.close(); }
  }

  izDatoteke(datoteka: string, put: string): void { uPotezu(this.#klijenti, () => this.#prepisi(datoteka, put, "tvrtka", this.#klijenti)); }

  #preseli(): void {
    const ured = join(this.#mapa, "ured.sqlite"), tvrtke = join(this.#mapa, "tvrtke");
    if (!existsSync(ured)) return;
    if (this.#ima(this.#ured, this.#shema(ured)) && this.#ured.upit("select 1 from korisnik limit 1", null, this.#shema(ured)).redovi.length) {
      console.warn(`U PostgreSQL-u već postoje podaci, pa se ${ured} ne koristi. Premjestite tu datoteku ako vam ne treba.`);
      return;
    }
    const knjige = (existsSync(tvrtke) ? readdirSync(tvrtke) : []).map((t) => join(tvrtke, t, "knjige.sqlite")).filter((p) => existsSync(p)), neispravne: string[] = [];
    console.log("Selim podatke iz SQLitea u PostgreSQL. Može potrajati koju minutu.");
    uPotezu(this.#ured, () => {
      this.#prepisi(ured, ured, "ured", this.#ured);
      for (const p of knjige) {
        this.#ured.upit("savepoint klijent");
        try { this.#prepisi(p, p, "tvrtka", this.#ured); } catch (e) {
          this.#ured.upit("rollback to savepoint klijent");
          if (this.#sve) throw new Prekrsaj("KN004", "Knjige nekog klijenta su oštećene, pa se podaci ne mogu preseliti. Provjerite bazu na ovom ekranu i javite se podršci", { cause: e });
          neispravne.push(p);
          console.error(`Knjige ${p} nisu preseljene:`, (e as Error).message);
        }
        this.#ured.upit("release savepoint klijent");
      }
    });
    const stare = slobodanPut(join(this.#mapa, `sqlite-prije-selidbe-${vrijemeKopije()}`));
    for (const p of [ured, ...knjige.filter((k) => !neispravne.includes(k))]) for (const n of ["", "-wal", "-shm"]) if (existsSync(p + n)) {
      const u = join(stare, p.slice(this.#mapa.length + 1) + n);
      try {
        mkdirSync(dirname(u), { recursive: true });
        renameSync(p + n, u);
      } catch (e) { console.warn(`Datoteka ${p + n} ostala je na starom mjestu, a više se ne koristi:`, (e as Error).message); }
    }
    console.log(`Podaci su u PostgreSQL-u. Stare SQLite datoteke su u ${stare}`);
  }

  ukloni(put: string): void { this.#klijenti.upit(`drop schema if exists ${citat(this.#shema(put))} cascade`); }
  #sheme(): string[] {
    return this.#ured.upit("select nspname as n from pg_namespace where nspname = $1 or starts_with(nspname, $2)", [`${this.#oznaka}_ured`, `${this.#oznaka}_t_`]).redovi.map((r) => r.n as string);
  }
  velicina(): number {
    return this.#ured.upit("select coalesce(sum(pg_total_relation_size(c.oid)), 0)::bigint as b from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relkind = 'r' and n.nspname = any($1)", [this.#sheme()]).redovi[0]!.b as number;
  }
  umirovi(): void {
    const kada = vrijemeKopije().replace(/\D/g, "");
    uPotezu(this.#ured, () => { for (const [i, s] of this.#sheme().entries()) this.#ured.upit(`alter schema ${citat(s)} rename to ${citat(`prije_${kada}_${i}_${s}`.slice(0, 63))}`); });
  }
  zatvori(): void { this.#klijenti?.zatvori(); this.#ured.zatvori(); }
}
