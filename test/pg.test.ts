import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { odabir, PgPohrana } from "../src/postgres/baza.ts";
import { prevediUpit } from "../src/postgres/prijevod.ts";
import { Veza } from "../src/postgres/veza.ts";
import { otvoriBazu, provjeriUred } from "../src/sqlite/baza.ts";
import { odaberiPohranu, prijediNa, putIzbora } from "../src/izborBaze.ts";
import { SqlitePohrana } from "../src/sqlite/pohrana.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import { napuniTestnu } from "../src/testna.ts";
import { pripremiVracanje, zamijeniPodatke } from "../src/vracanje.ts";
import { naPostgresu } from "./postgres.ts";

const LOZINKA = "sedam plavih čamaca";

test("upiti pisani za SQLite prevode se za PostgreSQL", () => {
  const p = (sql: string) => prevediUpit(sql).sql;
  expect(prevediUpit("select ?2, ?1, ?2")).toEqual({ sql: "select $1, $2, $1", parametri: [1, 0] });
  expect(prevediUpit("select $od, $do, $od").parametri).toEqual(["od", "do"]);
  expect(p("select rok as rokPlacanja, do from t order by do desc, rok limit 1")).toBe('select rok as "rokPlacanja", "do" from t order by "do" desc nulls last, rok nulls first limit 1');
  expect(p("a is ? and b is not null and c is not 'x'")).toBe("a is not distinct from $1 and b is not null and c is distinct from 'x'");
  expect(p("select max(a), max(a, b) from t where 'max(a, b)?' = ?")).toBe("select max(a), sl_max(a, b) from t where 'max(a, b)?' = $1");
});

test("adresa druge baze javi se odmah", async () => {
  vi.stubEnv("ALDO_BAZA", "mysql://x");
  try { await expect(odaberiPohranu("x")).rejects.toThrow("postgres://"); } finally { vi.unstubAllEnvs(); }
});

describe.skipIf(!naPostgresu)("PostgreSQL", () => {
  const url = process.env.ALDO_TEST_BAZA!, OD_DO = { od: "0000-01-01", do: "9999-12-31" };
  let mapa: string, podaci: string, sef: string, tvrtka: string;
  const sve = async (u: SqliteUred) => {
    const k = await u.knjige(sef, tvrtka), t: Record<string, unknown[]> = {};
    for await (const { naziv, redovi } of k.tablice()) t[naziv] = redovi.map((r) => JSON.stringify(r)).sort();
    expect(await k.provjeri()).toEqual([]);
    return { t, dnevnik: await k.dnevnik(OD_DO), bilanca: await k.brutoBilanca(OD_DO), dokumenti: (await k.dokumenti()).length };
  };
  const napuni = async (u: SqliteUred) => {
    sef = await u.dodajKorisnika("Šef", "osoba", { korisnickoIme: "sef", lozinka: "x", administrator: true });
    tvrtka = await u.dodajTvrtku({ naziv: "Čvor d.o.o.", oib: "12345678903" });
    await u.dajPristup(sef, tvrtka);
    await napuniTestnu(await u.knjige(sef, tvrtka), sef, "2026-12-28");
  };
  const uSqliteu = () => new SqliteUred(podaci, new SqlitePohrana()), naPg = () => new SqliteUred(podaci, new PgPohrana(url, podaci));
  beforeEach(() => {
    mapa = mkdtempSync(join(tmpdir(), "aldo-pg-"));
    podaci = join(mapa, "podaci");
    for (const v of ["log", "warn", "error"] as const) vi.spyOn(console, v).mockImplementation(() => {});
  });
  afterEach(() => { vi.restoreAllMocks(); rmSync(mapa, { recursive: true, force: true }); });

  test("podaci iz SQLitea sele se sami, i to jednom, a stare datoteke ostaju", async () => {
    let u = uSqliteu();
    await napuni(u);
    const prije = await sve(u);
    expect(prije.dnevnik.length).toBeGreaterThan(20);
    await u.zatvori();
    u = naPg();
    expect(await sve(u)).toEqual(prije);
    expect((await u.korisnici()).map((x) => x.ime)).toEqual(["Šef"]);
    const k = await u.knjige(sef, tvrtka), t = await k.proknjizi({ datum: "2026-12-28", opis: "Nakon selidbe", isprava: "1", predlozioId: sef, odobrioId: sef, stavke: [{ konto: "1000", duguje: 1 }, { konto: "1000", potrazuje: 1 }] });
    expect(t.broj).toBe(Math.max(...prije.dnevnik.filter((x) => x.datum.startsWith("2026")).map((x) => x.broj)) + 1);
    await u.zatvori();
    const stari = readdirSync(podaci).find((d) => d.startsWith("sqlite-prije-selidbe-"))!;
    expect([existsSync(join(podaci, "ured.sqlite")), existsSync(join(podaci, stari, "ured.sqlite"))]).toEqual([false, true]);
    expect(provjeriUred(join(podaci, stari))).toEqual([]);
    u = naPg();
    expect((await (await u.knjige(sef, tvrtka)).dnevnik(OD_DO)).length).toBe(prije.dnevnik.length + 2);
    await u.zatvori();
  }, 60_000);

  test("oštećene knjige jednog klijenta ne zaustavljaju selidbu ostalih", async () => {
    let u = uSqliteu();
    await napuni(u);
    await u.dodajTvrtku({ naziv: "Loša" });
    await u.zatvori();
    const losa = readdirSync(join(podaci, "tvrtke")).find((t) => t.startsWith("losa"))!, put = join(podaci, "tvrtke", losa, "knjige.sqlite");
    for (const s of ["-wal", "-shm"]) rmSync(put + s, { force: true });
    writeFileSync(put, "ovo nije baza");
    u = naPg();
    expect((await sve(u)).dnevnik.length).toBeGreaterThan(20);
    const { put: zip, upozorenja } = await u.napraviKopiju(LOZINKA);
    expect([existsSync(zip), upozorenja]).toEqual([true, [expect.stringContaining("Loša")]]);
    await u.zatvori();
    expect(readFileSync(put, "utf8")).toBe("ovo nije baza");
  }, 60_000);

  test("prelazak s ekrana staje zbog oštećenih knjiga i ostavlja sve kako je bilo", async () => {
    let u = uSqliteu();
    await napuni(u);
    const losa = await u.dodajTvrtku({ naziv: "Loša" });
    const prije = await sve(u);
    await u.zatvori();
    const put = join(podaci, "tvrtke", readdirSync(join(podaci, "tvrtke")).find((t) => t.startsWith("losa"))!, "knjige.sqlite"), dobre = readFileSync(put);
    for (const s of ["-wal", "-shm"]) rmSync(put + s, { force: true });
    writeFileSync(put, "ovo nije baza");
    await expect(prijediNa(podaci, url)).rejects.toThrow("oštećene");
    expect([existsSync(putIzbora(podaci)), readdirSync(podaci).filter((f) => f.startsWith("sqlite-prije"))]).toEqual([false, []]);
    u = uSqliteu();
    expect(await sve(u)).toEqual(prije);
    expect(await u.provjeriBazu()).toEqual([{ klijent: "Loša", greske: ["Knjige se ne mogu otvoriti"] }]);
    await u.zatvori();
    writeFileSync(put, dobre);
    await prijediNa(podaci, url);
    await expect(prijediNa(podaci, url)).rejects.toThrow("već koristi");
    u = naPg();
    expect([await sve(u), await u.provjeriBazu(), losa.length > 0]).toEqual([prije, [], true]);
    await u.zatvori();
  }, 60_000);

  test("kopija s PostgreSQL-a vraća se u SQLite i natrag, bez razlike", async () => {
    let u = naPg();
    await napuni(u);
    const prije = await sve(u), kopija = (await u.napraviKopiju(LOZINKA)).put;
    await u.zatvori();
    podaci = join(mapa, "drugi/podaci");
    zamijeniPodatke(podaci, (await pripremiVracanje(podaci, Readable.from([readFileSync(kopija)]), provjeriUred, LOZINKA)).mapa);
    u = uSqliteu();
    expect(await sve(u)).toEqual(prije);
    const druga = (await u.napraviKopiju(LOZINKA)).put;
    await u.zatvori();
    podaci = join(mapa, "treci/podaci");
    await naPg().zatvori();
    zamijeniPodatke(podaci, (await pripremiVracanje(podaci, Readable.from([readFileSync(druga)]), provjeriUred, LOZINKA)).mapa);
    u = naPg();
    expect(await sve(u)).toEqual(prije);
    await u.zatvori();
  }, 60_000);

  test("s istom bazom ne mogu raditi dva Alda", async () => {
    const u = naPg();
    expect(naPg).toThrow("Drugi Aldo već radi");
    await u.zatvori();
    await naPg().zatvori();
  });

  test("prije nadogradnje podaci se kopiraju, a novija baza se ne otvara", async () => {
    const put = join(podaci, "ured.sqlite");
    let p = new PgPohrana(url, podaci), b = p.otvori(put, "ured", 16);
    b.exec("insert into korisnik (id, ime, vrsta) values ('1', 'Šef', 'osoba')");
    p.zatvori();
    const u = naPg();
    expect(await u.korisnici()).toHaveLength(1);
    await u.zatvori();
    const kopije = readdirSync(join(mapa, "backup"));
    expect(kopije).toEqual([expect.stringMatching(/_ured-prije-.*\.sqlite$/)]);
    const d = otvoriBazu(join(mapa, "backup", kopije[0]!), "ured", 16);
    expect([d.prepare("select ime from korisnik").all(), d.prepare("pragma user_version").get()]).toEqual([[{ ime: "Šef" }], { user_version: 16 }]);
    d.close();
    p = new PgPohrana(url, podaci);
    b = p.otvori(put, "ured");
    b.exec("update aldo_shema set verzija = 999");
    p.zatvori();
    expect(naPg).toThrow("novij");
  });

  test("prekinuta veza ne ostavlja pola promjene, a Aldo se sam spoji", async () => {
    const u = naPg();
    await napuni(u);
    const v = new Veza(url), prekini = () => v.upit("select pg_terminate_backend(a.pid) from pg_locks l join pg_stat_activity a using (pid) where l.locktype = 'advisory' and a.application_name = 'Aldo' and a.pid <> pg_backend_pid() and l.objid::bigint = (hashtext($1)::bigint & 4294967295)", [`aldo:${odabir.oznaka(podaci)}`]);
    expect(prekini().promjena).toBe(1);
    await new Promise((r) => setTimeout(r, 200));
    await expect(u.korisnici()).rejects.toThrow();
    expect(await u.korisnici()).toHaveLength(1);
    v.zatvori();
    await u.zatvori();
  }, 60_000);
});
