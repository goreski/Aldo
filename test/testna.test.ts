import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Hono } from "hono";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { aplikacija } from "../src/server/aplikacija.ts";
import { POSREDNICI } from "../src/server/posrednici/index.ts";
import { sazmi } from "../src/server/prijava.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import { dodajTestnu, NAZIV_TESTNE, napuniTestnu } from "../src/testna.ts";
import { izravno } from "./postgres.ts";

const LOZINKA = "duga lozinka za probu", DANAS = "2026-12-25";
let mapa: string, ured: SqliteUred, app: Hono, sef: string;

const zovi = async (put: string, tijelo?: unknown, kolacic = sef) => {
  const r = await app.request(`http://aldo.test/api/v1${put}`, { method: tijelo === undefined ? "GET" : "POST", headers: { "content-type": "application/json", host: "aldo.test", cookie: kolacic }, body: tijelo === undefined ? undefined : JSON.stringify(tijelo) });
  return { status: r.status, json: (await r.json()) as any, kolacic: (r.headers.get("set-cookie") ?? "").split(";")[0]! };
};
const testna = async () => (await ured.sveTvrtke()).find((t) => t.testna);
const mape = () => readdirSync(join(mapa, "tvrtke"));

beforeEach(async () => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  const a = await aplikacija(ured, { testna: true });
  app = a.app;
  sef = (await zovi("/postavljanje", { kod: a.kod, ime: "Šef", korisnickoIme: "sef", lozinka: LOZINKA }, "")).kolacic;
}, 30_000);
afterEach(async () => {
  vi.restoreAllMocks();
  await ured.zatvori();
  rmSync(mapa, { recursive: true });
});

test("novi ured dobije punu i označenu testnu tvrtku", async () => {
  const [t] = (await zovi("/tvrtke")).json;
  expect(t).toMatchObject({ naziv: NAZIV_TESTNE, testna: true, razina: "knjizi" });
  const s = await ured.sadrzajKlijenta(t.id);
  expect(s.racuna).toBeGreaterThan(100);
  expect(s.dokumenata).toBeGreaterThan(0);
  const k = await ured.knjigeZaAldo(t.id);
  expect(await k.radnici()).toHaveLength(5);
  expect(await k.provjeri()).toEqual([]);
  expect((await k.brutoBilanca({ od: "2000-01-01", do: "2100-01-01" })).reduce((a, x) => a + x.saldo, 0)).toBe(0);
}, 30_000);

test("izbacuje samo testnu, bez lozinke i koda, a ostali klijenti ostaju netaknuti", async () => {
  const { json: { id: prava } } = await zovi("/tvrtke", { naziv: NAZIV_TESTNE, proba: true, testna: true }), t = (await testna())!;
  expect(t.id).not.toBe(prava);
  const prije = await ured.sadrzajKlijenta(prava);
  expect((await zovi("/testna/izbaci", { tvrtkaId: prava })).status).toBe(200);
  expect((await ured.sveTvrtke()).map((x) => x.id)).toEqual([prava]);
  expect(await ured.sadrzajKlijenta(prava)).toEqual(prije);
  expect(mape()).toHaveLength(1);
  expect(readdirSync(mapa).filter((f) => f.startsWith("izbacena") || f === "arhiva")).toEqual([]);
  expect((await ured.povijestBrisanja())[0]).toMatchObject({ radnja: "trajno", naziv: NAZIV_TESTNE, ime: "Šef", arhiva: null });
  expect((await zovi("/testna/izbaci", {})).status).toBe(422);
  expect((await ured.sveTvrtke()).map((x) => x.id)).toEqual([prava]);
}, 30_000);

test("izbaciti je smije samo administrator", async () => {
  const { json: ana } = await zovi("/korisnici", { ime: "Ana", korisnickoIme: "ana", lozinka: LOZINKA, mojaLozinka: LOZINKA }), t = (await testna())!;
  await ured.dajPristup(ana.id, t.id);
  const { kolacic } = await zovi("/prijava", { korisnickoIme: "ana", lozinka: LOZINKA }, "");
  expect((await zovi("/testna/izbaci", {}, kolacic)).status).toBe(403);
  expect(await testna()).toBeTruthy();
}, 30_000);

test("oznaka se ne može staviti ni maknuti", async () => {
  const { json: { id } } = await zovi("/tvrtke", { naziv: "Prava d.o.o.", testna: true });
  await zovi(`/tvrtke/${id}`, { naziv: "Prava d.o.o.", iskljuceni: [], testna: true });
  expect((await ured.sveTvrtke()).find((x) => x.id === id)!.testna).toBe(false);
  await expect(ured.dodajTvrtku({ naziv: "Druga testna", testna: true })).rejects.toMatchObject({ code: "KN008" });
  const db = izravno(mapa, "ured.sqlite", "ured");
  try { expect(() => db.prepare("update tvrtka set testna = 1 - testna where id = ?").run(id)).toThrow("KN003"); } finally { db.close(); }
}, 30_000);

test("izbačena se ne vraća, a prekinuto dodavanje se ponovi", async () => {
  await dodajTestnu(ured, DANAS);
  expect(mape()).toHaveLength(1);
  await zovi("/testna/izbaci", {});
  await ured.zatvori();
  ured = new SqliteUred(mapa);
  await dodajTestnu(ured, DANAS);
  expect(await ured.sveTvrtke()).toEqual([]);

  const db = izravno(mapa, "ured.sqlite", "ured");
  db.exec("delete from testna_tvrtka");
  db.close();
  const pola = await ured.dodajTvrtku({ naziv: NAZIV_TESTNE, testna: true });
  await dodajTestnu(ured, DANAS);
  expect((await testna())!.id).not.toBe(pola);
  expect(mape()).toHaveLength(1);
}, 30_000);

test("postojeći ured dobije je uz svoje klijente, i to samo administratori", async () => {
  const druga = mkdtempSync(join(tmpdir(), "aldo-")), u = new SqliteUred(druga);
  try {
    await dodajTestnu(u, DANAS);
    expect(await u.sveTvrtke()).toEqual([]);
    const osoba = async (ime: string, administrator: boolean) => u.dodajKorisnika(ime, "osoba", { korisnickoIme: ime, lozinka: await sazmi(LOZINKA), administrator });
    const a = await osoba("a", true), b = await osoba("b", true), c = await osoba("c", false), svoj = await u.dodajTvrtku({ naziv: "Svoj klijent", oib: "12345678903" });
    await u.dajPristup(c, svoj);
    await dodajTestnu(u, DANAS);
    expect(await Promise.all([a, b, c].map(async (x) => (await u.tvrtke(x)).map((t) => t.naziv)))).toEqual([[NAZIV_TESTNE], [NAZIV_TESTNE], ["Svoj klijent"]]);
    expect((await u.sadrzajKlijenta(svoj)).temeljnica).toBe(0);
  } finally {
    await u.zatvori();
    rmSync(druga, { recursive: true });
  }
}, 30_000);

test("ne spaja se ni s čim izvan Alda", async () => {
  const t = (await testna())!, provjeri = vi.spyOn(POSREDNICI.mer!, "provjeri").mockResolvedValue(undefined);
  const r = await zovi(`/tvrtke/${t.id}/posrednik`, { vrsta: "mer", okolina: "test", pristup: Object.fromEntries(POSREDNICI.mer!.polja.map((p) => [p.ime, "x"])) });
  expect(r.status).toBe(422);
  expect(r.json.poruka).toContain("ne spaja");
  expect(provjeri).not.toHaveBeenCalled();
  await expect(ured.spremiCertifikat(t.id, { okolina: "test", kljuc: "k", certifikat: "c", vlasnik: "v", izdao: "i", vrijediDo: "2030-01-01" })).rejects.toMatchObject({ code: "KN003" });
  await expect(ured.spremiPosrednika(t.id, { vrsta: "mer", okolina: "test", pristup: {} })).rejects.toMatchObject({ code: "KN003" });
  expect([await ured.fiskaliziraju(), await ured.saljuERacune()]).toEqual([[], []]);
}, 30_000);

test("podaci se mogu napraviti na svaki dan u godini", async () => {
  for (const dan of ["2027-01-01", "2027-02-03", "2028-02-29", "2027-07-31", "2027-12-31"]) {
    const m = mkdtempSync(join(tmpdir(), "aldo-")), u = new SqliteUred(m);
    try {
      const a = await u.dodajKorisnika("A", "osoba", { korisnickoIme: "a", lozinka: "x", administrator: true }), id = await u.dodajTvrtku({ naziv: "T" });
      await u.dajPristup(a, id);
      await napuniTestnu(await u.knjige(a, id, "knjizi"), a, dan);
      expect((await u.sadrzajKlijenta(id)).zadnjeKnjizenje).toBe(dan);
    } finally {
      await u.zatvori();
      rmSync(m, { recursive: true });
    }
  }
}, 60_000);
