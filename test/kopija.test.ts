import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Decrypter } from "age-encryption";
import { unzipSync } from "fflate";
import type { Hono } from "hono";
import readXlsx from "read-excel-file/node";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { aplikacija } from "../src/server/aplikacija.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import { napraviZip } from "../src/zip.ts";
import { naPostgresu } from "./postgres.ts";

const LOZINKA = "duga lozinka za probu", ZA_KOPIJU = "sedam plavih čamaca", tekst = (b: Uint8Array | undefined) => new TextDecoder().decode(b);
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
let mapa: string, podaci: string, ured: SqliteUred, app: Hono, sef: string, tvrtka: string;

const zovi = async (put: string, tijelo?: unknown, cookie = sef) => {
  const r = await app.request(`http://aldo.test/api/v1${put}`, { method: tijelo ? "POST" : "GET", headers: { cookie, ...(tijelo ? { "content-type": "application/json" } : {}) }, body: tijelo ? JSON.stringify(tijelo) : undefined });
  return { status: r.status, json: (await r.json()) as any, kolacic: (r.headers.get("set-cookie") ?? "").split(";")[0]! };
};
const preuzmi = (zeton: string, cookie = sef) => app.request(`http://aldo.test/api/v1/preuzimanja/${zeton}`, { headers: { cookie } });
const raspakiraj = async (zeton: string) => {
  const r = await preuzmi(zeton), b = new Uint8Array(await r.arrayBuffer());
  expect([r.status, Number(r.headers.get("content-length"))]).toEqual([200, b.length]);
  if (!r.headers.get("content-disposition")!.endsWith(".age")) return unzipSync(b);
  const d = new Decrypter();
  d.addPassphrase(ZA_KOPIJU);
  return unzipSync(await d.decrypt(b));
};
const zapisi = (z: Record<string, Uint8Array>, cilj: string) => { for (const [n, b] of Object.entries(z)) { mkdirSync(dirname(join(cilj, n)), { recursive: true }); writeFileSync(join(cilj, n), b); } };

beforeEach(async () => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-kopija-"));
  podaci = join(mapa, "podaci");
  for (const v of ["TMPDIR", "TEMP", "TMP"]) vi.stubEnv(v, mapa);
  ured = new SqliteUred(podaci);
  const a = await aplikacija(ured);
  app = a.app;
  sef = (await zovi("/postavljanje", { kod: a.kod, ime: "Šef", korisnickoIme: "sef", lozinka: LOZINKA }, "")).kolacic;
  tvrtka = (await zovi("/tvrtke", { naziv: "Čvor & sinovi d.o.o.", oib: "12345678903", proba: true })).json.id;
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await ured.zatvori();
  rmSync(mapa, { recursive: true });
});
const knjige = async () => ured.knjige((await zovi("/sjednica")).json.korisnik.id, tvrtka);
const ja = async () => (await zovi("/sjednica")).json.korisnik.id as string;

test("iz sigurnosne kopije vraća se cijeli ured, a kopija nastaje dok Aldo radi", async () => {
  await (await knjige()).dodajDokument("Račun za struju.pdf", Buffer.from("%PDF-1.4 izvornik"), await ja(), "pdf");
  mkdirSync(join(podaci, "arhiva/stari"), { recursive: true });
  writeFileSync(join(podaci, "arhiva/stari/knjige.sqlite"), "arhivirano");
  expect((await zovi("/kopija")).json).toEqual({ mapa: join(mapa, "backup"), zadnja: null });

  const { status, json } = await zovi("/kopija", { mojaLozinka: LOZINKA, lozinka: ZA_KOPIJU });
  expect(status).toBe(200);
  expect(json).toMatchObject({ naziv: expect.stringMatching(/^aldo-kopija-\d{4}-\d\d-\d\d-\d{4}\.zip\.age$/), upozorenja: [], minuta: 10 });
  expect(readdirSync(join(mapa, "backup"))).toEqual([json.naziv]);
  expect((await zovi("/kopija")).json.zadnja).toEqual({ kada: expect.any(String), velicina: json.velicina });
  if (process.platform !== "win32") expect(statSync(json.put).mode & 0o777).toBe(0o600);

  const svi = (u: string) => readdirSync(u, { recursive: true, withFileTypes: true }).filter((d) => d.isFile() && !/-(wal|shm)$/.test(d.name)).map((d) => join(d.parentPath, d.name).slice(u.length + 1).replaceAll("\\", "/")).sort();
  const z = await raspakiraj(json.zeton), vraceno = join(mapa, "vraceno");
  zapisi(z, vraceno);
  const baze = naPostgresu ? ["ured.sqlite", `tvrtke/${readdirSync(join(podaci, "tvrtke"))[0]}/knjige.sqlite`] : [];
  expect(svi(vraceno)).toEqual(["KAKO-VRATITI.txt", ...svi(podaci), ...baze].sort());
  const prije = await (await knjige()).dnevnik({ od: "0000-01-01", do: "9999-12-31" });
  expect(prije.length).toBeGreaterThan(10);

  const drugi = new SqliteUred(vraceno);
  try {
    const b = await aplikacija(drugi);
    expect(b.kod).toBeNull();
    const prijava = await b.app.request("http://aldo.test/api/v1/prijava", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ korisnickoIme: "sef", lozinka: LOZINKA }) });
    expect(prijava.status).toBe(200);
    const k = await drugi.knjige(await ja(), tvrtka);
    expect(await k.provjeri()).toEqual([]);
    expect(await k.dnevnik({ od: "0000-01-01", do: "9999-12-31" })).toEqual(prije);
    expect(tekst((await k.dokument((await k.dokumenti()).find((d) => d.naziv === "Račun za struju.pdf")!.id))!.sadrzaj)).toBe("%PDF-1.4 izvornik");
  } finally { await drugi.zatvori(); }
});

test.skipIf(naPostgresu)("klijent čije se knjige ne mogu otvoriti ne zaustavlja kopiju, nego se to javi", async () => {
  const druga = (await zovi("/tvrtke", { naziv: "Druga" })).json.id as string;
  await ured.zatvori();
  const u = readdirSync(join(podaci, "tvrtke")).find((t) => t.endsWith(druga.slice(0, 8)))!;
  for (const s of ["-wal", "-shm"]) rmSync(join(podaci, "tvrtke", u, `knjige.sqlite${s}`), { force: true });
  writeFileSync(join(podaci, "tvrtke", u, "knjige.sqlite"), "ovo nije baza");
  ured = new SqliteUred(podaci);
  app = (await aplikacija(ured)).app;
  const { json } = await zovi("/kopija", { mojaLozinka: LOZINKA, lozinka: ZA_KOPIJU });
  expect(json.upozorenja).toEqual(["Knjige klijenta Druga ne mogu se otvoriti. Datoteke su kopirane takve kakve jesu."]);
  expect(tekst((await raspakiraj(json.zeton))[`tvrtke/${u}/knjige.sqlite`])).toBe("ovo nije baza");
});

test.skipIf(naPostgresu)("oštećena baza ipak se kopira, uz upozorenje", async () => {
  await ured.zatvori();
  const u = join(podaci, "tvrtke", readdirSync(join(podaci, "tvrtke"))[0]!, "knjige.sqlite"), b = readFileSync(u);
  b.fill(0xff, b.length - 4096);
  writeFileSync(u, b);
  ured = new SqliteUred(podaci);
  app = (await aplikacija(ured)).app;
  const { json } = await zovi("/kopija", { mojaLozinka: LOZINKA, lozinka: ZA_KOPIJU });
  expect(json.upozorenja).toEqual(["Baza je oštećena, a kopirana je takva kakva jest: Čvor & sinovi d.o.o."]);
  expect(readdirSync(join(mapa, "backup"))).toEqual([json.naziv]);
});

test("dvije kopije odjednom ne mogu, a jedna za drugom ne prepisuju se", async () => {
  const [a, b] = await Promise.allSettled([ured.napraviKopiju(ZA_KOPIJU), ured.napraviKopiju(ZA_KOPIJU)]);
  expect([a.status, (b as PromiseRejectedResult).reason.message]).toEqual(["fulfilled", "Sigurnosna kopija već se izrađuje. Pričekajte da završi."]);
  await ured.napraviKopiju(ZA_KOPIJU);
  expect(readdirSync(join(mapa, "backup"))).toHaveLength(2);
});

test("izvoz: Excel, tablice i dokumenti, bez razgovora i bez ključeva", async () => {
  const k = await knjige(), osoba = await ja();
  await k.dodajPartnera({ naziv: '=HYPERLINK("http://zlo")', oib: "01234567896" });
  await k.dodajDokument("Ugovor.pdf", Buffer.from("prvi"), osoba);
  await k.dodajDokument("ugovor.pdf", Buffer.from("drugi"), osoba);
  await k.dodajDokument("../../van.txt", Buffer.from("treći"), osoba);
  await k.dodajPoruku(undefined, osoba, { tko: "osoba", tekst: "osobno pitanje", dokumenti: [], podrucja: [] } as any);
  const { status, json } = await zovi(`/tvrtke/${tvrtka}/izvoz`, { mojaLozinka: LOZINKA });
  expect(status).toBe(200);
  expect(json.naziv).toMatch(/^aldo-izvoz-Čvor-sinovi-d-o-o-\d{4}-\d\d-\d\d\.zip$/);
  const z = await raspakiraj(json.zeton);

  expect(Object.keys(z).map((n) => n.toLowerCase())).toEqual(expect.arrayContaining(["dokumenti/ugovor.pdf", "dokumenti/ugovor (2).pdf", "dokumenti/_.._van.txt"]));
  expect(Object.keys(z).filter((n) => n.split("/").includes("..") || n.startsWith("/"))).toEqual([]);
  expect(Object.values(z).some((b) => tekst(b).includes("osobno pitanje"))).toBe(false);
  expect(Object.keys(z).filter((n) => /razgovor|certifikat|posrednik|model/.test(n))).toEqual([]);
  expect(tekst(z["PROCITAJ-ME.txt"])).toContain("Klijent: Čvor & sinovi d.o.o.");
  const stavke = JSON.parse(tekst(z["tablice/stavka.json"])), dnevnik = await k.dnevnik({ od: "0000-01-01", do: "9999-12-31" });
  expect(stavke).toHaveLength(dnevnik.length);

  const listovi = await readXlsx(Buffer.from(z["pregled.xlsx"]!)), list = (n: string) => listovi.find((l) => l.sheet === n)!.data;
  expect(listovi.map((l) => l.sheet)).toEqual(["Glavna knjiga", "Kontni plan", "Partneri", "Računi", "Dokumenti"]);
  const gk = list("Glavna knjiga"), stupac = (n: string) => gk[0]!.indexOf(n);
  expect(gk).toHaveLength(dnevnik.length + 1);
  expect(gk[1]![stupac("Datum knjiženja")]).toEqual(new Date(`${dnevnik[0]!.datum}T00:00:00Z`));
  expect(gk[1]![stupac("Konto")]).toBe(dnevnik[0]!.konto);
  const zbroj = (n: string) => Math.round(gk.slice(1).reduce((a, r) => a + Number(r[stupac(n)] ?? 0) * 100, 0));
  expect([zbroj("Duguje"), zbroj("Potražuje")]).toEqual(["duguje", "potrazuje"].map((n) => dnevnik.reduce((a, r) => a + r[n as "duguje"], 0)));
  expect(list("Partneri").find((r) => r[1] === "01234567896")![0]).toBe('=HYPERLINK("http://zlo")');
});

test("dokument kojeg nema na disku ne zaustavlja izvoz", async () => {
  await (await knjige()).dodajDokument("Nestao.pdf", Buffer.from("nestao"), await ja());
  const dok = join(podaci, "tvrtke", readdirSync(join(podaci, "tvrtke"))[0]!, "dokumenti");
  rmSync(join(dok, readdirSync(dok).find((f) => f.endsWith("Nestao.pdf"))!));
  const { json } = await zovi(`/tvrtke/${tvrtka}/izvoz`, { mojaLozinka: LOZINKA });
  expect(json.manjkaju).toEqual(["Nestao.pdf"]);
  expect(tekst((await raspakiraj(json.zeton))["PROCITAJ-ME.txt"])).toContain("- Nestao.pdf");
});

test("zaostali izvoz briše se pri sljedećem", async () => {
  const stari = join(mapa, "aldo-izvoz-stari");
  mkdirSync(stari);
  utimesSync(stari, new Date(0), new Date(0));
  await zovi(`/tvrtke/${tvrtka}/izvoz`, { mojaLozinka: LOZINKA });
  expect(readdirSync(mapa).filter((f) => f.startsWith("aldo-izvoz-"))).toEqual([expect.not.stringMatching("stari")]);
});

test("klijent bez knjiga izvozi se bez Excela", async () => {
  const { id } = (await zovi("/tvrtke", { naziv: "Ana Anić", vrsta: "pojedinac" })).json;
  const z = await raspakiraj((await zovi(`/tvrtke/${id}/izvoz`, { mojaLozinka: LOZINKA })).json.zeton);
  expect(Object.keys(z)).not.toContain("pregled.xlsx");
  expect(tekst(z["PROCITAJ-ME.txt"])).toContain("Vrsta: Pojedinac");
});

test("kopiju i izvoz radi samo administrator, uz lozinku, i to ostaje u povijesti", async () => {
  const { json: ana } = await zovi("/korisnici", { ime: "Ana", korisnickoIme: "ana", lozinka: LOZINKA, mojaLozinka: LOZINKA });
  await zovi(`/korisnici/${ana.id}/pristup`, { tvrtkaId: tvrtka, razina: "knjizi" });
  const anin = (await zovi("/prijava", { korisnickoIme: "ana", lozinka: LOZINKA }, "")).kolacic;
  for (const p of ["/kopija", `/tvrtke/${tvrtka}/izvoz`]) {
    expect((await zovi(p, { mojaLozinka: LOZINKA, lozinka: ZA_KOPIJU }, anin)).status).toBe(403);
    expect((await zovi(p, { mojaLozinka: "kriva", lozinka: ZA_KOPIJU })).json.poruka).toBe("Lozinka nije ispravna");
  }
  expect((await zovi("/kopija", undefined, anin)).status).toBe(403);
  expect(existsSync(join(mapa, "backup"))).toBe(false);

  const { json } = await zovi("/kopija", { mojaLozinka: LOZINKA, lozinka: ZA_KOPIJU });
  expect((await preuzmi(json.zeton, anin)).status).toBe(404);
  expect((await preuzmi(json.zeton, "")).status).toBe(401);
  expect((await preuzmi("izmisljen")).status).toBe(404);
  await zovi(`/tvrtke/${tvrtka}/izvoz`, { mojaLozinka: LOZINKA });
  expect((await zovi("/povijest")).json.zapisi.slice(0, 2).map((x: any) => [x.opis, x.ime, x.tvrtkaId])).toEqual([["Izvoz podataka klijenta", "Šef", tvrtka], ["Izrada sigurnosne kopije", "Šef", null]]);
  await zovi(`/korisnici/${await ja()}/pristup`, { tvrtkaId: tvrtka, razina: "nema" });
  expect((await zovi(`/tvrtke/${tvrtka}/izvoz`, { mojaLozinka: LOZINKA })).status).toBe(403);
});

test("nedovršena datoteka ne ostaje na disku", async () => {
  const put = join(mapa, "x.zip");
  await expect(napraviZip(put, async (z) => { await z.dodaj("a.txt", ["a"]); throw new Error("prekid"); })).rejects.toThrow("prekid");
  await expect(napraviZip(put, (z) => z.dodaj("a.txt", (function* () { yield "a"; throw new Error("čitanje"); })()))).rejects.toThrow("čitanje");
  expect(readdirSync(mapa).filter((f) => f.startsWith("x.zip"))).toEqual([]);
});

test("ZIP s više od 65.535 datoteka čita se iz ZIP64 zapisa", async () => {
  const put = join(mapa, "puno.zip"), n = 65_600;
  await napraviZip(put, async (z) => { for (let i = 0; i < n; i++) await z.dodaj(`${i}.pdf`, ["x"]); });
  let popis: string;
  try { popis = execFileSync("unzip", ["-l", put], { encoding: "utf8", maxBuffer: 1 << 26 }); } catch (e) { if ((e as NodeJS.ErrnoException).code === "ENOENT") return; throw e; }
  expect(popis).toMatch(new RegExp(`${n} files`));
}, 60_000);
