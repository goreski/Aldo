import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Hono } from "hono";
import { afterEach, beforeEach, expect, test } from "vitest";
import { procitaj } from "../src/iznos.ts";
import { aplikacija } from "../src/server/aplikacija.ts";
import { promijeniModul, SVI_MODULI } from "../src/moduli.ts";
import { ispravanOib } from "../src/provjere.ts";
import { opisBaze } from "../src/sqlite/baza.ts";
import { SqlitePohrana } from "../src/sqlite/pohrana.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";

let mapa: string, ured: SqliteUred, app: Hono, sef: string;
const LOZINKA = "duga lozinka za probu";

const zovi = async (put: string, o: { tijelo?: unknown; kolacic?: string; zaglavlja?: Record<string, string> } = {}) => {
  const r = await app.request(`http://aldo.test/api/v1${put}`, {
    method: o.tijelo === undefined ? "GET" : "POST",
    headers: { ...(o.tijelo === undefined ? {} : { "content-type": "application/json", host: "aldo.test" }), cookie: o.kolacic ?? "", ...o.zaglavlja },
    body: o.tijelo === undefined ? undefined : JSON.stringify(o.tijelo),
  });
  return { status: r.status, json: (await r.json()) as any, kolacic: r.headers.get("set-cookie") ?? "" };
};
const samoPar = (k: string) => k.split(";")[0]!;

beforeEach(async () => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  const a = await aplikacija(ured);
  app = a.app;
  expect((await zovi("/postavljanje", { tijelo: { kod: "krivi", ime: "Šef", korisnickoIme: "sef", lozinka: LOZINKA } })).status).toBe(403);
  const r = await zovi("/postavljanje", { tijelo: { kod: a.kod, ime: "Šef", korisnickoIme: "Sef", lozinka: LOZINKA } });
  expect(r.kolacic).toMatch(/HttpOnly.*SameSite=Strict/);
  sef = samoPar(r.kolacic);
  expect((await zovi("/postavljanje", { tijelo: { kod: a.kod, ime: "X", korisnickoIme: "xx", lozinka: LOZINKA } })).status).toBe(403);
});
afterEach(async () => {
  await ured.zatvori();
  rmSync(mapa, { recursive: true });
});

const tvrtka = async (x = {}) => (await zovi("/tvrtke", { tijelo: { naziv: "Primjer d.o.o.", ...x }, kolacic: sef })).json.id as string;
const osoba = async (korisnickoIme: string) => {
  const { json } = await zovi("/korisnici", { tijelo: { ime: korisnickoIme, korisnickoIme, lozinka: LOZINKA, mojaLozinka: LOZINKA }, kolacic: sef });
  return { id: json.id as string, kolacic: samoPar((await zovi("/prijava", { tijelo: { korisnickoIme, lozinka: LOZINKA } })).kolacic) };
};

test("O aplikaciji: pakete vidi svatko prijavljen, a računalo samo administrator", async () => {
  expect((await zovi("/o-aplikaciji")).status).toBe(401);
  const { app } = await aplikacija(ured, { sustav: { mapa: "/tajna/mapa", ...opisBaze(new SqlitePohrana()) } });
  const vidi = async (cookie: string) => (await (await app.request("http://aldo.test/api/v1/o-aplikaciji", { headers: { cookie } })).json()) as any;
  const administrator = await vidi(sef), ostali = await vidi((await osoba("ana")).kolacic);
  expect(administrator.sustav).toMatchObject({ mapa: "/tajna/mapa", node: process.versions.node, baza: expect.stringMatching(/^SQLite 3\./) });
  expect(ostali.sustav).toBeNull();
  expect(ostali.paketi).toContainEqual({ naziv: "hono", verzija: expect.any(String), licenca: "MIT" });
  expect(ostali.paketi.every((p: any) => p.licenca)).toBe(true);
  expect(ostali.paketi.some((p: any) => p.naziv === "vitest")).toBe(false);
});

test("bez prijave se ne vidi ništa, a odjava vrijedi odmah", async () => {
  expect((await zovi("/tvrtke")).status).toBe(401);
  expect((await zovi("/tvrtke", { kolacic: "aldo=izmisljen" })).status).toBe(401);
  expect((await zovi("/tvrtke", { kolacic: sef })).status).toBe(200);
  await zovi("/odjava", { tijelo: {}, kolacic: sef });
  expect((await zovi("/tvrtke", { kolacic: sef })).status).toBe(401);
});

test("nakon pet krivih lozinki prijava se privremeno zaustavlja", async () => {
  const s = [];
  for (let i = 0; i < 6; i++) s.push((await zovi("/prijava", { tijelo: { korisnickoIme: "sef", lozinka: "kriva" } })).status);
  expect(s).toEqual([401, 401, 401, 401, 401, 429]);
}, 20000);

test("zahtjev s druge stranice je odbijen", async () => {
  expect((await zovi("/tvrtke", { tijelo: { naziv: "X" }, kolacic: sef, zaglavlja: { origin: "http://zlo.test" } })).status).toBe(403);
  expect((await zovi("/tvrtke", { tijelo: { naziv: "X" }, kolacic: sef, zaglavlja: { "content-type": "text/plain" } })).status).toBe(415);
});

test("prava: administrator, knjiženje, pregled i bez pristupa", async () => {
  const id = await tvrtka(), ana = await osoba("ana");
  const konto = { konta: [{ broj: "1000", naziv: "Račun" }] };
  const pristup = (razina: string) => zovi(`/korisnici/${ana.id}/pristup`, { tijelo: { tvrtkaId: id, razina }, kolacic: sef });
  expect((await zovi("/korisnici", { kolacic: ana.kolacic })).status).toBe(403);
  expect((await zovi(`/tvrtke/${id}/konta`, { kolacic: ana.kolacic })).status).toBe(403);
  await pristup("cita");
  expect((await zovi(`/tvrtke/${id}/konta`, { kolacic: ana.kolacic })).status).toBe(200);
  expect((await zovi(`/tvrtke/${id}/konta`, { tijelo: konto, kolacic: ana.kolacic })).status).toBe(403);
  await pristup("knjizi");
  expect((await zovi(`/tvrtke/${id}/konta`, { tijelo: konto, kolacic: ana.kolacic })).status).toBe(200);
  await pristup("nema");
  expect((await zovi("/tvrtke", { kolacic: ana.kolacic })).json).toEqual([]);
});

test("izmjena korisnika: novo ime je i u knjigama, nova lozinka odjavljuje, a zadnji administrator ostaje", async () => {
  const id = await tvrtka({ proba: true }), ana = await osoba("ana");
  const ja = (await zovi("/sjednica", { kolacic: sef })).json.korisnik.id;
  const izmijeni = (tko: string, x: object, kolacic = sef) => zovi(`/korisnici/${tko}`, { tijelo: { ime: "Šefica", korisnickoIme: "sef", administrator: true, mojaLozinka: LOZINKA, ...x }, kolacic });
  expect((await izmijeni(ja, {})).status).toBe(200);
  expect((await zovi(`/tvrtke/${id}/temeljnice?od=2026-01-01&do=2026-12-31`, { kolacic: sef })).json.temeljnice[0].odobrio).toBe("Šefica");
  expect((await izmijeni(ja, { administrator: false })).json.poruka).toBe("Ured mora imati barem jednog administratora");
  expect((await izmijeni(ana.id, { korisnickoIme: "sef" })).json.kod).toBe("KN008");
  expect((await izmijeni(ana.id, {}, ana.kolacic)).status).toBe(403);
  expect((await izmijeni(ana.id, { ime: "Ana", korisnickoIme: "ana.nova", administrator: false, lozinka: `${LOZINKA} 2` })).status).toBe(200);
  expect((await zovi("/tvrtke", { kolacic: ana.kolacic })).status).toBe(401);
  expect((await zovi("/prijava", { tijelo: { korisnickoIme: "ana.nova", lozinka: `${LOZINKA} 2` } })).status).toBe(200);
}, 20000);

test("izmjena klijenta i isključeni moduli, za klijenta i za korisnika", async () => {
  const id = await tvrtka({ proba: true }), drugi = await tvrtka({ naziv: "Drugi", oib: "12345678903" }), ana = await osoba("ana"), t = `/tvrtke/${id}`, bilanca = `${t}/bruto-bilanca?od=2026-01-01&do=2026-12-31`;
  await zovi(`/korisnici/${ana.id}/pristup`, { tijelo: { tvrtkaId: id, razina: "knjizi" }, kolacic: sef });
  const status = async (put: string, kolacic: string) => (await zovi(put, { kolacic })).status;
  expect((await zovi(t, { tijelo: { naziv: "Novi naziv", iskljuceni: [] }, kolacic: ana.kolacic })).status).toBe(403);
  expect((await zovi(t, { tijelo: { naziv: "Novi naziv", iskljuceni: [] }, kolacic: sef })).json.poruka).toBe("Naziv i OIB mijenjaju se u podacima tvrtke");
  const postavke = (await zovi(`${t}/postavke`, { kolacic: sef })).json;
  expect((await zovi(`${t}/postavke`, { tijelo: { ...postavke, naziv: "Novi naziv" }, kolacic: ana.kolacic })).status).toBe(200);
  expect((await zovi("/tvrtke", { kolacic: ana.kolacic })).json).toMatchObject([{ id, naziv: "Novi naziv", oib: null }]);
  expect((await zovi(`${t}/postavke`, { tijelo: { ...postavke, naziv: "Novi naziv", oib: "69435151530" }, kolacic: ana.kolacic })).status).toBe(200);
  expect((await zovi("/tvrtke", { kolacic: ana.kolacic })).json).toMatchObject([{ id, naziv: "Novi naziv", oib: "69435151530", iskljuceni: [] }]);
  expect((await zovi(`/tvrtke/${drugi}`, { tijelo: { naziv: "Drugi", oib: "69435151530", iskljuceni: [] }, kolacic: sef })).json.kod).toBe("KN008");
  expect((await zovi(t, { tijelo: { naziv: "Novi naziv", iskljuceni: ["izmisljeni"] }, kolacic: sef })).status).toBe(400);
  expect((await zovi(t, { tijelo: { iskljuceni: ["place", "kadrovska"] }, kolacic: sef })).status).toBe(200);
  expect((await zovi("/tvrtke", { kolacic: sef })).json).toMatchObject([{ id: drugi, iskljuceni: [], nedostupni: [] }, { naziv: "Novi naziv", iskljuceni: ["place", "putni", "kadrovska"], nedostupni: ["place", "putni", "kadrovska"] }]);
  expect([await status(`${t}/radnici`, sef), await status(`${t}/place/postavke`, sef), await status(bilanca, sef)]).toEqual([403, 403, 200]);
  await zovi(`/tvrtke/${drugi}`, { tijelo: { naziv: "Drugi", iskljuceni: ["place"] }, kolacic: sef });
  expect([await status(`/tvrtke/${drugi}/radnici`, sef), await status(`/tvrtke/${drugi}/kadrovska`, sef), await status(`/tvrtke/${drugi}/place`, sef)]).toEqual([200, 200, 403]);

  expect((await zovi(`/korisnici/${ana.id}/moduli`, { tijelo: { iskljuceni: ["financijsko"] }, kolacic: ana.kolacic })).status).toBe(403);
  expect((await zovi(`/korisnici/${ana.id}/moduli`, { tijelo: { iskljuceni: ["financijsko"] }, kolacic: sef })).status).toBe(200);
  expect((await zovi("/tvrtke", { kolacic: ana.kolacic })).json[0].nedostupni.sort()).toEqual(["financijsko", "kadrovska", "place", "proracun", "putni"]);
  expect((await zovi(bilanca, { kolacic: ana.kolacic })).json.poruka).toBe("Modul Financijsko nije uključen");
  expect([await status(bilanca, sef), await status(`${t}/konta`, ana.kolacic), await status(`${t}/partneri`, ana.kolacic)]).toEqual([200, 200, 200]);
  await zovi(`/korisnici/${ana.id}/moduli`, { tijelo: { iskljuceni: [] }, kolacic: sef });
  expect(await status(bilanca, ana.kolacic)).toBe(200);
}, 20000);

test("ime i OIB pojedinca mijenjaju se u osobnim podacima, a vrijede i na popisu klijenata", async () => {
  const id = await tvrtka({ naziv: "Žana Čačić", vrsta: "pojedinac" }), t = `/tvrtke/${id}`, ana = await osoba("ana");
  const popis = async () => (await zovi("/tvrtke", { kolacic: sef })).json[0];
  await zovi(`/korisnici/${ana.id}/pristup`, { tijelo: { tvrtkaId: id, razina: "knjizi" }, kolacic: sef });
  expect((await zovi(t, { tijelo: { naziv: "Žana Novak", iskljuceni: [] }, kolacic: sef })).status).toBe(200);
  const podaci = { ime: "Žana", prezime: "Horvat", oib: "12345678903", opcina: "01333", ulica: "Ulica", kucniBroj: "1", mjesto: "Zagreb", email: "z@example.com" };
  expect((await zovi(`${t}/osoba`, { tijelo: { ...podaci, oib: "12345678901" }, kolacic: ana.kolacic })).status).toBeGreaterThanOrEqual(400);
  expect(await popis()).toMatchObject({ naziv: "Žana Novak", oib: null });
  expect((await zovi(`${t}/osoba`, { tijelo: podaci, kolacic: ana.kolacic })).status).toBe(200);
  expect(await popis()).toMatchObject({ naziv: "Žana Horvat", oib: "12345678903" });
  expect((await zovi(t, { tijelo: { naziv: "Druga", iskljuceni: [] }, kolacic: sef })).json.poruka).toBe("Ime i OIB mijenjaju se u osobnim podacima");
  expect((await zovi(t, { tijelo: { iskljuceni: ["ulaganja"] }, kolacic: sef })).status).toBe(200);
  expect((await zovi(`${t}/osoba`, { kolacic: ana.kolacic })).json).toEqual(podaci);
}, 20000);

test("temeljnicu odobrava prijavljena osoba, i kad zahtjev tvrdi drugo", async () => {
  const id = await tvrtka({ proba: true }), t = `/tvrtke/${id}`, ana = await osoba("ana");
  const danas = { od: "2026-12-10", do: "2026-12-10" };
  const nova = { datum: danas.od, opis: "Naknada", isprava: "I-1", stavke: [{ konto: "4650", duguje: 100 }, { konto: "1000", potrazuje: 100 }] };
  const { status, json } = await zovi(`${t}/temeljnice`, { tijelo: { ...nova, odobrioId: ana.id, uvoz: { program: "x" } }, kolacic: sef });
  expect(status).toBe(200);
  const p = `od=${danas.od}&do=${danas.do}`;
  expect((await zovi(`${t}/temeljnice?${p}`, { kolacic: sef })).json.temeljnice.find((x: any) => x.id === json.id)).toMatchObject({ odobrio: "Šef", opis: "Naknada" });
  const kriva = await zovi(`${t}/temeljnice`, { tijelo: { ...nova, stavke: [{ konto: "4650", duguje: 100 }, { konto: "1000", potrazuje: 99 }] }, kolacic: sef });
  expect(kriva).toMatchObject({ status: 422, json: { kod: "KN004" } });
  expect((await zovi(`${t}/temeljnice/${json.id}/storno`, { tijelo: { datum: danas.od, razlog: "Proba" }, kolacic: sef })).status).toBe(200);
  const bilanca = (await zovi(`${t}/bruto-bilanca?${p}`, { kolacic: sef })).json as { saldo: number }[];
  expect(bilanca.reduce((a, r) => a + r.saldo, 0)).toBe(0);
});

test("neispravan unos dobiva razumljivu poruku", async () => {
  expect((await zovi("/tvrtke", { tijelo: { naziv: "X", oib: "12345678901" }, kolacic: sef })).json.poruka).toBe("OIB nije ispravan");
  const id = await tvrtka();
  expect((await zovi(`/tvrtke/${id}/bruto-bilanca?od=2026-02-30&do=2026-12-31`, { kolacic: sef })).status).toBe(400);
});

test("čitanje iznosa i OIB-a", () => {
  expect(["1.200,50", "1200,5", "1200", "", "1.20", "12,345", "-5", "1,200.50"].map((t) => procitaj(t))).toEqual([120050, 120050, 120000, 0, null, null, null, null]);
  expect(ispravanOib("69435151530")).toBe(true);
  expect(ispravanOib("69435151531")).toBe(false);
});

test("datoteke za ePoreznu: iz zaključene prijave, samo za osobu koja smije knjižiti", async () => {
  const id = await tvrtka({ proba: true }), t = `/tvrtke/${id}`, p = `${t}/pdv/2026-01`, ana = await osoba("ana");
  await zovi(`/korisnici/${ana.id}/pristup`, { tijelo: { tvrtkaId: id, razina: "cita" }, kolacic: sef });
  expect((await zovi(`${p}/datoteka`, { kolacic: ana.kolacic })).status).toBe(403);
  expect((await zovi(`${p}/datoteka`, { kolacic: sef })).json.poruka).toBe("Prvo zaključite prijavu");
  const { obrazac } = (await zovi(p, { kolacic: sef })).json;
  await zovi(`${p}/zakljuci`, { tijelo: { datumKnjizenja: "2026-01-31", neto: obrazac.neto, verzija: 1 }, kolacic: sef });
  expect((await zovi(`${p}/datoteka`, { kolacic: sef })).json.poruka).toContain("šifru ispostave");
  const postavke = (await zovi(`${t}/postavke`, { kolacic: sef })).json;
  expect((await zovi(`${t}/postavke`, { tijelo: { ...postavke, ispostava: "331" }, kolacic: sef })).status).toBe(400);
  expect((await zovi(`${t}/postavke`, { tijelo: { ...postavke, ispostava: "3314" }, kolacic: sef })).status).toBe(200);
  const ja = (await zovi("/sjednica", { kolacic: sef })).json.korisnik.id;
  await zovi(`/korisnici/${ja}`, { tijelo: { ime: "Ana Primjer", korisnickoIme: "sef", administrator: true }, kolacic: sef });
  const { naziv, sadrzaj } = (await zovi(`${p}/datoteka`, { kolacic: sef })).json;
  expect(naziv).toBe("PDV-2026-01.xml");
  expect(sadrzaj).toContain(`<Podatak400>${(obrazac.neto / 100).toFixed(2)}</Podatak400>`);
  expect((await zovi(`${p}/zbirne/datoteka?obrazac=zp`, { kolacic: sef })).json.poruka).toContain("nema iznosa");
});

test("moduli se biraju pri otvaranju, a povezani idu zajedno", async () => {
  expect(promijeniModul([...SVI_MODULI], "roba").filter((m) => ["roba", "fakturiranje", "partneri"].includes(m))).toEqual([]);
  expect(promijeniModul([], "partneri")).toEqual(["fakturiranje", "partneri", "novac", "porezi", "roba", "imovina"]);
  for (const m of SVI_MODULI) expect(promijeniModul([...SVI_MODULI], m)).not.toContain(m);
  const id = await tvrtka({ iskljuceni: ["partneri", "place"] });
  expect((await zovi("/tvrtke", { kolacic: sef })).json[0]).toMatchObject({ id, iskljuceni: ["fakturiranje", "partneri", "novac", "porezi", "place", "roba", "imovina", "putni"] });
  const nov = await zovi("/korisnici", { tijelo: { ime: "Iva", korisnickoIme: "iva", lozinka: LOZINKA, mojaLozinka: LOZINKA, iskljuceni: ["financijsko"] }, kolacic: sef });
  expect((await zovi("/korisnici", { kolacic: sef })).json.korisnici.find((k: any) => k.id === nov.json.id).iskljuceni).toEqual(["financijsko", "proracun"]);
});

test("svaka osoba bira svoj izgled", async () => {
  const ana = await osoba("ana"), izgled = async (k: string) => (await zovi("/sjednica", { kolacic: k })).json.korisnik.prikaz;
  expect(await izgled(ana.kolacic)).toEqual({});
  expect((await zovi("/ja/prikaz", { tijelo: { izgled: "tamni" }, kolacic: ana.kolacic })).status).toBe(200);
  expect((await zovi("/ja/prikaz", { tijelo: { izgled: "zeleni" }, kolacic: ana.kolacic })).status).toBe(400);
  expect((await zovi("/ja/prikaz", { tijelo: { izgled: "tamni" } })).status).toBe(401);
  expect([await izgled(ana.kolacic), await izgled(sef)]).toEqual([{ izgled: "tamni" }, {}]);
});

test("svoju sliku mijenja svatko, a vidi je samo on", async () => {
  const ana = await osoba("ana"), slika = async (k: string) => (await zovi("/sjednica", { kolacic: k })).json.korisnik.prikaz.slika, spremi = (tijelo: object) => zovi("/ja/slika", { tijelo, kolacic: ana.kolacic });
  expect((await spremi({ crtez: "sova" })).status).toBe(200);
  expect([await slika(ana.kolacic), await slika(sef)]).toEqual(["sova", undefined]);
  expect((await zovi("/ja/slika", { kolacic: ana.kolacic })).status).toBe(404);
  expect([(await spremi({ crtez: "zmaj" })).status, (await spremi({ jpeg: Buffer.from("<svg onload=x>").toString("base64") })).status]).toEqual([400, 400]);
  expect((await spremi({ jpeg: Buffer.from([0xff, 0xd8, 0xff, 1, 2]).toString("base64") })).status).toBe(200);
  expect(await slika(ana.kolacic)).toMatch(/^vlastita-/);
  const { korisnici } = (await zovi("/korisnici", { kolacic: sef })).json;
  expect(JSON.stringify(korisnici)).not.toContain("/9j/");
  expect((await zovi("/ja/slika", { kolacic: sef })).status).toBe(404);
  await spremi({ crtez: null });
  expect([await slika(ana.kolacic), (await zovi("/ja/slika", { kolacic: ana.kolacic })).status]).toEqual([undefined, 404]);
}, 20000);

test("zaposleni su jedan popis, a plaću vidi i mijenja samo tko ima modul Plaće i isplate", async () => {
  const id = await tvrtka({ proba: true }), ana = await osoba("ana"), t = `/tvrtke/${id}`;
  await zovi(`/korisnici/${ana.id}/pristup`, { tijelo: { tvrtkaId: id, razina: "knjizi" }, kolacic: sef });
  await zovi(`/korisnici/${ana.id}/moduli`, { tijelo: { iskljuceni: ["place", "putni"] }, kolacic: sef });
  const popis = async (kolacic: string) => (await zovi(`${t}/radnici`, { kolacic })).json as any[], spremi = (tijelo: object, kolacic: string) => zovi(`${t}/radnici`, { tijelo, kolacic });
  const prije = (await popis(sef))[0], skriveno = ["bruto", "iban", "opcina", "opcinaRada", "nizaStopa", "visaStopa", "djece", "uzdrzavanih", "invalidnost", "neoporezivo", "obustave", "kodDrugih", "napomena"];
  expect(prije.bruto).toBeGreaterThan(0);
  for (const r of await popis(ana.kolacic)) for (const k of skriveno) expect(r).not.toHaveProperty(k);

  const { id: radnikId, sifra, ime, prezime, oib, zaposlenOd, tjedniSati } = prije, osnovno = { id: radnikId, sifra, ime, prezime, oib, zaposlenOd, tjedniSati };
  const kadrovski = { spol: "Ž", ugovor: "neodredeno", odmorDana: 25, prijenos: {}, uvjerenja: [] };
  expect((await spremi({ ...osnovno, radnoMjesto: "Voditeljica", kadrovski }, ana.kolacic)).status).toBe(200);
  const { radnoMjesto, bruto, opcina, djece, adresa } = (await popis(sef)).find((r) => r.id === radnikId);
  expect({ radnoMjesto, bruto, opcina, djece, adresa }).toEqual({ radnoMjesto: "Voditeljica", bruto: prije.bruto, opcina: prije.opcina, djece: prije.djece, adresa: undefined });
  expect((await zovi(`${t}/kadrovska/radnici/${radnikId}`, { kolacic: ana.kolacic })).json.podaci.odmorDana).toBe(25);
  const placa = { opcina: "01333", opcinaRada: "01333", bruto: 1, nizaStopa: 2000, visaStopa: 3000, drugiStup: true, porezna: true, djece: 0, uzdrzavanih: 0, invalidnost: "ne" };
  expect(await spremi({ ...osnovno, placa }, ana.kolacic)).toMatchObject({ status: 403, json: { poruka: "Modul Plaće i isplate nije uključen" } });
  expect((await spremi({ ...osnovno, ime: "Krivo", kadrovski: { ...kadrovski, ugovor: "odredeno" } }, ana.kolacic)).status).not.toBe(200);
  expect((await popis(sef)).find((r) => r.id === radnikId).ime).toBe(ime);

  const novi = { sifra: "99", ime: "Nova", prezime: "Osoba", oib: "12345678903", zaposlenOd: "2026-01-01", tjedniSati: 40 }, uobicajeno = () => zovi(`${t}/place/uobicajeno?mjesec=2026-06`, { kolacic: sef });
  const { json } = await spremi(novi, ana.kolacic);
  expect((await uobicajeno()).json.poruka).toBe("Radnik 99 nema podatke za plaću. Upišite ih na ekranu Osobe");
  expect((await spremi({ ...novi, id: json.id, placa: { ...placa, bruto: 200_000 } }, sef)).status).toBe(200);
  expect((await uobicajeno()).json).toContainEqual(expect.objectContaining({ radnikId: json.id, bruto: 200_000 }));
}, 20000);

test("osobe koje nisu zaposlene na istom su popisu, a ne ulaze u plaće ni evidencije", async () => {
  const id = await tvrtka({ proba: true }), t = `/tvrtke/${id}`, cita = async (put: string) => (await zovi(`${t}${put}`, { kolacic: sef })).json as any[], spremi = (tijelo: object) => zovi(`${t}/radnici`, { tijelo, kolacic: sef });
  const osoba_ = { sifra: "50", ime: "Vanja", prezime: "Vanjski", oib: "12345678903", uloge: ["suradnik"], email: "vanja@example.com" };
  const { json: nova } = await spremi({ ...osoba_, isplata: { iban: "HR1210010051863000160", opcina: "01333" } });
  expect((await cita("/osobe")).find((o) => o.id === nova.id)).toMatchObject({ ...osoba_, iban: "HR1210010051863000160", opcina: "01333", potvrden: true });
  for (const put of ["/radnici", "/kadrovska", "/kadrovska/vrijeme/2026-06", "/putni/radnici", "/place/uobicajeno?mjesec=2026-06"]) expect(JSON.stringify(await cita(put))).not.toContain(nova.id);
  expect((await spremi({ ...osoba_, sifra: "51", kadrovski: { ugovor: "neodredeno", odmorDana: 20, prijenos: {}, uvjerenja: [] } })).status).not.toBe(200);

  expect((await spremi({ ...osoba_, id: nova.id, zaposlenOd: "2026-06-01", tjedniSati: 40 })).status).toBe(200);
  expect((await cita("/radnici")).find((o) => o.id === nova.id)).toMatchObject({ iban: "HR1210010051863000160", opcina: "01333", bruto: 0 });
  expect((await spremi({ ...osoba_, id: nova.id })).status).toBe(200);
  const { id: r, sifra, ime, prezime, oib } = (await cita("/radnici"))[0];
  expect((await spremi({ id: r, sifra, ime, prezime, oib })).json.poruka).toContain("ostaje zaposlena");
}, 20000);

test("gotov kontni plan nudi se tvrtki, a učitava ga samo tko smije knjižiti", async () => {
  const id = await tvrtka(), ana = await osoba("ana"), put = `/tvrtke/${id}/konta/plan`;
  await zovi(`/korisnici/${ana.id}/pristup`, { tijelo: { tvrtkaId: id, razina: "predlaze" }, kolacic: sef });
  expect((await zovi(put, { tijelo: { plan: "poduzetnici", samoPregled: false }, kolacic: ana.kolacic })).status).toBe(403);
  expect((await zovi(put, { tijelo: { samoPregled: false }, kolacic: sef })).status).toBe(400);
  expect((await zovi(put, { tijelo: { samoPregled: true, datoteka: { naziv: "plan.csv", sadrzaj: Buffer.from("1000;Račun").toString("base64") } }, kolacic: sef })).json).toMatchObject({ novih: 1 });
  expect((await zovi(`/tvrtke/${id}/konta`, { kolacic: sef })).json).toEqual([]);
  const { json } = await zovi(put, { tijelo: { plan: "poduzetnici", samoPregled: false }, kolacic: sef });
  expect((await zovi(`/tvrtke/${id}/konta`, { kolacic: sef })).json).toHaveLength(json.novih);
  expect((await zovi(`/tvrtke/${id}/konta/skupine`, { kolacic: sef })).json.planovi).toEqual([{ id: "poduzetnici", naziv: "Aldov kontni plan za poduzetnike" }]);
  const skola = await tvrtka({ naziv: "Škola", vrsta: "proracunski" });
  expect((await zovi(`/tvrtke/${skola}/konta/skupine`, { kolacic: sef })).json.planovi).toEqual([]);
});

test("kalendar: rokovi po klijentu, a označava i podsjeća samo tko smije knjižiti", async () => {
  const { id } = (await zovi("/tvrtke", { tijelo: { naziv: "Kalendar d.o.o." }, kolacic: sef })).json, K = `/tvrtke/${id}/kalendar`, godina = `${K}?od=2027-01-01&do=2027-12-31`;
  const { id: ana } = (await zovi("/korisnici", { tijelo: { ime: "Ana", korisnickoIme: "ana", lozinka: LOZINKA, mojaLozinka: LOZINKA }, kolacic: sef })).json;
  await zovi(`/korisnici/${ana}/pristup`, { tijelo: { tvrtkaId: id, razina: "cita" }, kolacic: sef });
  const cita = samoPar((await zovi("/prijava", { tijelo: { korisnickoIme: "ana", lozinka: LOZINKA } })).kolacic);
  const vrste = async () => new Set((await zovi(godina, { kolacic: cita })).json.rokovi.map((r: { vrsta: string }) => r.vrsta));

  expect((await zovi(godina, { kolacic: cita })).json).toMatchObject({ zadane: true, postavke: { oblik: "dobit", dodatne: ["predujam"] } });
  expect((await zovi(`${K}/postavke`, { tijelo: { oblik: "dohodak", dodatne: ["hok", "inozemni"] }, kolacic: sef })).status).toBe(200);
  expect((await zovi(godina, { kolacic: cita })).json).toMatchObject({ zadane: false, postavke: { oblik: "dohodak", dodatne: ["hok"] } });
  expect((await vrste()).has("doh")).toBe(true);
  expect((await vrste()).has("pd")).toBe(false);

  const tijelo = { kljuc: "doh:2026", obavljen: true };
  expect((await zovi(`${K}/obavljeno`, { tijelo, kolacic: cita })).status).toBe(403);
  expect((await zovi(`${K}/podsjetnici`, { tijelo: { datum: "2027-03-01", tekst: "Nazvati" }, kolacic: cita })).status).toBe(403);
  expect((await zovi(`${K}/obavljeno`, { tijelo, kolacic: sef })).status).toBe(200);
  const { id: podsjetnik } = (await zovi(`${K}/podsjetnici`, { tijelo: { datum: "2027-03-01", tekst: "Nazvati" }, kolacic: sef })).json;
  expect((await zovi(godina, { kolacic: cita })).json).toMatchObject({ obavljeno: [{ kljuc: "doh:2026", ime: "Šef" }], podsjetnici: [{ tekst: "Nazvati", upisao: "Šef" }] });
  expect([(await zovi(`${K}/podsjetnici/${podsjetnik}/obrisi`, { tijelo: {}, kolacic: sef })).status, (await zovi(`${K}/podsjetnici/${podsjetnik}/obrisi`, { tijelo: {}, kolacic: sef })).status]).toEqual([200, 422]);
  expect((await zovi(`${K}?od=2020-01-01&do=2027-12-31`, { kolacic: cita })).status).toBe(400);
});
