import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serve } from "@hono/node-server";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { aplikacija } from "../src/server/aplikacija.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import { prepoznajProgram } from "../src/uvoz/programi/index.ts";
import { procitajTablice } from "../src/uvoz/programi/predlozi.ts";

const LOZINKA = "duga lozinka za probu";
const GLAVNA = `Glavna knjiga;;;;;;;
Datum;Nalog;Konto;Duguje;Potražuje;Opis;Partner;Broj računa
10.01.2025;1;1200;1.000,00;;Račun;Kupac d.o.o.;7-1-1
10.01.2025;1;7500;;1.000,00;Račun;;
15.02.2025;2;1000;400,00;;Uplata;;
15.02.2025;2;1200;;400,00;Uplata;Kupac d.o.o.;7-1-1
;;;1.400,00;1.400,00;Ukupno;;
`;
const BILANCA = `Bruto bilanca od 01.01.2025. do 31.12.2025.;;;;;;;
Konto;Naziv konta;Duguje;Potražuje;Duguje;Potražuje;Duguje;Potražuje
1;Razred 1;0,00;0,00;1.400,00;400,00;1.000,00;0,00
10;Novac;0,00;0,00;400,00;0,00;400,00;0,00
1000;Žiro račun;0,00;0,00;400,00;0,00;400,00;0,00
12;Potraživanja;0,00;0,00;1.000,00;400,00;600,00;0,00
1200;Kupci;0,00;0,00;1.000,00;400,00;600,00;0,00
7;Prihodi;0,00;0,00;0,00;1.000,00;0,00;1.000,00
7500;Prihodi od usluga;0,00;0,00;0,00;1.000,00;0,00;1.000,00
Ukupno;;0,00;0,00;1.400,00;1.400,00;1.000,00;1.000,00
`;

describe("prepoznavanje", () => {
  const IPOS = ["DATA/SKUPNE/konta.nx1", "DATA/SKUPNE/partneri.nx1", "DATA/SKUPNE/korisnici.nx1", "DATA/partner5/godina2024/dnegk.nx1", "DATA/partner5/godina2024/lozinke.nx1", "DATA/partner7/godina2025/dnegk.nx1", "DATA/citaj.txt"];

  test("iz iPOS-a traži samo tablice odabrane tvrtke, a popis korisnika nikad", () => {
    const izvori = (tvrtka?: string) => prepoznajProgram(IPOS, tvrtka).datoteke.map((d) => d.izvor);
    expect(prepoznajProgram(IPOS)).toMatchObject({ program: "ipos", tvrtke: ["partner5", "partner7"] });
    expect(izvori()).toEqual(["DATA/SKUPNE/konta.nx1", "DATA/SKUPNE/partneri.nx1"]);
    expect(izvori("partner5")).toEqual([...izvori(), "DATA/partner5/godina2024/dnegk.nx1"]);
    expect(() => prepoznajProgram([...IPOS, ...IPOS.map((p) => `kopija/${p}`)])).toThrow(/više kopija/);
  });

  test("sve ostalo su tablice, a ono što nije ni jedno ni drugo odbija", () => {
    expect(prepoznajProgram(["izvoz/bilanca.xlsx", "izvoz/slika.png", "izvoz/~$bilanca.xlsx"])).toMatchObject({ program: "tablice", datoteke: [{ izvor: "izvoz/bilanca.xlsx", cilj: "bilanca.xlsx" }] });
    expect(() => prepoznajProgram(["slika.png"])).toThrow(/nema podataka/);
    expect(() => prepoznajProgram(["a/bilanca.csv", "b/Bilanca.csv"])).toThrow(/Više datoteka/);
  });

  test("u tablicama sam nalazi vrstu, stupce, oblik datuma i dan bilance", async () => {
    const mapa = mkdtempSync(join(tmpdir(), "aldo-"));
    try {
      const t = { "glavna.csv": GLAVNA, "bilanca.csv": BILANCA, "konta.csv": "Konto,Naziv\n1000,Bank\n1200,Kupci\n", "partneri.csv": "Šifra;Naziv;OIB;Mjesto\n1;Kupac;12345678903;Zagreb\n", "ostalo.csv": "a;b\n1;2\n", "bezdatuma.csv": "Kada;Nalog;Konto;Duguje;Potražuje\n1.1.2025;1;1000;1,00;0,00\n", "strani.csv": "Date;Datum;Konto;Iznos;Strana\nx;2025-01-31;1000;12.50;D\n" };
      for (const [f, s] of Object.entries(t)) writeFileSync(join(mapa, f), s);
      const r = Object.fromEntries((await procitajTablice(mapa)).map((x) => [x.opis.datoteka, x.opis]));
      expect(r["glavna.csv"]).toMatchObject({ vrsta: "temeljnice", zaglavlje: 2, oblikDatuma: "DD.MM.GGGG", decimalniZnak: ",", stupci: { datum: "A", izvorniBroj: "B", konto: "C", duguje: "D", potrazuje: "E", opis: "F", partner: "G", veza: "H" } });
      expect(r["bilanca.csv"]).toMatchObject({ vrsta: "salda", zaglavlje: 2, naDan: "2025-12-31", stupci: { konto: "A", naziv: "B", duguje: "G", potrazuje: "H" } });
      expect(r["konta.csv"]).toMatchObject({ vrsta: "konta" });
      expect(r["partneri.csv"]).toMatchObject({ vrsta: "partneri", stupci: { oznaka: "A", naziv: "B", oib: "C", mjesto: "D" } });
      expect(r["bezdatuma.csv"]).toMatchObject({ vrsta: "temeljnice", stupci: { konto: "C" } });
      expect(r["ostalo.csv"]).toMatchObject({ vrsta: null });
      expect(r["strani.csv"]).toMatchObject({ vrsta: "temeljnice", oblikDatuma: "GGGG-MM-DD", decimalniZnak: ".", stupci: { iznos: "D", strana: "E" } });
    } finally { rmSync(mapa, { recursive: true }); }
  });
});

describe("prijenos s ekrana", () => {
  let mapa: string, ured: SqliteUred, server: ReturnType<typeof serve>, url: string, sef: string, pruzatelj: Server | null, stare: string[];
  const kopije = () => readdirSync(tmpdir()).filter((f) => f.startsWith("aldo-prijenos-") && !stare.includes(f));
  const zovi = async (put: string, tijelo?: object, kolacic = sef) => {
    const r = await fetch(`${url}/api/v1${put}`, { method: tijelo ? "POST" : "GET", headers: { cookie: kolacic ?? "", ...(tijelo && { "content-type": "application/json" }) }, body: tijelo && JSON.stringify(tijelo) });
    return { status: r.status, json: (await r.json()) as any, kolacic: (r.headers.get("set-cookie") ?? "").split(";")[0]! };
  };
  const salji = (id: string, n: number, body: string, kolacic = sef) => fetch(`${url}/api/v1/uvoz/${id}/datoteka?n=${n}`, { method: "POST", headers: { cookie: kolacic, "content-type": "application/octet-stream" }, body });
  const pregled = async (datoteke: Record<string, string>, u: object = {}) => {
    const popis = Object.entries(datoteke), p = (await zovi("/uvoz", { datoteke: popis.map(([put, s]) => ({ put, velicina: Buffer.byteLength(s) })) })).json;
    for (const n of p.salji) expect((await salji(p.id, n, popis[n]![1])).status).toBe(200);
    return (await zovi(`/uvoz/${p.id}/pregled`, u)).json;
  };
  const kraj = async () => { for (;;) { const s = (await zovi("/uvoz")).json; if (s.tijek === null) return s; await new Promise((da) => setTimeout(da, 20)); } };
  const klijenti = async () => (await ured.sveTvrtke()).map((t) => t.naziv);

  beforeEach(async () => {
    stare = [];
    stare = kopije();
    pruzatelj = null;
    mapa = mkdtempSync(join(tmpdir(), "aldo-"));
    ured = new SqliteUred(mapa);
    const a = await aplikacija(ured, {});
    server = serve({ fetch: a.app.fetch, port: 0, hostname: "127.0.0.1" });
    await new Promise((da) => server.once("listening", da));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    sef = (await zovi("/postavljanje", { kod: a.kod, ime: "Šef", korisnickoIme: "sef", lozinka: LOZINKA }, "")).kolacic;
  });
  afterEach(async () => {
    const s = (await zovi("/uvoz")).json;
    if (s) await zovi(`/uvoz/${s.id}/odustani`, {});
    server.close();
    pruzatelj?.close();
    await ured.zatvori();
    rmSync(mapa, { recursive: true });
  });

  test("dvije tablice dovoljne su za novog klijenta, a kopije se brišu", async () => {
    const p = await pregled({ "izvoz/glavna.csv": GLAVNA, "izvoz/bilanca.csv": BILANCA });
    expect(p).toMatchObject({ program: "tablice", greska: null, salji: [], sazetak: { od: "2025-01-10", do: "2025-02-15", temeljnica: 2, konta: 3, partnera: 1, provjera: ["2025-12-31"] } });
    expect(kopije()).toHaveLength(1);
    await zovi(`/uvoz/${p.id}/pokreni`, { naziv: "Prenesena d.o.o.", oib: "12345678903", program: "Stari program" });
    const { ishod, greska } = await kraj();
    expect([greska, Object.keys(ishod)]).toEqual([null, ["tvrtkaId"]]);
    expect(await klijenti()).toEqual(["Prenesena d.o.o."]);
    expect(kopije()).toEqual([]);
    const konta = (await zovi(`/tvrtke/${ishod.tvrtkaId}/konta`)).json;
    expect(JSON.stringify(konta)).toContain("Prihodi od usluga");
    expect((await zovi(`/uvoz/${p.id}/pregled`, {})).status).toBe(422);
    expect((await zovi("/povijest")).json.zapisi.some((z: any) => z.radnja === "uvoz_pokreni")).toBe(true);
  });

  test("kad se salda razlikuju pokazuje gdje i ne ostavlja ništa", async () => {
    const p = await pregled({ "glavna.csv": GLAVNA, "bilanca.csv": BILANCA.replace("1200;Kupci;0,00;0,00;1.000,00;400,00;600,00", "1200;Kupci;0,00;0,00;1.000,00;400,00;601,00") });
    await zovi(`/uvoz/${p.id}/pokreni`, { naziv: "Prenesena d.o.o." });
    expect((await kraj()).ishod).toEqual({ razlike: ["Konto 1200 na dan 31.12.2025: saldo u starom programu je 601,00, a u prenesenim knjigama 600,00"], ukupno: 1 });
    expect(await klijenti()).toEqual([]);
  });

  test("bez bruto bilance ili s neispravnim retkom kaže što treba i ne da prenijeti", async () => {
    const bez = await pregled({ "glavna.csv": GLAVNA });
    expect([bez.greska, bez.sazetak]).toEqual([expect.stringMatching(/bruto bilancu/), null]);
    expect((await zovi(`/uvoz/${bez.id}/pokreni`, { naziv: "Prenesena" })).status).toBe(422);
    const kriv = await pregled({ "glavna.csv": GLAVNA.replace("15.02.2025;2;1000", "31.02.2025;2;1000"), "bilanca.csv": BILANCA });
    expect(kriv.greska).toMatch(/glavna\.csv, redak 5: Datum „31\.02\.2025”/);
  });

  test("osoba može sama odabrati vrstu i stupce", async () => {
    const p = await pregled({ "glavna.csv": GLAVNA.replace("Datum;Nalog;Konto", "Kada;Nalog;Gdje"), "bilanca.csv": BILANCA });
    const g = p.tablice.find((t: any) => t.opis.datoteka === "glavna.csv").opis;
    expect([g.vrsta, p.sazetak]).toEqual([null, null]);
    const opisi = p.tablice.map((t: any) => (t.opis === g ? { ...g, vrsta: "temeljnice", stupci: { datum: "A", izvorniBroj: "B", konto: "C", duguje: "D", potrazuje: "E" } } : t.opis));
    expect((await zovi(`/uvoz/${p.id}/pregled`, { tablice: opisi })).json).toMatchObject({ greska: null, sazetak: { temeljnica: 2, partnera: 0 } });
  });

  test("model prepoznaje stupce iz početka tablice, a iznose i dalje čita Aldo", async () => {
    let poslano = "";
    pruzatelj = createServer(async (q, r) => {
      let t = "";
      for await (const d of q) t += d;
      const m = JSON.parse(t).messages, proba = m[0].content === "Odgovorite samo: da";
      if (!proba) poslano = JSON.stringify(m);
      const content = proba ? "da" : `Evo:\n${JSON.stringify([{ datoteka: "glavna.csv", list: opis.list, vrsta: "temeljnice", zaglavlje: opis.zaglavlje || 2, stupci: { datum: "A", izvorniBroj: "B", konto: "C", duguje: "D", potrazuje: "E", izmisljeno: "F" }, naDan: null }])}`;
      r.writeHead(200, { "content-type": "text/event-stream" });
      r.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content }, finish_reason: "stop" }] })}\n\ndata: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 100, completion_tokens: 50 } })}\n\n`);
      r.end("data: [DONE]\n\n");
    });
    await new Promise<void>((da) => pruzatelj!.listen(0, "127.0.0.1", da));
    const redci = Array.from({ length: 20 }, (_, i) => `20.03.2025;${i + 3};1000;1,00;;Tajna ${i};;\n20.03.2025;${i + 3};1000;;1,00;Tajna ${i};;\n`).join("");
    const p = await pregled({ "glavna.csv": GLAVNA.replace("Datum;Nalog;Konto", "Kada;Nalog;Gdje").replace(";;;1.400", `${redci};;;1.400`), "bilanca.csv": BILANCA }), opis = p.tablice.find((t: any) => t.opis.datoteka === "glavna.csv").opis;
    expect(p.model).toBe(false);
    expect((await zovi(`/uvoz/${p.id}/pregled`, { model: true })).status).toBe(403);
    expect((await zovi("/model", { adresa: `http://127.0.0.1:${(pruzatelj.address() as AddressInfo).port}/v1`, model: "mali", kljuc: "k", granica: 1_000_000, tvrtke: [] })).status).toBe(200);
    expect((await zovi(`/uvoz/${p.id}/pregled`, { model: true })).json).toMatchObject({ model: true, greska: null, sazetak: { temeljnica: 22 } });
    expect(poslano).toContain("Tajna 0");
    expect(poslano).not.toContain("Tajna 9");
  });

  test("prima samo tražene datoteke najavljene veličine i samo od administratora", async () => {
    const { json: p } = await zovi("/uvoz", { datoteke: [{ put: "../../zlo.csv", velicina: 3 }, { put: "slika.png", velicina: 3 }, { put: "bilanca.csv", velicina: 3 }] });
    expect(p.salji).toEqual([2]);
    expect((await salji(p.id, 0, "abc")).status).toBe(422);
    expect((await salji(p.id, 1, "abc")).status).toBe(422);
    for (const krivo of ["ab", "abcd"]) expect((await salji(p.id, 2, krivo)).status).toBeGreaterThanOrEqual(400);
    expect((await zovi("/uvoz")).json.salji).toEqual([2]);
    await zovi("/korisnici", { ime: "Ana", korisnickoIme: "ana", lozinka: LOZINKA, mojaLozinka: LOZINKA, administrator: false });
    const ana = (await zovi("/prijava", { korisnickoIme: "ana", lozinka: LOZINKA }, "")).kolacic;
    expect([(await zovi("/uvoz", undefined, ana)).status, (await salji(p.id, 2, "abc", ana)).status]).toEqual([403, 403]);
    expect((await fetch(`${url}/api/v1/uvoz/${p.id}/datoteka?n=2`, { method: "POST", headers: { "content-type": "application/octet-stream" }, body: "abc" })).status).toBe(401);
  });

  test("prijenos prekinut gašenjem ne vidi se nigdje i briše se pri pokretanju", async () => {
    const osoba = (await ured.korisnici())[0]!.id, id = await ured.dodajTvrtku({ naziv: "Pola", uPrijenosu: true });
    await ured.dajPristup(osoba, id);
    expect([await klijenti(), await ured.tvrtke(osoba)]).toEqual([[], []]);
    expect(readdirSync(join(mapa, "tvrtke"))).toHaveLength(1);
    await ured.odbaciPrekinute();
    expect(readdirSync(join(mapa, "tvrtke"))).toHaveLength(0);
  });
});
