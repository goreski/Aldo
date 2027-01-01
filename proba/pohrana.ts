import { join } from "node:path";
import { type Baza, otvoriBazu } from "../src/sqlite/baza.ts";
import type { Pohrana, VrstaBaze } from "../src/sqlite/pohrana.ts";
import { DatabaseSync, sadrzaj, skladiste, trajne } from "./zamjene/baza.ts";
import fs from "./zamjene/datoteke.ts";

export class PohranaPreglednika implements Pohrana {
  readonly naziv: string;
  readonly datoteke = false;

  constructor() {
    const db = new DatabaseSync(":memory:");
    try { this.naziv = `SQLite ${db.prepare("select sqlite_version() v").get()!.v}`; } finally { db.close(); }
  }
  otvori(put: string, vrsta: VrstaBaze): Baza { trajne.add(put); return otvoriBazu(put, vrsta); }
  postoji(put: string): boolean { return skladiste ? skladiste.getFileNames().includes(put) : trajne.has(put); }
  uDatoteku(b: Baza, put: string): void { fs.writeFileSync(put, sadrzaj(b as unknown as DatabaseSync), { flag: "wx" }); }
  izDatoteke(datoteka: string, put: string): void {
    const b = new Uint8Array(fs.readFileSync(datoteka) as Buffer);
    if (this.postoji(put)) throw new Error(`Baza ${put} već postoji`);
    if (!skladiste) throw new Error("Bez trajnog spremišta prijenos ne radi");
    skladiste.importDb(put, b);
  }
  ukloni(put: string): void { skladiste?.unlink(put); trajne.delete(put); }
  velicina(): number { return 0; }
  umirovi(): void { throw new Error("U pregledniku postoji samo jedna baza"); }
  zatvori(): void { }
}

export class Datoteke {
  readonly #db: DatabaseSync;
  readonly #mapa: string;
  readonly #spremljene = new Map<string, string>();

  constructor(mapa: string) {
    this.#mapa = mapa;
    const put = "/datoteke.sqlite";
    trajne.add(put);
    this.#db = new DatabaseSync(put);
    this.#db.exec("create table if not exists datoteka (put text primary key, sadrzaj blob) strict");
    fs.mkdirSync(mapa, { recursive: true });
    for (const { put: p, sadrzaj: s } of this.#db.prepare("select put, sadrzaj from datoteka order by put").all() as { put: string; sadrzaj: Uint8Array | null }[]) {
      if (s === null) fs.mkdirSync(p, { recursive: true });
      else { fs.mkdirSync(p.replace(/\/[^/]*$/, ""), { recursive: true }); fs.writeFileSync(p, s); }
      this.#spremljene.set(p, this.#stanje(p));
    }
  }
  #stanje(p: string): string { const s = fs.statSync(p); return s.isDirectory() ? "mapa" : `${s.size}:${s.mtimeMs}:${s.ino}`; }
  #popis(mapa: string): string[] {
    return (fs.readdirSync(mapa) as string[]).flatMap((n) => { const p = join(mapa, n); return fs.statSync(p).isDirectory() ? [p, ...this.#popis(p)] : [p]; });
  }
  zatvori(): void { this.#db.close(); }
  spremi(): void {
    const ima = new Set(this.#popis(this.#mapa)), upisi: [string, string][] = [], brisi = [...this.#spremljene.keys()].filter((p) => !ima.has(p));
    for (const p of ima) { const s = this.#stanje(p); if (this.#spremljene.get(p) !== s) upisi.push([p, s]); }
    if (!upisi.length && !brisi.length) return;
    this.#db.exec("begin immediate");
    try {
      for (const p of brisi) this.#db.prepare("delete from datoteka where put = ?").run(p);
      for (const [p, s] of upisi) this.#db.prepare("insert or replace into datoteka values (?, ?)").run(p, s === "mapa" ? null : fs.readFileSync(p));
      this.#db.exec("commit");
    } catch (e) { this.#db.exec("rollback"); throw e; }
    for (const p of brisi) this.#spremljene.delete(p);
    for (const [p, s] of upisi) this.#spremljene.set(p, s);
  }
}
