import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCanvas } from "@napi-rs/canvas";
import { serve } from "@hono/node-server";
import { afterEach, beforeEach, expect, test } from "vitest";
import { aplikacija } from "../src/server/aplikacija.ts";
import { sazmi } from "../src/server/prijava.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";

const LOZINKA = "duga lozinka za probu", KLJUC = "tajni-kljuc-pruzatelja";
type Odgovor = { tekst?: string; alati?: [string, object | string][]; status?: number; visi?: boolean };
let mapa: string, ured: SqliteUred, aldo: ReturnType<typeof serve>, pruzatelj: Server, url: string, adresa: string, sef: string, prva: string, druga: string;
let zahtjevi: any[], odgovori: Odgovor[], prekinuto: number;

const slusaj = (s: Server) => new Promise<number>((da) => s.listen(0, "127.0.0.1", () => da((s.address() as AddressInfo).port)));
const zovi = async (put: string, tijelo?: object, kolacic = sef) => {
  const r = await fetch(`${url}/api/v1${put}`, { method: tijelo ? "POST" : "GET", headers: { cookie: kolacic, ...(tijelo && { "content-type": "application/json" }) }, body: tijelo && JSON.stringify(tijelo) });
  return { status: r.status, json: (await r.json()) as any, kolacic: (r.headers.get("set-cookie") ?? "").split(";")[0]! };
};
const pitaj = async (t: string, tijelo: object, kolacic = sef) => {
  const r = await fetch(`${url}/api/v1/tvrtke/${t}/razgovor`, { method: "POST", headers: { cookie: kolacic, "content-type": "application/json" }, body: JSON.stringify(tijelo) }), y = await r.text();
  if (!r.ok) return { status: r.status, ...JSON.parse(y) };
  const d = y.trim().split("\n").map((x) => JSON.parse(x));
  return { status: 200, id: d[0].id, tekst: d.filter((x) => x.vrsta === "tekst").map((x) => x.tekst).join(""), podrucja: d.filter((x) => x.vrsta === "podrucje").map((x) => x.naziv), greska: d.find((x) => x.vrsta === "greska")?.poruka };
};
const postavi = (x = {}) => zovi("/model", { adresa, model: "mali", modelSlika: "vid", kljuc: KLJUC, granica: 1_000_000, tvrtke: [prva], ...x });
const ishodi = () => zahtjevi.at(-1).messages.filter((m: any) => m.role === "tool").map((m: any) => m.content as string);
const alati = (i = -1) => zahtjevi.at(i).tools.map((a: any) => a.function.name as string);

beforeEach(async () => {
  [zahtjevi, odgovori, prekinuto] = [[], [], 0];
  pruzatelj = createServer(async (q, r) => {
    let t = "";
    for await (const d of q) t += d;
    const z = JSON.parse(t), o = z.messages[0].content === "Odgovorite samo: da" ? { tekst: "da" } : (odgovori.shift() ?? { tekst: "Gotovo." });
    if (q.headers.authorization !== `Bearer ${KLJUC}`) return void r.writeHead(401).end("{}");
    zahtjevi.push(z);
    if (o.status) return void r.writeHead(o.status).end(JSON.stringify({ error: { message: "nema tog modela" } }));
    r.on("close", () => { if (!r.writableEnded) prekinuto++; });
    r.writeHead(200, { "content-type": "text/event-stream" });
    const salji = (x: object) => r.write(`data: ${JSON.stringify(x)}\n\n`), delta = (x: object) => salji({ choices: [{ index: 0, delta: x }] });
    if (o.alati) delta({ reasoning_content: "mislim" });
    for (const dio of o.tekst?.match(/.{1,5}/gsu) ?? []) delta({ content: dio });
    if (o.visi) return;
    o.alati?.forEach(([name, a], index) => {
      const j = typeof a === "string" ? a : JSON.stringify(a);
      delta({ tool_calls: [{ index, id: `p${index}`, type: "function", function: { name, arguments: "" } }] });
      for (const dio of j.match(/.{1,7}/gsu) ?? []) delta({ tool_calls: [{ index, function: { arguments: dio } }] });
    });
    salji({ choices: [{ index: 0, delta: {}, finish_reason: o.alati ? "tool_calls" : "stop" }] });
    salji({ choices: [], usage: { prompt_tokens: 1000, completion_tokens: 50, prompt_tokens_details: { cached_tokens: 600 } } });
    r.end("data: [DONE]\n\n");
  });
  adresa = `http://127.0.0.1:${await slusaj(pruzatelj)}/v1`;
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  await ured.dodajKorisnika("Šefica", "osoba", { korisnickoIme: "sefica", lozinka: await sazmi(LOZINKA), administrator: true });
  const { app } = await aplikacija(ured);
  await new Promise<void>((da) => { aldo = serve({ fetch: app.fetch, hostname: "127.0.0.1", port: 0 }, (i) => { url = `http://127.0.0.1:${i.port}`; da(); }); });
  sef = (await zovi("/prijava", { korisnickoIme: "sefica", lozinka: LOZINKA })).kolacic;
  prva = (await zovi("/tvrtke", { naziv: "Prva d.o.o.", proba: true })).json.id;
  druga = (await zovi("/tvrtke", { naziv: "Druga d.o.o." })).json.id;
}, 30_000);
afterEach(async () => {
  pruzatelj.closeAllConnections();
  await Promise.all([new Promise((da) => pruzatelj.close(da)), new Promise((da) => aldo.close(da))]);
  await ured.zatvori();
  rmSync(mapa, { recursive: true });
});

test("postavke: ključ se isproba prije spremanja, ne vraća se i ne odlazi na drugu adresu", async () => {
  expect((await pitaj(prva, { tekst: "Bok" })).status).toBe(403);
  expect((await postavi({ kljuc: "krivi" })).json.poruka).toBe("Pružatelj modela ne prihvaća ključ");
  expect((await zovi("/model")).json.postavke).toBeNull();
  expect((await postavi()).status).toBe(200);
  expect(zahtjevi.map((z) => z.model)).toEqual(["mali", "vid"]);
  const p = await zovi("/model");
  expect(p.json.postavke).toEqual({ adresa, model: "mali", modelSlika: "vid", granica: 1_000_000, tvrtke: [prva], osobni: false });
  expect(JSON.stringify(p.json)).not.toContain(KLJUC);
  expect((await postavi({ kljuc: undefined, adresa: "https://drugi.test/v1" })).json.poruka).toBe("Upišite ključ pružatelja");
  expect((await postavi({ adresa: "http://drugi.test/v1" })).json.poruka).toBe("Adresa mora početi s https://");
  expect((await postavi({ kljuc: undefined, granica: 200_000 })).status).toBe(200);
  expect(zahtjevi).toHaveLength(2);
  expect((await zovi("/razgovor")).json).toEqual([prva]);
  await zovi("/model/iskljuci", {});
  expect((await zovi("/razgovor")).json).toEqual([]);
});

test("model čita knjige samo otvorenog klijenta, a alate modula učita kad mu trebaju", async () => {
  await postavi();
  odgovori = [
    { alati: [["alati_ucitaj", { modul: "place" }], ["partneri_popis", { tvrtkaId: druga }], ["place_popis", {}], ["temeljnica_proknjizi", {}], ["stanje", "{krivo"]] },
    { alati: [["radnici_popis", {}]] },
    { tekst: "Dva su radnika. Šifre su **001** i 002." },
  ];
  const o = await pitaj(prva, { tekst: "Koliko imamo radnika?" });
  expect(o).toMatchObject({ status: 200, tekst: "Dva su radnika. Šifre su **001** i 002.", greska: undefined, podrucja: ["Partneri", "Plaće i isplate", "Plaće i isplate"] });
  const [z1, z2] = zahtjevi.slice(-3), prvi = z1.tools.map((a: any) => a.function.name);
  expect(prvi).toEqual(expect.arrayContaining(["konta_popis", "paket_dodaj", "alati_ucitaj"]));
  expect(prvi).not.toEqual(expect.arrayContaining(["place_popis"]));
  expect(prvi).not.toContain("tvrtke_popis");
  expect(z2.tools.map((a: any) => a.function.name)).toContain("place_popis");
  expect(JSON.stringify(z1.tools)).not.toContain("tvrtkaId");
  expect(z1.messages[0].content).toContain("Prva d.o.o.");
  expect(z2.messages.find((m: any) => m.role === "assistant").reasoning_content).toBe("mislim");
  const i = ishodi();
  expect(i[0]).toBe("Alati su učitani.");
  expect(JSON.parse(i[1]!).length).toBeGreaterThan(0);
  expect(i[3]).toBe("Greška: taj alat nije učitan");
  expect(i[4]).toContain("nije ispravan JSON");
  const radnici = (await zovi(`/tvrtke/${prva}/radnici`)).json;
  for (const r of radnici) for (const x of [r.oib, r.prezime]) expect(i[5]).not.toContain(x);
  expect((await zovi("/model")).json.potrosnja).toEqual({ ulaz: 3000, predmemorija: 1800, izlaz: 150 });
  expect((await zovi("/povijest")).json.zapisi.map((t: any) => [t.ime, t.radnja])).toEqual(expect.arrayContaining([["Šefica, razgovor", "radnici_popis"]]));
  expect((await zovi("/korisnici")).json.korisnici.map((k: any) => k.ime)).toEqual(["Šefica"]);
});

test("razgovor se nastavlja, vidi ga samo vlasnik i može ga obrisati", async () => {
  await postavi();
  odgovori = [{ alati: [["konta_popis", {}]] }, { tekst: "Ima ih." }, { tekst: "Opet." }];
  const { id } = await pitaj(prva, { tekst: "Koja konta imamo?" });
  await pitaj(prva, { razgovorId: id, tekst: "A sada?" });
  expect(zahtjevi.at(-1).messages.slice(1)).toEqual([{ role: "user", content: "Koja konta imamo?" }, { role: "assistant", content: "Ima ih." }, { role: "user", content: "A sada?" }]);
  expect((await zovi(`/tvrtke/${prva}/razgovori`)).json).toMatchObject([{ id, naslov: "Koja konta imamo?" }]);
  expect((await zovi(`/tvrtke/${prva}/razgovori/${id}`)).json).toMatchObject([{ tko: "osoba" }, { tko: "pomocnik", podrucja: ["Kontni plan"] }, {}, { tekst: "Opet." }]);
  const ana = (await zovi("/korisnici", { ime: "Ana", korisnickoIme: "ana", lozinka: LOZINKA, mojaLozinka: LOZINKA })).json.id, a = (await zovi("/prijava", { korisnickoIme: "ana", lozinka: LOZINKA })).kolacic;
  expect((await pitaj(prva, { tekst: "Bok" }, a)).status).toBe(403);
  await zovi(`/korisnici/${ana}/pristup`, { tvrtkaId: prva, razina: "cita" });
  expect((await zovi(`/tvrtke/${prva}/razgovori`, undefined, a)).json).toEqual([]);
  expect((await zovi(`/tvrtke/${prva}/razgovori/${id}`, undefined, a)).status).toBe(422);
  await pitaj(prva, { tekst: "Bok" }, a);
  expect(alati()).toContain("konta_popis");
  expect(alati()).not.toContain("paket_otvori");
  await zovi(`/korisnici/${ana}/moduli`, { iskljuceni: ["place"] });
  odgovori = [{ alati: [["alati_ucitaj", { modul: "place" }]] }];
  await pitaj(prva, { tekst: "Plaće?" }, a);
  expect(ishodi()).toEqual(["Greška: taj modul nije uključen"]);
  expect((await zovi("/model", undefined, a)).status).toBe(403);
  expect((await zovi(`/tvrtke/${prva}/razgovori/${id}/obrisi`, {}, a)).status).toBe(422);
  await zovi(`/tvrtke/${prva}/razgovori/${id}/obrisi`, {});
  expect((await zovi(`/tvrtke/${prva}/razgovori`)).json).toEqual([]);
  await zovi(`/korisnici/${ana}`, { ime: "Ana Nova", korisnickoIme: "ana", administrator: false });
  await pitaj(prva, { tekst: "Bok" }, a);
  expect((await zovi("/povijest")).json.zapisi.length).toBeGreaterThan(0);
});

test("priložen sken čita model za slike, a prijedlog čeka osobu", async () => {
  await postavi();
  const p = createCanvas(300, 200), r = await fetch(`${url}/api/v1/tvrtke/${prva}/dokumenti?naziv=racun.png`, { method: "POST", headers: { cookie: sef, "content-type": "application/octet-stream" }, body: new Uint8Array(p.toBuffer("image/png")) });
  const { dokumentId } = (await r.json()) as any;
  odgovori = [{ alati: [["dokument_procitaj", { dokumentId }]] }, { tekst: "Račun 15 | 125,00" }, { alati: [["paket_otvori", { naziv: "Račun 15" }]] }];
  const o = await pitaj(prva, { tekst: "", dokumentIds: [dokumentId] });
  expect(o.greska).toBeUndefined();
  const [prvi, slika, poslije] = zahtjevi.slice(-4);
  expect(prvi.messages.at(-1).content).toBe(`Priloženo i već spremljeno u Aldo:\n- racun.png, dokumentId ${dokumentId}`);
  expect(slika).toMatchObject({ model: "vid", messages: [{ content: [{ type: "text" }, { type: "image_url", image_url: { url: expect.stringMatching(/^data:image\/jpeg;base64,/) } }] }] });
  expect(JSON.parse(poslije.messages.at(-1).content)).toMatchObject({ naziv: "racun.png", prijepis: "Račun 15 | 125,00" });
  expect(JSON.stringify(poslije.messages)).not.toContain("base64");
  expect((await zovi(`/tvrtke/${prva}/paketi`)).json).toEqual(expect.arrayContaining([expect.objectContaining({ naziv: "Račun 15", stanje: "priprema" })]));
  expect((await zovi(`/tvrtke/${prva}/razgovori`)).json[0].naslov).toBe("racun.png");
  expect((await pitaj(prva, { tekst: "x", dokumentIds: [prva] })).poruka).toBe("Priloženi dokument ne postoji");
});

test("greška pružatelja, mjesečna granica i prekid", async () => {
  await postavi();
  odgovori = [{ status: 404 }];
  expect((await pitaj(prva, { tekst: "Bok" })).greska).toBe("Pružatelj modela javlja grešku 404: nema tog modela");
  odgovori = [{ tekst: "Počinjem", visi: true }];
  const a = new AbortController(), r = await fetch(`${url}/api/v1/tvrtke/${prva}/razgovor`, { method: "POST", signal: a.signal, headers: { cookie: sef, "content-type": "application/json" }, body: JSON.stringify({ tekst: "Dugo" }) }), c = r.body!.getReader();
  let t = "";
  while (!t.includes("em")) t += new TextDecoder().decode((await c.read()).value);
  expect((await pitaj(prva, { tekst: "Drugo" })).poruka).toBe("Prethodni odgovor još traje. Pričekajte ga ili prekinite.");
  a.abort();
  await expect.poll(() => prekinuto).toBe(1);
  await expect.poll(async () => (await zovi(`/tvrtke/${prva}/razgovori/${JSON.parse(t.split("\n")[0]!).id}`)).json).toMatchObject([{ tekst: "Dugo" }, { tko: "pomocnik", tekst: "Počinjem" }]);
  await postavi({ kljuc: undefined, granica: 100_000 });
  await ured.zabiljeziPotrosnju((await ured.korisnici())[0]!.id, new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Zagreb" }).slice(0, 7), { ulaz: 99_500, predmemorija: 0, izlaz: 0 });
  odgovori = [{ alati: [["konta_popis", {}]] }];
  expect((await pitaj(prva, { tekst: "Još" })).greska).toContain("mjesečna granica");
  expect((await pitaj(prva, { tekst: "Još" })).poruka).toContain("mjesečna granica");
});
