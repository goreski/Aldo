import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { type Baza, otvoriBazu } from "../src/sqlite/baza.ts";
import { SqliteKnjige } from "../src/sqlite/knjige.ts";
import { type Pohrana, zadana } from "../src/sqlite/pohrana.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import { pravilaKnjiga } from "./knjige.ts";
import { izravno, naPostgresu, samoSqlite } from "./postgres.ts";

test.each(readdirSync("src/sqlite/migrations"))("migracije mape %s numerirane su redom, bez ponavljanja", (vrsta) => {
  const brojevi = readdirSync(`src/sqlite/migrations/${vrsta}`).filter((f) => f.endsWith(".sql")).sort().map((f) => Number(f.slice(0, 3)));
  expect(brojevi).toEqual(brojevi.map((_, i) => i + 1));
});

let mapa: string, ured: SqliteUred, pohrana: Pohrana;
beforeEach(() => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa, (pohrana = zadana.pohrana(mapa)));
});
afterEach(async () => {
  await ured.zatvori();
  rmSync(mapa, { recursive: true });
});

describe("pravila knjiga", () => pravilaKnjiga(() => ured));

describe("datoteke", () => {
  let osoba: string, tvrtka: string, put: string, db: Baza;
  const zapis = (id: string) => ({
    datum: "2026-12-10", opis: id, isprava: id, predlozioId: osoba, odobrioId: osoba,
    stavke: [{ konto: "1000", duguje: 100 }, { konto: "7518", potrazuje: 100 }],
  });
  beforeEach(async () => {
    osoba = await ured.dodajKorisnika("Računovođa", "osoba");
    tvrtka = await ured.dodajTvrtku({ naziv: "Žuti Đon d.o.o." });
    await ured.dajPristup(osoba, tvrtka);
    const k = await ured.knjige(osoba, tvrtka);
    for (const broj of ["1000", "7518"]) await k.dodajKonto({ broj, naziv: broj });
    await k.proknjizi(zapis("a"));
    put = join(mapa, "tvrtke", readdirSync(join(mapa, "tvrtke"))[0]!);
    db = izravno(mapa, join("tvrtke", basename(put), "knjige.sqlite"), "tvrtka");
  });
  afterEach(() => db.close());

  test("svaka tvrtka ima svoju mapu s knjigama i dokumentima", () => {
    expect(put).toMatch(/zuti-don-d-o-o-[0-9a-f]{8}$/);
    expect(existsSync(join(put, "dokumenti"))).toBe(true);
  });

  test("baza odbija izmjenu proknjiženog i kad se program zaobiđe", () => {
    for (const q of ["update stavka set duguje = 1", "delete from stavka", "update temeljnica set opis = 'x'", "delete from temeljnica",
      "update korisnik set vrsta = 'agent'", ...samoSqlite("insert or replace into stavka select * from stavka",
      "insert or replace into temeljnica (id, broj, datum, opis, isprava, predlozio_id, odobrio_id) select id, broj, datum, 'x', 'x', predlozio_id, odobrio_id from temeljnica")])
      expect(() => db.exec(q), q).toThrow("KN003");
    expect(() => db.exec("insert into stavka (temeljnica_id, rb, datum, konto, duguje) values ('nema', 1, '2026-12-10', '1000', 5)")).toThrow(/foreign key/i);
    const nova = (broj: number, kada = "") => {
      db.exec("begin");
      try {
        db.exec("insert into stavka (temeljnica_id, rb, datum, konto, duguje, potrazuje) values ('x', 1, '2026-12-10', '1000', 5, 0), ('x', 2, '2026-12-10', '7518', 0, 5)");
        db.prepare(`insert into temeljnica (id, broj, datum, opis, isprava, predlozio_id, odobrio_id${kada && ", kada"}) values ('x', ?, '2026-12-10', 'x', 'x', ?, ?${kada && `, '${kada}'`})`).run(broj, osoba, osoba);
      } finally {
        db.exec("rollback");
      }
    };
    nova(2);
    expect(() => nova(3)).toThrow("KN006");
    expect(() => nova(2, "2020-01-01T00:00:00.000Z")).toThrow("KN006");
  });

  test("ni nakon ispravka iznosa stavka se ne može mijenjati izravno", async () => {
    const k = await ured.knjige(osoba, tvrtka), t = (await k.temeljnice({ od: "2026-01-01", do: "2026-12-31" }, { preskoci: 0, koliko: 1 })).temeljnice[0]!;
    await k.ispraviIznose({ temeljnicaId: t.id, verzija: 0, razlog: "x", ispravioId: osoba, iznosi: t.stavke.map((s) => ({ duguje: s.duguje * 2, potrazuje: s.potrazuje * 2 })) });
    for (const q of ["update stavka set duguje = duguje + 1 where duguje > 0", "update stavka set duguje = duguje / 2, potrazuje = potrazuje / 2", "update stavka set duguje = duguje", "update stavka set razlog = 'x'",
      "update ispravak_iznosa set razlog = 'x'", "delete from ispravak_iznosa", "update ispravak_iznosa_stavka set prije_duguje = 1", "delete from ispravak_iznosa_stavka",
      ...samoSqlite("insert or replace into ispravak_iznosa select * from ispravak_iznosa", "insert or replace into ispravak_iznosa_stavka select * from ispravak_iznosa_stavka")])
      expect(() => db.exec(q), q).toThrow("KN003");
  });

  test("storno koji ne odgovara izvorniku je odbijen", () => {
    db.exec("begin");
    db.exec("insert into stavka (temeljnica_id, rb, datum, konto, duguje, potrazuje) values ('s', 1, '2026-12-10', '1000', -99, 0), ('s', 2, '2026-12-10', '7518', 0, -99)");
    expect(() => db.prepare(`insert into temeljnica (id, broj, datum, opis, isprava, predlozio_id, odobrio_id, storno_od)
      select 's', 2, '2026-12-10', 'x', 'x', ?, ?, id from temeljnica`).run(osoba, osoba)).toThrow("KN005");
    db.exec("rollback");
  });

  test("kopija je cjelovita i ne prepisuje postojeću datoteku", async () => {
    const kopija = join(mapa, "kopija.sqlite"), k = await ured.knjige(osoba, tvrtka);
    pohrana.uDatoteku(db, kopija);
    await k.proknjizi(zapis("b"));
    expect(() => pohrana.uDatoteku(db, kopija)).toThrow();
    const d = otvoriBazu(kopija, "tvrtka"), iz = new SqliteKnjige(d, mapa);
    expect(await iz.provjeri()).toEqual([]);
    expect(await iz.dnevnik({ od: "2026-01-01", do: "2026-12-31" })).toHaveLength(2);
    d.exec("drop trigger stavka_bez_izmjene; update stavka set duguje = 101 where rb = 1");
    expect(await iz.provjeri()).toEqual(["Temeljnica 1/2026 nije ispravna"]);
    d.close();
  });

  test.skipIf(naPostgresu)("izgubljena datoteka se javlja, ne stvara se prazna", async () => {
    db.close();
    await ured.zatvori();
    rmSync(join(put, "knjige.sqlite"));
    ured = new SqliteUred(mapa);
    await expect(ured.knjige(osoba, tvrtka)).rejects.toThrow("Nema datoteke");
    db = otvoriBazu(":memory:", "tvrtka");
  });

  test.skipIf(naPostgresu)("četiri programa istodobno knjiže bez rupa u brojevima", async () => {
    const kod = `import { otvoriBazu } from ${JSON.stringify(new URL("../src/sqlite/baza.ts", import.meta.url).href)};
      import { SqliteKnjige } from ${JSON.stringify(new URL("../src/sqlite/knjige.ts", import.meta.url).href)};
      const k = new SqliteKnjige(otvoriBazu(process.argv[1], "tvrtka"), "");
      for (let i = 0; i < 25; i++) await k.proknjizi(JSON.parse(process.argv[2]));`;
    const izlazi = await Promise.all([1, 2, 3, 4].map((i) => new Promise<string>((gotovo) => {
      const p = spawn(process.execPath, ["--input-type=module", "-e", kod, join(put, "knjige.sqlite"), JSON.stringify(zapis(`p${i}`))]);
      let e = "";
      p.stderr.on("data", (d) => (e += d));
      p.on("close", (c) => gotovo(c ? e : ""));
    })));
    expect(izlazi).toEqual(["", "", "", ""]);
    const k = await ured.knjige(osoba, tvrtka);
    expect((await k.dnevnik({ od: "2026-01-01", do: "2026-12-31" })).filter((r) => r.rb === 1).map((r) => r.broj)).toEqual(Array.from({ length: 101 }, (_, i) => i + 1));
    expect(await k.provjeri()).toEqual([]);
  }, 30000);
});
