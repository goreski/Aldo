import { type ChildProcess, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { izborBaze, odaberiPohranu, opisAdrese, putIzbora } from "../src/izborBaze.ts";
import { Veza } from "../src/postgres/veza.ts";
import { aplikacija } from "../src/server/aplikacija.ts";
import { adresaPostgresa, upravljanje } from "../src/server/radnjeBaze.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import { naPostgresu } from "./postgres.ts";

const LOZINKA = "duga lozinka za probu";
let mapa: string, podaci: string;
beforeEach(() => { mapa = mkdtempSync(join(tmpdir(), "aldo-baza-")); podaci = join(mapa, "podaci"); });
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); rmSync(mapa, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); });

test("bazu određuje varijabla, zatim datoteka uz podatke, a inače je SQLite", async () => {
  expect(izborBaze(podaci)).toEqual({ adresa: null, odakle: null });
  writeFileSync(putIzbora(podaci), "postgres://a:b@c/d\n");
  expect(izborBaze(podaci)).toEqual({ adresa: "postgres://a:b@c/d", odakle: "datoteka" });
  vi.stubEnv("ALDO_BAZA", "postgres://x/y");
  expect(izborBaze(podaci)).toEqual({ adresa: "postgres://x/y", odakle: "varijabla" });
  vi.stubEnv("ALDO_BAZA", "");
  writeFileSync(putIzbora(podaci), "");
  await expect(odaberiPohranu(podaci)).rejects.toThrow(putIzbora(podaci));
});

test("adresa podnosi posebne znakove, a lozinka se ne prikazuje", () => {
  const u = { posluzitelj: "baza.ured.hr", vrata: 5433, baza: "moj aldo", korisnik: "šef", lozinka: "a/b@c:d?#%", sifrirano: true }, a = adresaPostgresa(u);
  expect([decodeURIComponent(new URL(a).password), new URL(a).searchParams.get("sslmode")]).toEqual([u.lozinka, "verify-full"]);
  expect(opisAdrese(a)).toEqual({ posluzitelj: "baza.ured.hr:5433", baza: "moj aldo", korisnik: "šef" });
  expect(new URL(adresaPostgresa({ ...u, posluzitelj: "::1", sifrirano: false })).host).toBe("[::1]:5433");
});

test("bazom upravlja samo administrator, uz lozinku", async () => {
  const ured = new SqliteUred(podaci), a = await aplikacija(ured), prijedi = vi.fn(async () => {});
  const zovi = async (put: string, tijelo: unknown, cookie: string) => {
    const r = await a.app.request(`http://aldo.test/api/v1${put}`, { method: tijelo ? "POST" : "GET", headers: { cookie, "content-type": "application/json" }, body: tijelo ? JSON.stringify(tijelo) : undefined });
    return { status: r.status, json: (await r.json()) as any, kolacic: (r.headers.get("set-cookie") ?? "").split(";")[0]! };
  };
  try {
    const sef = (await zovi("/postavljanje", { kod: a.kod, ime: "Šef", korisnickoIme: "sef", lozinka: LOZINKA }, "")).kolacic;
    await zovi("/tvrtke", { naziv: "Čvor d.o.o.", oib: "12345678903", proba: true }, sef);
    await ured.dodajTvrtku({ naziv: "Prazna" });
    expect((await zovi("/baza", null, sef)).json).toMatchObject({ klijenata: 2, velicina: expect.any(Number), mijenja: null });
    Object.assign(upravljanje, { podaci, pokretanje: "server", prijedi });
    expect((await zovi("/baza", null, sef)).json).toMatchObject({ vrsta: "sqlite", adresa: null, mijenja: "server" });
    const nova = { vrsta: "postgres", posluzitelj: "localhost", vrata: "5432", baza: "aldo", korisnik: "aldo", lozinka: "tajna", sifrirano: false };
    expect((await zovi("/baza", { mojaLozinka: LOZINKA, nova }, sef)).status).toBe(422);
    upravljanje.pokretanje = "program";
    expect((await zovi("/baza", null, sef)).json.mijenja).toBe("ekran");
    expect((await zovi("/baza", { mojaLozinka: "kriva", nova }, sef)).status).toBeGreaterThanOrEqual(400);
    expect((await zovi("/baza", { mojaLozinka: LOZINKA, nova: { ...nova, posluzitelj: "a/b" } }, sef)).status).toBe(400);
    expect(prijedi).not.toHaveBeenCalled();
    expect((await zovi("/baza", { mojaLozinka: LOZINKA, nova }, sef)).status).toBe(200);
    expect(prijedi).toHaveBeenCalledWith("postgres://aldo:tajna@localhost:5432/aldo", expect.any(String));

    expect((await zovi("/baza/provjera", {}, sef)).json).toEqual([]);
    await zovi("/korisnici", { ime: "Ana", vrsta: "osoba", korisnickoIme: "ana", lozinka: LOZINKA, mojaLozinka: LOZINKA, administrator: false }, sef);
    const ana = (await zovi("/prijava", { korisnickoIme: "ana", lozinka: LOZINKA }, "")).kolacic;
    for (const [p, t] of [["/baza", null], ["/baza/provjera", {}], ["/baza", { mojaLozinka: LOZINKA, nova }]] as const) expect((await zovi(p, t, ana)).status).toBe(403);
  } finally { Object.assign(upravljanje, { podaci: null, pokretanje: "kod", prijedi: null }); await ured.zatvori(); }
}, 60_000);

describe.skipIf(!naPostgresu)("prelazak na drugu bazu", () => {
  const url = new URL(process.env.ALDO_TEST_BAZA ?? "postgres://x"), oznaka = `p${Date.now().toString(36).slice(-8)}`;
  const nova = { vrsta: "postgres", posluzitelj: url.hostname, vrata: url.port || "5432", baza: url.pathname.slice(1), korisnik: url.username, lozinka: decodeURIComponent(url.password), sifrirano: false };
  let aldo: ChildProcess, adresa: string, ispis: string, cookie = "";
  const slobodna = () => new Promise<number>((r) => { const s = createServer().listen(0, "127.0.0.1", () => { const { port } = s.address() as { port: number }; s.close(() => r(port)); }); });
  const pokreni = async () => {
    const vrata = await slobodna(), { ALDO_BAZA: _, ...env } = process.env;
    ispis = "";
    aldo = spawn(process.execPath, ["src/server/index.ts"], { env: { ...env, ALDO_PODACI: podaci, ALDO_VRATA: String(vrata), ALDO_BAZA_OZNAKA: oznaka } });
    for (const t of [aldo.stdout!, aldo.stderr!]) t.on("data", (d) => { ispis += d; });
    adresa = `http://127.0.0.1:${vrata}`;
    await vi.waitFor(() => { if (!ispis.includes("Aldo radi na")) throw new Error(ispis); }, { timeout: 60_000, interval: 100 });
  };
  const ugasi = () => new Promise<void>((r) => { if (aldo.exitCode !== null) return r(); aldo.once("exit", () => r()); aldo.kill(); });
  const zovi = async (put: string, tijelo?: unknown) => {
    const r = await fetch(`${adresa}/api/v1${put}`, { method: tijelo ? "POST" : "GET", headers: { cookie, "content-type": "application/json" }, body: tijelo ? JSON.stringify(tijelo) : undefined });
    if (r.headers.get("set-cookie")) cookie = r.headers.get("set-cookie")!.split(";")[0]!;
    return { status: r.status, json: (await r.json()) as any };
  };
  const veza = () => new Veza(process.env.ALDO_TEST_BAZA!);
  afterEach(async () => {
    await ugasi();
    const v = veza();
    for (const { n } of v.upit("select nspname as n from pg_namespace where nspname like $1", [`%${oznaka}_%`]).redovi) v.upit(`drop schema "${n}" cascade`);
    v.zatvori();
  });

  test("u PostgreSQL i natrag, bez razlike i bez nove prijave", async () => {
    await pokreni();
    await zovi("/postavljanje", { kod: /postavljanje\/(\S+)/.exec(ispis)![1], ime: "Šef", korisnickoIme: "sef", lozinka: LOZINKA });
    const { id } = (await zovi("/tvrtke", { naziv: "Čvor d.o.o.", oib: "12345678903", proba: true })).json, dnevnik = () => zovi(`/tvrtke/${id}/bruto-bilanca?od=2020-01-01&do=2030-12-31`);
    const prije = await dnevnik();
    expect(prije.status).toBe(200);
    expect(prije.json.length).toBeGreaterThan(5);

    for (const [z, poruka] of [[{ korisnik: "nema_ga" }, "lozinku"], [{ baza: "nema_je" }, "ne postoji"], [{ vrata: 1 }, "ne može doći"], [{ sifrirano: true }, "Šifrirana"]] as const) {
      const o = await zovi("/baza", { mojaLozinka: LOZINKA, nova: { ...nova, ...z } });
      expect([o.status, o.json.poruka]).toEqual([422, expect.stringContaining(poruka)]);
    }
    expect([existsSync(putIzbora(podaci)), (await zovi("/baza")).json.vrsta]).toEqual([false, "sqlite"]);

    const selidba = zovi("/baza", { mojaLozinka: LOZINKA, nova }), usput = Array.from({ length: 10 }, async (_, i) => { await new Promise((r) => setTimeout(r, i * 60)); return dnevnik(); });
    expect(await selidba).toEqual({ status: 200, json: null });
    for (const o of await Promise.all(usput)) expect(o).toEqual(prije);
    const stanje = (await zovi("/baza")).json;
    expect(stanje).toMatchObject({ vrsta: "postgres", naziv: expect.stringMatching(/^PostgreSQL/), klijenata: 2, mijenja: "ekran", adresa: { baza: nova.baza, korisnik: nova.korisnik } });
    expect(stanje.velicina).toBeGreaterThan(100_000);
    expect((await zovi("/baza/provjera", {})).json).toEqual([]);
    if (process.platform !== "win32") expect(statSync(putIzbora(podaci)).mode & 0o777).toBe(0o600);
    expect(existsSync(join(podaci, "ured.sqlite"))).toBe(false);

    await ugasi();
    await pokreni();
    expect(await dnevnik()).toEqual(prije);
    expect((await zovi("/baza", { mojaLozinka: LOZINKA, nova })).status).toBe(422);

    expect((await zovi("/baza", { mojaLozinka: LOZINKA, nova: { vrsta: "sqlite" } })).status).toBe(200);
    expect(await dnevnik()).toEqual(prije);
    expect((await zovi("/baza")).json).toMatchObject({ vrsta: "sqlite", adresa: null });
    expect([existsSync(putIzbora(podaci)), readdirSync(podaci).filter((f) => f.startsWith(".selidba"))]).toEqual([false, []]);
    const v = veza();
    expect(v.upit("select count(*)::int as n from pg_namespace where nspname like $1", [`prije%${oznaka}_%`]).redovi[0]!.n).toBe(3);
    v.zatvori();

    expect((await zovi("/baza", { mojaLozinka: LOZINKA, nova })).status).toBe(200);
    expect(await dnevnik()).toEqual(prije);
    const povijest = JSON.stringify((await zovi("/povijest")).json);
    expect(povijest.match(/Prelazak na drugu bazu/g)!.length).toBeGreaterThanOrEqual(3);
    expect(povijest).not.toContain(`:${nova.lozinka}@`);
    expect(readFileSync(putIzbora(podaci), "utf8")).toContain("postgres://");
  }, 180_000);
});
