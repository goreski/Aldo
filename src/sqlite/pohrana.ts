import { constants, copyFileSync, existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { type Baza, otvoriBazu } from "./baza.ts";

export type VrstaBaze = "tvrtka" | "ured";

export interface Pohrana {
  readonly naziv: string;
  otvori(put: string, vrsta: VrstaBaze): Baza;
  postoji(put: string): boolean;
  uDatoteku(b: Baza, put: string): void;
  izDatoteke(datoteka: string, put: string): void;
  readonly datoteke: boolean;
  ukloni(put: string): void;
  velicina(podaci: string): number;
  umirovi(): void;
  zatvori(): void;
}

const PUN_DISK = 13;

export class SqlitePohrana implements Pohrana {
  readonly datoteke = true;
  readonly naziv: string;

  constructor() {
    const db = new DatabaseSync(":memory:");
    try { this.naziv = `SQLite ${db.prepare("select sqlite_version() v").get()!.v as string}`; } finally { db.close(); }
  }

  otvori(put: string, vrsta: VrstaBaze): Baza { return otvoriBazu(put, vrsta); }
  postoji(put: string): boolean { return existsSync(put); }
  uDatoteku(db: Baza, cilj: string): void {
    if (existsSync(cilj)) throw new Error(`Datoteka ${cilj} već postoji`);
    try { db.prepare("vacuum into ?").run(cilj); } catch (e) {
      if ((e as { errcode?: number }).errcode === PUN_DISK) throw e;
      const izvor = db.location()!;
      console.error(`Baza ${izvor} prenosi se bez slaganja:`, (e as Error).message);
      rmSync(cilj, { force: true });
      db.exec("pragma wal_checkpoint(truncate)");
      copyFileSync(izvor, cilj);
    }
  }
  izDatoteke(datoteka: string, put: string): void { copyFileSync(datoteka, put, constants.COPYFILE_EXCL); }
  ukloni(): void { }
  velicina(podaci: string): number {
    const tvrtke = join(podaci, "tvrtke"), baze = [join(podaci, "ured.sqlite"), ...(existsSync(tvrtke) ? readdirSync(tvrtke) : []).map((t) => join(tvrtke, t, "knjige.sqlite"))];
    return baze.flatMap((b) => [b, `${b}-wal`]).reduce((n, b) => n + (statSync(b, { throwIfNoEntry: false })?.size ?? 0), 0);
  }
  umirovi(): void { throw new Error("SQLite datoteke miče selidba"); }
  zatvori(): void { }
}

export const zadana = { pohrana: (_mapa: string): Pohrana => new SqlitePohrana() };
