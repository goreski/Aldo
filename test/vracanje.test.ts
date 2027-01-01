import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { Decrypter } from "age-encryption";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { aplikacija } from "../src/server/aplikacija.ts";
import { otvoriBazu, provjeriUred } from "../src/sqlite/baza.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import { pripremiVracanje, zamijeniPodatke } from "../src/vracanje.ts";
import { napraviZip } from "../src/zip.ts";
import { naPostgresu } from "./postgres.ts";

const LOZINKA = "sedam plavih čamaca";
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
let mapa: string, novi: string, zip: string, sef: string, tvrtka: string;
const kopija = () => Readable.from([readFileSync(zip)]);

beforeEach(async () => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-vracanje-"));
  novi = join(mapa, "novi/podaci");
  const stari = new SqliteUred(join(mapa, "stari/podaci"));
  sef = await stari.dodajKorisnika("Šef", "osoba", { korisnickoIme: "sef", lozinka: "x", administrator: true });
  tvrtka = await stari.dodajTvrtku({ naziv: "Čvor d.o.o." });
  await stari.dajPristup(sef, tvrtka);
  await (await stari.knjige(sef, tvrtka)).dodajDokument("Račun.pdf", Buffer.from("%PDF-1.4 izvornik"), sef, "pdf");
  zip = (await stari.napraviKopiju(LOZINKA)).put;
  await stari.zatvori();
});
afterEach(() => rmSync(mapa, { recursive: true, force: true }));

test("kopija se vraća u novi Aldo sa svim klijentima i dokumentima", async () => {
  await new SqliteUred(novi).zatvori();
  const { mapa: pripremljeno, nalaz } = await pripremiVracanje(novi, kopija(), provjeriUred, LOZINKA);
  expect(nalaz).toEqual([]);
  zamijeniPodatke(novi, pripremljeno);
  expect(readdirSync(novi).sort()).toEqual(["tvrtke", "ured.sqlite"]);
  const ured = new SqliteUred(novi), k = await ured.knjige(sef, tvrtka);
  expect((await ured.korisnici()).map((x) => x.ime)).toEqual(["Šef"]);
  expect(Buffer.from((await k.dokument((await k.dokumenti())[0]!.id))!.sadrzaj).toString()).toBe("%PDF-1.4 izvornik");
  await ured.zatvori();
});

test("postojeći klijenti ostaju sa strane, a ne brišu se", async () => {
  const drugi = new SqliteUred(novi);
  await drugi.dodajKorisnika("Netko", "osoba", { korisnickoIme: "netko", lozinka: "x", administrator: true });
  await drugi.dodajTvrtku({ naziv: "Ranija" });
  await drugi.zatvori();
  zamijeniPodatke(novi, (await pripremiVracanje(novi, kopija(), provjeriUred, LOZINKA)).mapa);
  const stari = readdirSync(novi).find((d) => d.startsWith("prije-vracanja-"))!;
  expect(readdirSync(join(novi, stari)).sort()).toEqual(naPostgresu ? ["tvrtke"] : ["tvrtke", "ured.sqlite"]);
  expect(readdirSync(join(novi, stari, "tvrtke"))[0]).toMatch(/^ranija-/);
});

test("neispravna kopija ne ostavlja ništa za sobom", async () => {
  const d = new Decrypter();
  d.addPassphrase(LOZINKA);
  const sadrzaj = Buffer.from(await d.decrypt(readFileSync(zip))), ostecen = Buffer.from(sadrzaj), zlo = join(mapa, "zlo.zip"), prazan = join(mapa, "prazan.zip");
  ostecen[Math.floor(sadrzaj.length / 3)]! ^= 0xff;
  await napraviZip(zlo, async (z) => { await z.dodaj("ured.sqlite", ["x"]); await z.dodaj("tvrtke/../../bijeg.txt", ["x"]); });
  otvoriBazu(join(mapa, "prazna.sqlite"), "ured").close();
  await napraviZip(prazan, (z) => z.dodajDatoteku("ured.sqlite", join(mapa, "prazna.sqlite")));
  for (const [b, poruka] of [[Buffer.from("nije zip, nego nešto treće"), /nije sigurnosna kopija/], [sadrzaj.subarray(0, sadrzaj.length / 2), /oštećena ili nije cijela/], [ostecen, /oštećena ili nije cijela/], [readFileSync(zlo), /nije sigurnosna kopija/], [readFileSync(prazan), /nema administratora/]] as const)
    await expect(pripremiVracanje(novi, Readable.from([b]), provjeriUred, LOZINKA)).rejects.toThrow(poruka);
  expect(readdirSync(novi)).toEqual([]);
  expect(existsSync(join(mapa, "bijeg.txt"))).toBe(false);
});

test("klijent s neispravnim knjigama se javlja, a ostali se vraćaju", async () => {
  const { mapa: m } = await pripremiVracanje(novi, kopija(), provjeriUred, LOZINKA);
  const put = join(m, "tvrtke", readdirSync(join(m, "tvrtke"))[0]!, "knjige.sqlite");
  writeFileSync(put, "ovo nije baza");
  expect(provjeriUred(m)).toEqual(["Čvor d.o.o."]);
});

test("vraća samo tko ima kod za prvo postavljanje, i samo dok nema administratora", async () => {
  mkdirSync(novi, { recursive: true });
  const ured = new SqliteUred(novi), primljeno: string[] = [];
  let pada = true;
  const { app, kod } = await aplikacija(ured, { vrati: async (k) => { for await (const b of k) primljeno.push(Buffer.from(b).toString()); if (pada) throw new Error("disk"); return []; } });
  const zovi = (x: string) => app.request("http://aldo.test/api/v1/postavljanje/kopija", { method: "POST", headers: { "content-type": "application/octet-stream", "x-aldo-kod": x }, body: "zip" });
  expect([(await zovi("krivi")).status, primljeno]).toEqual([403, []]);
  expect((await zovi(kod!)).status).toBe(500);
  pada = false;
  expect(await (await zovi(kod!)).json()).toEqual({ neispravni: [] });
  expect((await zovi(kod!)).status).toBe(403);
  await ured.zatvori();
});
