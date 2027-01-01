import { existsSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { Decrypter } from "age-encryption";
import { unzipSync, zipSync } from "fflate";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { provjeriUred } from "../src/sqlite/baza.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import { otkljucaj, procitajKljuc, zakljucaj } from "../src/tajne.ts";
import { pripremiVracanje, zamijeniPodatke } from "../src/vracanje.ts";
import { izravno, naPostgresu } from "./postgres.ts";

const LOZINKA = "sedam plavih čamaca", TAJNA = "OVO-JE-TAJNA";
const CERTIFIKAT = { okolina: "test" as const, kljuc: `${TAJNA}-kljuc`, certifikat: "javno", vlasnik: "Čvor", izdao: "Fina", vrijediDo: "2030-01-01" };
const POSREDNIK = { vrsta: "mer", okolina: "test" as const, pristup: { lozinka: `${TAJNA}-posrednik` } };
const POTPISNI = { nacin: "datoteka", pristup: { p12: `${TAJNA}-p12` }, lanac: ["javno"], otisak: "abc" };
const POSTA = { vrsta: "smtp", pristup: { lozinka: `${TAJNA}-posta` } };
const DVOKORAK = "OVOJETAJNAOVOJETAJNAOVOJETAJNA22";
let mapa: string, podaci: string, ured: SqliteUred, sef: string, tvrtka: string;
const model = () => ({ adresa: "https://model.test", model: "m", kljuc: `${TAJNA}-model`, granica: 1e6, tvrtke: [tvrtka], osobni: false });

const napuni = async () => {
  sef = await ured.dodajKorisnika("Šef", "osoba", { korisnickoIme: "sef", lozinka: "x", administrator: true });
  tvrtka = await ured.dodajTvrtku({ naziv: "Čvor d.o.o." });
  await ured.spremiCertifikat(tvrtka, CERTIFIKAT);
  await ured.spremiPosrednika(tvrtka, POSREDNIK);
  await ured.dodajPotpisniCertifikat(sef, POTPISNI);
  await ured.spremiPostu(POSTA);
  await ured.spremiModel(model() as never);
  await ured.spremiDvokorak(sef, { tajna: DVOKORAK, korak: 0, rezervni: ["otisak"] });
};
const sveSeCita = async (u: SqliteUred) => {
  expect(await u.certifikat(tvrtka)).toEqual(CERTIFIKAT);
  expect(await u.posrednik(tvrtka)).toEqual(POSREDNIK);
  expect(await u.potpisniCertifikati(sef)).toEqual([{ id: expect.any(String), ...POTPISNI }]);
  expect((await u.posta()).postavke).toEqual(POSTA);
  expect(await u.model()).toEqual(model());
  expect((await u.zaPrijavu("sef"))!.dvokorak).toEqual({ tajna: DVOKORAK });
};
const zapisano = () => {
  const b = izravno(podaci, "ured.sqlite", "ured");
  try { return JSON.stringify(["select dvokorak as v from korisnik where dvokorak is not null", "select kljuc as v from certifikat", "select pristup as v from posrednik", "select pristup as v from potpisni_certifikat", "select postavke as v from posta", "select postavke as v from model"].flatMap((s) => b.prepare(s).all())); } finally { b.close(); }
};
const uDatotekama = () => readdirSync(podaci).filter((f) => f.startsWith("ured.sqlite")).some((f) => { const s = readFileSync(join(podaci, f), "latin1"); return s.includes(TAJNA) || s.includes(DVOKORAK); });
const vrati = async (kopija: Uint8Array, cilj: string, lozinka?: string) => zamijeniPodatke(cilj, (await pripremiVracanje(cilj, Readable.from([Buffer.from(kopija)]), provjeriUred, lozinka)).mapa);
const otvoriKopiju = async (put: string) => { const d = new Decrypter(); d.addPassphrase(LOZINKA); return unzipSync(await d.decrypt(readFileSync(put))); };

beforeEach(async () => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-sifre-"));
  podaci = join(mapa, "podaci");
  ured = new SqliteUred(podaci);
});
afterEach(async () => {
  vi.restoreAllMocks();
  await ured.zatvori().catch(() => {});
  rmSync(mapa, { recursive: true, force: true });
});

test("zaključano se otvara samo istim ključem i na istom mjestu", () => {
  const k = Buffer.alloc(32, 1), z = zakljucaj(k, "čćž", "certifikat:1");
  expect([otkljucaj(k, z, "certifikat:1"), otkljucaj(k, z, "certifikat:2"), otkljucaj(Buffer.alloc(32, 2), z, "certifikat:1"), otkljucaj(k, z.slice(0, 20), "certifikat:1")]).toEqual(["čćž", null, null, null]);
  expect(zakljucaj(k, "čćž", "certifikat:1")).not.toBe(z);
});

test("tajne su u bazi šifrirane, a ključ je izvan mape s podacima", async () => {
  expect(existsSync(`${podaci}.kljuc`)).toBe(false);
  await napuni();
  await sveSeCita(ured);
  expect(zapisano()).not.toMatch(/TAJNA/);
  expect(zapisano().match(/aldo-s1:/g)).toHaveLength(6);
  if (!naPostgresu) expect(uDatotekama()).toBe(false);
  if (process.platform !== "win32") expect(statSync(`${podaci}.kljuc`).mode & 0o777).toBe(0o600);
  await ured.zatvori();
  ured = new SqliteUred(podaci);
  await sveSeCita(ured);
});

test("tajne iz starije verzije šifriraju se pri otvaranju, a izvorne ne ostaju u datoteci", async () => {
  await napuni();
  const b = izravno(podaci, "ured.sqlite", "ured");
  for (const [sql, v] of [["update korisnik set dvokorak = ? where dvokorak is not null", DVOKORAK], ["update certifikat set kljuc = ?", CERTIFIKAT.kljuc], ["update posrednik set pristup = ?", JSON.stringify(POSREDNIK.pristup)], ["update potpisni_certifikat set pristup = ?", JSON.stringify(POTPISNI.pristup)], ["update posta set postavke = ?", JSON.stringify(POSTA)], ["update model set postavke = ?", JSON.stringify(model())]] as const) b.prepare(sql).run(v);
  b.close();
  if (!naPostgresu) expect(uDatotekama()).toBe(true);
  await ured.zatvori();
  rmSync(`${podaci}.kljuc`);
  ured = new SqliteUred(podaci);
  await sveSeCita(ured);
  expect(zapisano()).not.toMatch(/TAJNA/);
  if (!naPostgresu) expect(uDatotekama()).toBe(false);
});

test("iz zaključane kopije na drugom računalu tajne rade i dobiju tamošnji ključ", async () => {
  await napuni();
  const { put, naziv } = await ured.napraviKopiju(LOZINKA), sadrzaj = readFileSync(put), stari = procitajKljuc(`${podaci}.kljuc`)!;
  expect(naziv).toMatch(/\.zip\.age$/);
  expect(sadrzaj.includes("ured.sqlite")).toBe(false);
  expect((await ured.kopije()).zadnja!.velicina).toBe(sadrzaj.length);
  await ured.zatvori();
  const novi = join(mapa, "novi/podaci");
  for (const [l, poruka] of [[undefined, "Kopija je zaključana"], ["druga lozinka", "Lozinka ne otvara"]] as const) await expect(vrati(sadrzaj, novi, l)).rejects.toThrow(poruka);
  for (const b of [sadrzaj.subarray(0, sadrzaj.length - 100), sadrzaj.with(sadrzaj.length - 5, sadrzaj.at(-5)! ^ 1)]) await expect(vrati(b, novi, LOZINKA)).rejects.toThrow("oštećena ili nije cijela");
  expect(readdirSync(novi)).toEqual([]);
  await vrati(sadrzaj, novi, LOZINKA);
  podaci = novi;
  ured = new SqliteUred(novi);
  await sveSeCita(ured);
  expect(readdirSync(novi)).not.toContain("kljuc-iz-kopije");
  expect(procitajKljuc(`${novi}.kljuc`)!.equals(stari)).toBe(false);
}, 60_000);

test("stara, nezaključana kopija i dalje se vraća, a tajne se pri tome šifriraju", async () => {
  await napuni();
  const { "kljuc-iz-kopije": _, "ured.sqlite": baza, ...z } = await otvoriKopiju((await ured.napraviKopiju(LOZINKA)).put), put = join(mapa, "stara.sqlite");
  writeFileSync(put, baza!);
  const { DatabaseSync } = await import("node:sqlite"), b = new DatabaseSync(put);
  b.prepare("update korisnik set dvokorak = ? where dvokorak is not null").run(DVOKORAK);
  b.prepare("update certifikat set kljuc = ?").run(CERTIFIKAT.kljuc);
  b.prepare("update posrednik set pristup = ?").run(JSON.stringify(POSREDNIK.pristup));
  b.prepare("update potpisni_certifikat set pristup = ?").run(JSON.stringify(POTPISNI.pristup));
  b.prepare("update posta set postavke = ?").run(JSON.stringify(POSTA));
  b.prepare("update model set postavke = ?").run(JSON.stringify(model()));
  b.exec("alter table prijava drop column obnova; alter table tvrtka drop column u_prijenosu; pragma user_version = 17");
  b.close();
  await ured.zatvori();
  podaci = join(mapa, "novi/podaci");
  await vrati(zipSync({ ...z, "ured.sqlite": readFileSync(put) }), podaci);
  ured = new SqliteUred(podaci);
  await sveSeCita(ured);
  expect(zapisano()).not.toMatch(/TAJNA/);
}, 60_000);

test("bez datoteke s ključem Aldo radi, vidi što je postavljeno i prima nove podatke, a s njom se sve vrati", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  await napuni();
  await ured.zatvori();
  renameSync(`${podaci}.kljuc`, join(mapa, "sa-strane"));
  ured = new SqliteUred(podaci);
  expect(console.warn).toHaveBeenCalledWith(expect.stringMatching(/ne mogu pročitati: 6\./));
  const c = (await ured.certifikat(tvrtka))!, p = (await ured.posrednik(tvrtka))!;
  expect([c.vlasnik, p.vrsta]).toEqual(["Čvor", "mer"]);
  expect(() => c.kljuc).toThrow("nedostaje datoteka s ključem");
  expect(() => p.pristup).toThrow("nedostaje datoteka s ključem");
  expect([await ured.model(), (await ured.posta()).postavke]).toEqual([null, null]);
  expect((await ured.zaPrijavu("sef"))!.dvokorak).toEqual({ tajna: null });
  await ured.zatvori();
  renameSync(join(mapa, "sa-strane"), `${podaci}.kljuc`);
  ured = new SqliteUred(podaci);
  await sveSeCita(ured);
  await ured.zatvori();
  rmSync(`${podaci}.kljuc`);
  ured = new SqliteUred(podaci);
  await ured.spremiCertifikat(tvrtka, CERTIFIKAT);
  expect(await ured.certifikat(tvrtka)).toEqual(CERTIFIKAT);
});
