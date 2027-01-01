import { mkdtempSync, rmSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serve } from "@hono/node-server";
import { afterAll, beforeAll, expect, test } from "vitest";
import { aplikacija } from "../src/server/aplikacija.ts";
import { BEZ_ODLUKE, NAZIVI_RADNJI, ODLUKE, PRIJEDLOZI } from "../src/server/povijest.ts";
import { radnje } from "../src/server/radnje.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import { izravno } from "./postgres.ts";

let mapa: string, ured: SqliteUred, server: ReturnType<typeof serve>, url: string, sef: string, ana: string, anaId: string, prva: string, druga: string, kljuc: string;
const LOZINKA = "duga lozinka za probu";
const zovi = async (put: string, tijelo?: object, kolacic = sef) => {
  const r = await fetch(`${url}/api/v1${put}`, { method: tijelo ? "POST" : "GET", headers: { cookie: kolacic ?? "", ...(tijelo && { "content-type": "application/json" }) }, body: tijelo && JSON.stringify(tijelo) });
  return { status: r.status, json: (await r.json()) as any, kolacic: (r.headers.get("set-cookie") ?? "").split(";")[0]! };
};
const alat = async (ime: string, ulaz: object = {}) => (await fetch(`${url}/api/v1/alati/${ime}`, { method: "POST", headers: { authorization: `Bearer ${kljuc}`, "content-type": "application/json" }, body: JSON.stringify(ulaz) })).json() as Promise<any>;
const povijest = async (upit: Record<string, string | number> = {}, kolacic = sef) => (await zovi(`/povijest?${new URLSearchParams(upit as Record<string, string>)}`, undefined, kolacic)).json.zapisi as any[];
const osoba = { prezime: "Probić", adresa: "Ulica 1", opcina: "01333" };

beforeAll(async () => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  const a = await aplikacija(ured, {});
  server = serve({ fetch: a.app.fetch, port: 0, hostname: "127.0.0.1" });
  await new Promise((da) => server.once("listening", da));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  sef = (await zovi("/postavljanje", { kod: a.kod, ime: "Šef", korisnickoIme: "sef", lozinka: LOZINKA })).kolacic;
  prva = (await zovi("/tvrtke", { naziv: "Prva d.o.o." })).json.id;
  await zovi(`/tvrtke/${prva}/konta`, { konta: [{ broj: "4650", naziv: "Naknade" }, { broj: "1000", naziv: "Žiro račun" }] });
  druga = (await zovi("/tvrtke", { naziv: "Druga d.o.o." })).json.id;
  kljuc = (await zovi("/veze", { ime: "Claude", tvrtke: [prva, druga], razina: "predlaze", mojaLozinka: LOZINKA })).json.kljuc;
  await zovi("/korisnici", { ime: "Ana", korisnickoIme: "ana", lozinka: LOZINKA, mojaLozinka: LOZINKA, administrator: false });
  anaId = (await zovi("/korisnici")).json.korisnici.find((k: any) => k.ime === "Ana").id;
  await zovi(`/korisnici/${anaId}/pristup`, { tvrtkaId: prva, razina: "knjizi" });
  ana = (await zovi("/prijava", { korisnickoIme: "ana", lozinka: LOZINKA })).kolacic;
});
afterAll(async () => { server.close(); await ured.zatvori(); rmSync(mapa, { recursive: true }); });

test("svaki alat ima naziv, a svaki prijedlog zna o čemu osoba odlučuje", () => {
  const alati = radnje.filter((r) => r.alat), imena = new Set(radnje.map((r) => r.ime));
  expect([...alati.map((r) => r.ime), ...Object.keys(ODLUKE)].filter((r) => !NAZIVI_RADNJI[r])).toEqual([]);
  expect(alati.filter((r) => r.pravo === "predlaze" && !PRIJEDLOZI[r.ime] && !BEZ_ODLUKE[r.ime]).map((r) => r.ime)).toEqual([]);
  expect([...Object.keys(ODLUKE), ...Object.keys(PRIJEDLOZI)].filter((r) => !imena.has(r))).toEqual([]);
});

test("prijedlog u povijesti dobiva ishod kad osoba odluči", async () => {
  const { paketId } = await alat("paket_otvori", { tvrtkaId: prva, naziv: "Proba" });
  await alat("paket_dodaj", { tvrtkaId: prva, paketId, temeljnice: [{ datum: "2026-01-05", opis: "Naknada", isprava: "I-1", stavke: [{ konto: "4650", duguje: 5 }, { konto: "1000", potrazuje: 5 }] }] });
  await alat("paket_predaj", { tvrtkaId: prva, paketId });
  const predan = async () => (await povijest({ vrsta: "prijedlog" })).find((z) => z.radnja === "paket_predaj");
  expect(await predan()).toMatchObject({ ime: "Claude", tvrtka: "Prva d.o.o.", opis: "Paket predan na provjeru", ekran: `provjera/${paketId}`, odluke: [], predmeta: 1 });
  expect((await zovi(`/tvrtke/${prva}/paketi/${paketId}/vrati`, { komentar: "Krivi datum" }, ana)).status).toBe(200);
  expect((await predan()).odluke).toMatchObject([{ odluka: "vraceno", ime: "Ana" }]);
  expect((await povijest({ vrsta: "odluka" }))[0]).toMatchObject({ ime: "Ana", vrsta: "odluka", ulaz: '{"komentar":"Krivi datum"}', odluke: [{ odluka: "vraceno" }] });
  await alat("paket_predaj", { tvrtkaId: prva, paketId });
  const o = await zovi(`/tvrtke/${prva}/paketi/${paketId}/odobri`, {});
  expect(o.status, JSON.stringify(o.json)).toBe(200);
  expect((await povijest({ vrsta: "prijedlog" })).map((z) => z.odluke.map((y: any) => y.odluka))).toEqual(Array(4).fill(["odobreno"]));
});

test("osoba mijenja predloženu temeljnicu prije nego što je proknjiži", async () => {
  const { paketId } = await alat("paket_otvori", { tvrtkaId: prva, naziv: "Izmjena" }), u = { tvrtkaId: prva, paketId }, put = `/tvrtke/${prva}/paketi/${paketId}`;
  await alat("paket_dodaj", {
    ...u, konta: [{ broj: "4651", naziv: "Provizije" }], partneri: [{ oznaka: "b1", naziv: "Banka d.d.", oib: "69435151530" }],
    temeljnice: [{ datum: "2026-02-05", datumDokumenta: "2025-12-29", opis: "Naknada", isprava: "I-2", izvorniBroj: "77", stavke: [{ konto: "4650", duguje: 5, razlog: "Bankovna naknada" }, { konto: "1000", potrazuje: 5, partner: "69435151530" }] }],
  });
  const rb = 3, nova = { datum: "2026-02-06", datumDokumenta: "2025-12-30", opis: "Provizija", isprava: "I-2", stavke: [{ konto: "4651", duguje: 700 }, { konto: "1000", potrazuje: 700, partner: "b1", veza: "P-1" }] };
  expect((await zovi(`${put}/temeljnice/${rb}`, nova)).json.kod).toBe("KN009");
  await alat("paket_predaj", u);
  expect((await zovi(`${put}/temeljnice/${rb}`)).json).toMatchObject({ temeljnica: { stavke: [{ duguje: 500 }, { partner: "b1" }] }, konta: [{ broj: "4651" }], partneri: [{ id: "b1", naziv: "Banka d.d." }] });
  expect((await zovi(`${put}/temeljnice/1`, nova)).json.kod).toBe("KN007");
  expect((await zovi(`${put}/temeljnice/${rb}`, nova)).status).toBe(200);
  expect((await alat("paket_prijedlozi", u)).prijedlozi).toMatchObject([{ rb, izmijenjen: true, podaci: { izvorniBroj: "77", opis: "Provizija", stavke: [{ konto: "4651", duguje: 7 }, {}] } }]);
  expect((await povijest({ vrsta: "prijedlog" })).find((z) => z.radnja === "paket_predaj").odluke).toMatchObject([{ odluka: "izmijenjeno" }]);
  await zovi(`${put}/temeljnice/${rb}`, { ...nova, stavke: [nova.stavke[0], { ...nova.stavke[1], potrazuje: 600 }] });
  expect((await zovi(`${put}/odobri`, {})).json.kod).toBe("KN004");
  await zovi(`${put}/temeljnice/${rb}`, nova);
  expect((await zovi(`${put}/odobri`, {})).status).toBe(200);
  expect((await alat("temeljnice_popis", { tvrtkaId: prva, od: "2026-02-01", do: "2026-02-28" })).temeljnice).toMatchObject([{ datum: "2026-02-06", datumDokumenta: "2025-12-30", opis: "Provizija", predlozio: "Claude", stavke: [{ konto: "4651", duguje: 7 }, { partner: "Banka d.d.", veza: "P-1" }] }]);
  expect((await zovi(`${put}/temeljnice/${rb}`, nova)).status).toBe(422);
});

test("vidi se koliko je od predloženog potvrđeno, a osobni podaci se ne bilježe", async () => {
  const { osobe } = await alat("osobe_predlozi", { tvrtkaId: prva, osobe: ["Iva", "Ivo"].map((ime, i) => ({ ...osoba, ime, sifra: `V${i}`, oib: ["12345678903", "69435151530"][i], uloge: ["uprava"] })) });
  expect(osobe).toHaveLength(2);
  expect((await zovi(`/tvrtke/${prva}/radnici/potvrdi`, { radnici: [osobe[0]] })).status).toBe(200);
  const z = (await povijest({ vrsta: "prijedlog" }))[0];
  expect(z).toMatchObject({ radnja: "osobe_predlozi", ekran: "osobe", predmeta: 2, odluke: [{ odluka: "odobreno", ime: "Šef", koliko: 1 }] });
  expect(JSON.stringify(await povijest())).not.toMatch(/Probić|12345678903/);
});

test("ono što osoba napravi bez agenta ne ulazi u povijest, ni kod drugog klijenta", async () => {
  const prije = (await povijest({ vrsta: "odluka" })).length;
  expect((await zovi(`/tvrtke/${prva}/temeljnice`, { datum: "2026-02-01", opis: "Ručno", isprava: "R-1", stavke: [{ konto: "4650", duguje: 100 }, { konto: "1000", potrazuje: 100 }] })).status).toBe(200);
  await ured.zabiljezi({ korisnikId: (await ured.kljucevi())[0]!.korisnikId, tvrtkaId: prva, radnja: "pdv_rucno_spremi", ulaz: "{}", greska: null, predmeti: ["pdv:2026-01"] });
  await ured.zabiljeziOdluku({ korisnikId: anaId, tvrtkaId: druga, radnja: "pdv_zakljuci", ulaz: "{}", predmeti: ["pdv:2026-01"] });
  expect((await povijest({ vrsta: "odluka" })).length).toBe(prije);
  await ured.zabiljeziOdluku({ korisnikId: anaId, tvrtkaId: prva, radnja: "pdv_zakljuci", ulaz: "{}", predmeti: ["pdv:2026-01"] });
  expect((await povijest({ vrsta: "prijedlog" }))[0]).toMatchObject({ radnja: "pdv_rucno_spremi", odluke: [{ odluka: "odobreno" }] });
});

test("osoba vidi samo svoje klijente i module, a administrator sve", async () => {
  await alat("konta_popis", { tvrtkaId: druga });
  await alat("place_popis", { tvrtkaId: prva });
  expect((await alat("nepostojeci", { tvrtkaId: prva })).poruka).toContain("ne postoji");
  expect((await povijest({ tvrtkaId: druga })).map((z) => [z.radnja, z.vrsta])).toEqual([["konta_popis", "citanje"]]);
  expect((await zovi(`/povijest?tvrtkaId=${druga}`, undefined, ana)).status).toBe(403);
  expect(new Set((await povijest({}, ana)).map((z) => z.tvrtka))).toEqual(new Set(["Prva d.o.o."]));
  expect((await povijest({ vrsta: "citanje" }, ana)).map((z) => z.radnja)).toContain("place_popis");
  await zovi(`/korisnici/${anaId}/moduli`, { iskljuceni: ["place"] });
  expect((await povijest({ vrsta: "citanje" }, ana)).map((z) => z.radnja)).not.toContain("place_popis");
  expect(await povijest({ vrsta: "neuspjelo" })).toMatchObject([{ radnja: "nepostojeci", greska: "Taj alat ne postoji", ekran: null }]);
  expect((await zovi("/povijest", undefined, "")).status).toBe(401);
});

test("što ne pripada klijentu kojeg administrator može otvoriti vidi se zasebno", async () => {
  await alat("tvrtke_popis", {});
  const ostalo = async () => (await povijest({ ostalo: "da", koliko: 500 }));
  expect((await ostalo()).every((z) => z.tvrtkaId === null)).toBe(true);
  expect((await ostalo()).map((z) => z.radnja)).toContain("tvrtke_popis");
  expect((await povijest({ tvrtkaId: prva, koliko: 500 })).map((z) => z.radnja)).not.toContain("tvrtke_popis");
  expect((await zovi("/povijest?ostalo=da", undefined, ana)).status).toBe(403);
  const nepoznata = crypto.randomUUID();
  await alat("konta_popis", { tvrtkaId: nepoznata });
  expect((await ostalo())[0]).toMatchObject({ tvrtkaId: nepoznata, tvrtka: null, vrsta: "neuspjelo" });
});

test("povijest se čita po stranicama i po datumu, a zapisi se ne mogu dirati", async () => {
  const sve = await povijest(), prva_ = (await zovi("/povijest?koliko=3")).json;
  expect(prva_.zapisi).toEqual(sve.slice(0, 3));
  expect(await povijest({ prije: prva_.sljedeci })).toEqual(sve.slice(3));
  expect((await zovi("/povijest?koliko=500")).json.sljedeci).toBeNull();
  expect(await povijest({ od: new Date(Date.now() + 60_000).toISOString() })).toEqual([]);
  expect(await povijest({ do: new Date(Date.now() + 60_000).toISOString() })).toEqual(sve);
  const b = izravno(mapa, "ured.sqlite", "ured");
  for (const t of ["trag", "trag_predmet"]) {
    expect(() => b.exec(`delete from ${t}`)).toThrow("KN003");
    expect(() => b.exec(`update ${t} set ${t === "trag" ? "radnja" : "predmet"} = 'x'`)).toThrow("KN003");
  }
  b.close();
});
