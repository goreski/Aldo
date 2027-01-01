import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serve } from "@hono/node-server";
import { createCanvas } from "@napi-rs/canvas";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { aplikacija } from "../src/server/aplikacija.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import { primijeniPravila, pravilaUvoza } from "../src/uvoz/pravila.ts";
import { procitajTablicu } from "../src/uvoz/tablica.ts";

const DNEVNIK = `Dnevnik knjiženja;;;;;;
Nalog;Datum;Konto;Opis;Duguje;Potražuje;Partner
1;02.01.2025.;1000;Uplata osnivača;2.500,00;;
1;02.01.2025.;9000;Uplata osnivača;;2.500,00;
2;15.01.2025.;120-1;Račun 1;1.250,00;;K1
2;15.01.2025.;7510;Račun 1;;1.000,00;
2;15.01.2025.;2400;Račun 1;;250,00;
;;;Ukupno;3.750,00;3.750,00;
`;
const KONTA = "Konto;Naziv\n1000;Žiro račun\n1201;Kupci\n2400;PDV\n7510;Prihodi\n9000;Kapital\n";
const BILANCA = "Konto;Saldo\n1000;2500,00\n120-1;1250,00\n2400;-250,00\n7510;-1000,00\n9000;-2500,00\n";
const b = (t: string) => new TextEncoder().encode(t);

describe("čitanje tablica", () => {
  test("razdjelnik, navodnici i kodne stranice", async () => {
    expect((await procitajTablicu("a.csv", b('a;"b;""c""\nd"\n1;2\n')))[0]!.redovi).toEqual([["a", 'b;"c"\nd'], ["1", "2"]]);
    expect((await procitajTablicu("a.csv", Uint8Array.from([0x8a, 0x3b, 0xe8])))[0]!.redovi).toEqual([["Š", "č"]]);
    expect((await procitajTablicu("a.txt", Uint8Array.from([0x9f, 0x3b, 0xe6]), { kodiranje: "cp852" }))[0]!.redovi).toEqual([["č", "Š"]]);
    await expect(procitajTablicu("a.pdf", b("%PDF-1.7"))).rejects.toThrow("PDF");
  });

  test("DBF: vrste polja, obrisani zapis i oštećena datoteka", async () => {
    const polja = [["KONTO", "C", 6], ["IZNOS", "N", 10], ["DATUM", "D", 8]] as const, zapisi = [" 1000  " + "   1250.50" + "20250102", "*2000  " + "      1.00" + "20250102"];
    const f = new Uint8Array(32 + 32 * 3 + 1 + 25 * 2), d = new DataView(f.buffer);
    d.setUint32(4, 2, true); d.setUint16(8, 129, true); d.setUint16(10, 25, true);
    polja.forEach(([n, v, l], i) => { f.set(b(n), 32 + 32 * i); f[32 + 32 * i + 11] = v.charCodeAt(0); f[32 + 32 * i + 16] = l; });
    f[128] = 0x0d;
    zapisi.forEach((z, i) => f.set(b(z), 129 + 25 * i));
    expect((await procitajTablicu("a.dbf", f))[0]!.redovi).toEqual([["KONTO", "IZNOS", "DATUM"], ["1000", 1250.5, "2025-01-02"]]);
    await expect(procitajTablicu("a.dbf", f.subarray(0, 150))).rejects.toThrow("nije cijela");
  });
});

describe("pravila uvoza", () => {
  const uvezi = async (t: string, p: object) => primijeniPravila(await procitajTablicu("a.csv", b(t)), pravilaUvoza.parse(p), { id: "d" });
  const temelj = {
    vrsta: "temeljnice", zaglavlje: 2, zamijeniKonta: { "120-1": "1201" }, preskoci: [{ stupac: "Nalog", je: "prazno" }],
    stupci: { izvorniBroj: "Nalog", datum: "Datum", konto: "Konto", opis: "Opis", duguje: "Duguje", potrazuje: "Potražuje", partner: "G" },
  };

  test("redci iste temeljnice idu zajedno, a zbroj se preskače", async () => {
    const i = await uvezi(DNEVNIK, temelj);
    expect(i).toMatchObject({ redaka: 6, preskoceno: 1, greske: [] });
    expect(i.prijedlozi[1]).toMatchObject({ izvor: "redci 5 do 7", podaci: { datum: "2025-01-15", izvorniBroj: "2", stavke: [{ konto: "1201", duguje: 125000, partner: "K1" }, { potrazuje: 100000 }, { potrazuje: 25000 }] } });
  });

  test("što se ne može pročitati javlja se po retku, ništa se ne pogađa", async () => {
    const i = await uvezi("D;K;Du;Po\n31.02.2025.;1000;1;\n01.02.2025.;10;1;\n01.02.2025.;1000;1,234;\n01.02.2025.;1000;1.5;\n", { vrsta: "temeljnice", stupci: { datum: "D", konto: "K", duguje: "Du", potrazuje: "Po" } });
    expect(i.greske.map((g) => g.redak)).toEqual([2, 3, 4, 5]);
    await expect(uvezi(DNEVNIK, { ...temelj, stupci: { ...temelj.stupci, datum: "Nema" } })).rejects.toThrow("Nema stupca");
    await expect(uvezi(DNEVNIK, { ...temelj, zaglavlje: 2, stupci: { konto: "Konto" } })).rejects.toThrow("Nedostaje polje datum");
  });
});

describe("agent kroz proširenje za Claude Desktop", () => {
  let mapa: string, ured: SqliteUred, server: ReturnType<typeof serve>, most: ChildProcess, url: string, sef: string, sefId: string, tvrtka: string, tudja: string, kljuc: string;
  const cekaju = new Map<number, (x: any) => void>();
  let id = 0;
  const rpc = (method: string, params: object = {}) => new Promise<any>((da) => {
    cekaju.set(++id, da);
    most.stdin!.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
  });
  const alat = async (name: string, args: object = {}) => {
    const { result } = await rpc("tools/call", { name, arguments: args });
    const t = result.content[0].text;
    return result.isError ? { greska: t as string } : JSON.parse(t);
  };
  const osoba = async (put: string, tijelo?: object) => {
    const r = await fetch(`${url}/api/v1${put}`, { method: tijelo ? "POST" : "GET", headers: { cookie: sef, "content-type": "application/json" }, body: tijelo && JSON.stringify(tijelo) });
    return { status: r.status, json: (await r.json()) as any };
  };

  beforeAll(async () => {
    execFileSync(process.execPath, ["node_modules/vite/bin/vite.js", "build", "src/mcp", "--logLevel", "error"]);
    mapa = mkdtempSync(join(tmpdir(), "aldo-"));
    mkdirSync(join(mapa, "uvoz"));
    for (const [n, t] of [["dnevnik.csv", DNEVNIK], ["konta.csv", KONTA], ["bilanca.csv", BILANCA]] as const) writeFileSync(join(mapa, "uvoz", n), t);
    writeFileSync(join(mapa, "tajna.csv"), "x");
    symlinkSync(join(mapa, "tajna.csv"), join(mapa, "uvoz", "veza.csv"));
    ured = new SqliteUred(join(mapa, "podaci"));
    const a = await aplikacija(ured, { most: "dist-most/index.js" });
    server = serve({ fetch: a.app.fetch, port: 0, hostname: "127.0.0.1" });
    await new Promise((da) => server.once("listening", da));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const p = await fetch(`${url}/api/v1/postavljanje`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kod: a.kod, ime: "Ana", korisnickoIme: "ana", lozinka: "duga lozinka za probu" }) });
    sef = p.headers.get("set-cookie")!.split(";")[0]!;
    sefId = (await osoba("/sjednica")).json.korisnik.id;
    tvrtka = (await osoba("/tvrtke", { naziv: "Primjer d.o.o." })).json.id;
    tudja = (await osoba("/tvrtke", { naziv: "Tajna d.o.o." })).json.id;
    kljuc = (await osoba("/veze", { ime: "Claude", tvrtke: [tvrtka], razina: "predlaze", mojaLozinka: "duga lozinka za probu" })).json.kljuc;
    most = spawn(process.execPath, ["dist-most/index.js", join(mapa, "uvoz"), "${user_config.mape}"], { env: { ...process.env, ALDO_URL: url, ALDO_KLJUC: kljuc }, stdio: ["pipe", "pipe", "inherit"] });
    let ostatak = "";
    most.stdout!.on("data", (d) => {
      const r = (ostatak + d).split("\n");
      ostatak = r.pop()!;
      for (const x of r.filter(Boolean)) { const m = JSON.parse(x); cekaju.get(m.id)?.(m); }
    });
    const { result } = await rpc("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1" } });
    expect(result.instructions).toContain("knjiži samo osoba");
    most.stdin!.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
  }, 30000);
  afterAll(async () => {
    most.kill();
    server.close();
    await ured.zatvori();
    rmSync(mapa, { recursive: true });
  });

  test("prijenos iz drugog programa: od datoteke do odobrenja", async () => {
    const imena = (await rpc("tools/list")).result.tools.map((t: any) => t.name);
    expect(imena).toEqual(expect.arrayContaining(["dokument_posalji", "bruto_bilanca", "paket_uvezi", "paket_predaj"]));
    expect(imena).not.toEqual(expect.arrayContaining(["paket_odobri"]));
    expect(imena).not.toContain("temeljnica_proknjizi");
    expect(await alat("tvrtke_popis")).toMatchObject([{ id: tvrtka, razina: "predlaze" }]);

    const dok: Record<string, string> = {};
    for (const d of (await alat("datoteke_popis")).datoteke) dok[d.putanja.split("/").pop()] = (await alat("dokument_posalji", { tvrtkaId: tvrtka, putanja: d.putanja })).dokumentId;
    const u = { tvrtkaId: tvrtka, paketId: (await alat("paket_otvori", { tvrtkaId: tvrtka, naziv: "Prijenos", program: "Stari" })).paketId };
    expect((await alat("dokument_pregledaj", { tvrtkaId: tvrtka, dokumentId: dok["dnevnik.csv"], od: 2, koliko: 1 })).redovi[0].celije[0]).toBe("Nalog");
    const uvezi = (d: string, pravila: object, proba = false) => alat("paket_uvezi", { ...u, dokumentId: dok[d], pravila, proba });
    await uvezi("konta.csv", { vrsta: "konta", stupci: { broj: "Konto", naziv: "Naziv" } });
    const temeljnice = {
      vrsta: "temeljnice", zaglavlje: 2, preskoci: [{ stupac: "Nalog", je: "prazno" }], zamijeniKonta: { "120-1": "1201" },
      stupci: { izvorniBroj: "Nalog", datum: "Datum", konto: "Konto", opis: "Opis", duguje: "Duguje", potrazuje: "Potražuje", partner: "Partner" },
    };
    expect(await uvezi("dnevnik.csv", temeljnice, true)).toMatchObject({ spremljeno: false, prijedloga: 2, primjeri: [{ podaci: { stavke: [{ duguje: 2500 }, { potrazuje: 2500 }] } }, {}] });
    expect((await uvezi("dnevnik.csv", temeljnice)).paket.pregled.greske).toMatchObject([{ poruka: "Partner K1 ne postoji ni u knjigama ni u paketu" }]);
    await alat("paket_dodaj", { ...u, partneri: [{ oznaka: "K1", naziv: "Kupac d.o.o.", pitanje: "OIB nije u izvozu" }] });
    const p = await uvezi("bilanca.csv", { vrsta: "salda", naDan: "2025-12-31", stupci: { konto: "Konto", saldo: "Saldo" }, zamijeniKonta: { "120-1": "1201" } });
    expect(p.paket.pregled).toMatchObject({ temeljnica: 2, konta: 5, partnera: 1, pitanja: 1, brojGresaka: 0, brojRazlika: 0 });

    const o = `/tvrtke/${tvrtka}/paketi/${u.paketId}`;
    expect((await osoba(`${o}/odobri`, {})).json.kod).toBe("KN009");
    await alat("paket_predaj", u);
    expect((await alat("paket_dodaj", { ...u, konta: [{ broj: "1020", naziv: "Blagajna" }] })).greska).toContain("više nije u pripremi");
    await osoba(`${o}/vrati`, { komentar: "Dodajte blagajnu" });
    expect(await alat("paket_pregledaj", u)).toMatchObject({ stanje: "priprema", komentar: "Dodajte blagajnu" });
    await alat("paket_dodaj", { ...u, konta: [{ broj: "1020", naziv: "Blagajna" }] });
    await alat("paket_predaj", u);
    expect((await osoba(`${o}/odobri`, {})).status).toBe(200);
    expect((await osoba(`${o}/odobri`, {})).status).toBe(422);

    const { temeljnice: t } = await alat("temeljnice_popis", { tvrtkaId: tvrtka, od: "2025-01-01", do: "2025-12-31" });
    expect(t).toMatchObject([{ predlozio: "Claude", odobrio: "Ana", dokument: "dnevnik.csv", izvor: "redci 5 do 7" }, { broj: 1 }]);
    expect((await alat("bruto_bilanca", { tvrtkaId: tvrtka, od: "2025-01-01", do: "2025-12-31" })).find((r: any) => r.konto === "1201").saldo).toBe(1250);
    expect(await (await ured.knjige(sefId, tvrtka)).provjeri()).toEqual([]);
  }, 20000);

  test("dokument iz mape: pregled, slanje, prijedlog Alda i izvornik uz njega", async () => {
    const izvod = `<Document><BkToCstmrStmt><Stmt><LglSeqNb>7</LglSeqNb><Acct><Id><IBAN>HR1210010051863000160</IBAN></Id></Acct>${["OPBD", "CLBD"].map((v) => `<Bal><Tp><CdOrPrtry><Cd>${v}</Cd></CdOrPrtry></Tp><Amt Ccy="EUR">5.00</Amt><CdtDbtInd>CRDT</CdtDbtInd><Dt><Dt>2026-01-31</Dt></Dt></Bal>`).join("")}</Stmt></BkToCstmrStmt></Document>`;
    writeFileSync(join(mapa, "uvoz", "izvod.xml"), izvod);
    await osoba(`/tvrtke/${tvrtka}/konta`, { broj: "1000", naziv: "Žiro račun" });
    expect(await alat("datoteka_pregledaj", { putanja: "izvod.xml" })).toEqual({ vrsta: "izvod", tvrtkaId: null });
    const { dokumentId, vrsta } = await alat("dokument_posalji", { tvrtkaId: tvrtka, putanja: "izvod.xml" });
    expect(vrsta).toBe("izvod");
    expect((await alat("dokumenti_obradi", { tvrtkaId: tvrtka, dokumentIds: [dokumentId], konto: "1000" })).ishod).toMatchObject([{ stanje: "provjera" }]);
    expect((await alat("dokument_pitaj", { tvrtkaId: tvrtka, dokumentId, pitanje: "?" })).greska).toContain("već postoji prijedlog");
    expect(await alat("datoteka_pregledaj", { putanja: "izvod.xml" })).toMatchObject({ tvrtkaId: tvrtka });

    const slika = await createCanvas(40, 30).encode("png"), s = await alat("dokument_dodaj", { tvrtkaId: tvrtka, naziv: "racun.png", base64: slika.toString("base64") });
    const { result } = await rpc("tools/call", { name: "dokument_procitaj", arguments: { tvrtkaId: tvrtka, dokumentId: s.dokumentId } });
    expect(result.content).toMatchObject([{ type: "text" }, { type: "image", mimeType: "image/jpeg" }]);
    await alat("dokument_pitaj", { tvrtkaId: tvrtka, dokumentId: s.dokumentId, pitanje: "Čiji je ovo račun?" });
    const d = `/tvrtke/${tvrtka}/dokumenti/${s.dokumentId}`;
    expect((await osoba(`${d}/opis`)).json).toEqual({ stranica: 1, potpisi: [] });
    const pregled = await fetch(`${url}/api/v1${d}/slika/1`, { headers: { cookie: sef } });
    expect([pregled.status, pregled.headers.get("content-type")]).toEqual([200, "image/jpeg"]);
    await osoba(`${d}/odgovori`, { odgovor: "Naš, reprezentacija" });
    expect(await alat("dokumenti_popis", { tvrtkaId: tvrtka, stanje: "ceka" })).toContainEqual(expect.objectContaining({ naziv: "racun.png", odgovor: "Naš, reprezentacija" }));
    await alat("dokument_zavrsi", { tvrtkaId: tvrtka, dokumentId: s.dokumentId, biljeska: "Privatno" });
    expect(await alat("dokumenti_popis", { tvrtkaId: tvrtka, stanje: "spremljen" })).toMatchObject([{ biljeska: "Privatno" }]);
  });

  test("kontrolni saldo koji se ne slaže sprječava odobrenje", async () => {
    const u = { tvrtkaId: tvrtka, paketId: (await alat("paket_otvori", { tvrtkaId: tvrtka, naziv: "Krivo" })).paketId };
    const n = { datum: "2026-01-05", opis: "Naknada", isprava: "I-1", stavke: [{ konto: "7510", duguje: 0.1 + 0.2 }, { konto: "1000", potrazuje: 0.3 }] };
    expect((await alat("paket_dodaj", { ...u, temeljnice: [n], salda: [{ naDan: "2026-01-31", konto: "1000", saldo: 2499.71 }] })).pregled.salda).toContainEqual({ naDan: "2026-01-31", konto: "1000", ocekivano: 2499.71, dobiveno: 2499.7 });
    expect((await alat("paket_dodaj", { ...u, temeljnice: [{ ...n, stavke: [{ konto: "7510", duguje: 1.005 }, { konto: "1000", potrazuje: 1.005 }] }] })).greska).toContain("dvije decimale");
    await alat("paket_predaj", u);
    expect((await osoba(`/tvrtke/${tvrtka}/paketi/${u.paketId}/odobri`, {})).json.kod).toBe("KN004");
    expect((await osoba(`/tvrtke/${tvrtka}/paketi/${u.paketId}/odbaci`, {})).status).toBe(200);
  });

  test("agent ne izlazi iz svojih tvrtki, mapa i alata, a svaki poziv ostavlja trag", async () => {
    expect((await alat("konta_popis", { tvrtkaId: tudja })).greska).toBe("Nemate pristup ovoj tvrtki");
    for (const putanja of [join(mapa, "tajna.csv"), "../tajna.csv", "veza.csv", mapa]) expect((await alat("dokument_posalji", { tvrtkaId: tvrtka, putanja })).greska, putanja).toContain("nije u mapi");
    for (const a of ["paket_odobri", "razdoblje_zakljuci", "korisnici_popis"]) expect((await alat(a, { tvrtkaId: tvrtka })).greska).toMatch(/samo osoba|izmjena_predlozi/);
    const uz = { headers: { authorization: `Bearer ${kljuc}`, "content-type": "application/json" } };
    expect((await fetch(`${url}/api/v1/korisnici`, uz)).status).toBe(401);
    expect((await fetch(`${url}/api/v1/tvrtke/${tvrtka}/zakljucenja`, { ...uz, method: "POST", body: '{"doDatuma":"2025-12-31"}' })).status).toBe(401);
    const trag = (await osoba("/povijest?koliko=500")).json.zapisi;
    expect(trag).toContainEqual(expect.objectContaining({ ime: "Claude", tvrtka: "Tajna d.o.o.", radnja: "konta_popis", greska: "Nemate pristup ovoj tvrtki" }));
  });

  test("MCP preko HTTP-a radi s istim ključem, a opozvani ključ ne radi nigdje", async () => {
    const http = (k: string) => fetch(`${url}/mcp`, {
      method: "POST", headers: { authorization: `Bearer ${k}`, "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "tvrtke_popis", arguments: {} } }),
    });
    expect(await (await http(kljuc)).text()).toContain("Primjer d.o.o.");
    expect((await http("aldo_krivi")).status).toBe(401);
    const { kljucevi } = (await osoba("/veze")).json;
    await osoba(`/veze/${kljucevi[0].id}/opozovi`, {});
    expect((await http(kljuc)).status).toBe(401);
    expect((await alat("tvrtke_popis")).greska).toContain("Ključ za Aldo ne vrijedi");
  });
});
