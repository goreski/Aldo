import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { Knjige } from "../src/knjige.ts";
import { napuniProracunskog } from "../src/proba.ts";
import { izvrsenje, pravilo, rasporediPoPravilima, spremiPlan } from "../src/proracun.ts";
import { alatiZa } from "../src/server/alati.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import { pripremiZakljucna } from "../src/zakljucak.ts";

let mapa: string, ured: SqliteUred, k: Knjige, ana: string, agent: string, skola: string;
beforeEach(async () => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  [ana, agent, skola] = [await ured.dodajKorisnika("Ana", "osoba"), await ured.dodajKorisnika("Claude", "agent"), await ured.dodajTvrtku({ naziv: "Škola", vrsta: "proracunski" })];
  await ured.dajPristup(ana, skola);
  await ured.dajPristup(agent, skola, "predlaze");
  k = await ured.knjige(ana, skola);
  await k.dodajKonta(["1112", "2322", "3221", "3223", "3911", "4221", "6711", "92211", "92221"].map((broj) => ({ broj, naziv: `Konto ${broj}` })));
  await k.spremiPostavkeProracuna({ izvori: [{ sifra: "11", naziv: "Opći prihodi" }, { sifra: "31", naziv: "Vlastiti" }], aktivnosti: [{ sifra: "A1", naziv: "Redovna" }], pravila: [{ konto: "322", izvor: "11", aktivnost: "A1" }] });
});
afterEach(async () => {
  expect(await k.provjeri()).toEqual([]);
  await ured.zatvori();
  rmSync(mapa, { recursive: true });
});

const knjizi = (datum: string, duguje: string, potrazuje: string, iznos: number) => k.proknjizi({ datum, opis: "Proba", isprava: "R-1", predlozioId: ana, odobrioId: ana, stavke: [{ konto: duguje, duguje: iznos }, { konto: potrazuje, potrazuje: iznos }] });
const dio = (izvor: string, iznos: number) => ({ izvor, aktivnost: "A1", iznos });
const krsi = (p: Promise<unknown>, code: string, tekst = "") => expect(p).rejects.toMatchObject({ code, message: expect.stringContaining(tekst) });
const zovi = async (ime: string, u: object) => (await alatiZa(ured, { id: agent, ime: "Claude", vrsta: "agent", administrator: false } as any).pozovi(ime, { tvrtkaId: skola, ...u })) as any;

test("najdulji početak konta određuje pravilo", () => {
  const p = [{ konto: "3", izvor: "11", aktivnost: "a" }, { konto: "322", izvor: "31", aktivnost: "b" }];
  expect([pravilo(p, "3221")?.izvor, pravilo(p, "3111")?.izvor, pravilo(p, "4221")]).toEqual(["31", "11", undefined]);
});

test("izvršenje po najužem redu plana, s podijeljenom stavkom i rezultatom po skupinama", async () => {
  await k.donesiPlan(await spremiPlan(k, { godina: 2026, naziv: "Plan", redovi: [{ ...dio("11", 100_000), konto: "322" }, { ...dio("11", 40_000), konto: "3223" }, { ...dio("11", 200_000), konto: "671" }] }, ana), ana);
  await knjizi("2026-01-10", "1112", "6711", 150_000);
  await knjizi("2026-01-11", "3221", "2322", 30_000);
  const { id } = await knjizi("2026-01-12", "3223", "2322", 10_001);
  const oprema = await knjizi("2026-01-13", "4221", "2322", 5_000);
  expect(await rasporediPoPravilima(k, 2026, ana)).toBe(2);
  expect(await rasporediPoPravilima(k, 2026, ana)).toBe(0);
  await k.rasporedi([{ temeljnicaId: id, rb: 1, dijelovi: [dio("11", 6_000), dio("31", 4_001)] }, { temeljnicaId: oprema.id, rb: 1, dijelovi: [dio("31", 5_000)] }], ana, ana);
  const i = await izvrsenje(k, 2026);
  expect(i.redovi.map((r) => [r.konto, r.izvor, r.plan, r.izvrseno])).toEqual([["322", "11", 100_000, 30_000], ["322", "31", 0, 4_001], ["3223", "11", 40_000, 6_000], ["422", "31", 0, 5_000], ["671", null, 0, 150_000], ["671", "11", 200_000, 0]]);
  expect(i.rezultat).toEqual({ poslovanje: 109_999, nefinancijska: -5_000, financijska: 0, ukupno: 104_999 });
  expect(i).toMatchObject({ nerasporedeno: 1, upozorenja: [expect.stringContaining("još stavki: 1"), expect.stringContaining("nema odgovarajući red")] });
});

test("zbroj, oznake i zaključeno razdoblje čuvaju raspored", async () => {
  const { id } = await knjizi("2026-01-11", "3221", "2322", 1_000), r = (dijelovi: ReturnType<typeof dio>[]) => k.rasporedi([{ temeljnicaId: id, rb: 1, dijelovi }], ana, ana);
  await krsi(r([dio("11", 999)]), "KN004", "Zbroj");
  await krsi(r([]), "KN004", "Zbroj");
  await krsi(k.rasporedi([{ temeljnicaId: id, rb: 1, dijelovi: [dio("11", 1_000)] }], agent, agent), "KN002");
  await krsi(zovi("raspored_predlozi", { stavke: [{ temeljnicaId: id, rb: 1, dijelovi: [{ izvor: "99", aktivnost: "A1", iznos: 10 }] }] }).catch((e) => { throw e.cause; }), "KN004", "99 ne postoji");
  await r([dio("11", 1_000)]);
  await r([dio("31", 1_000)]);
  await k.zakljuci("2026-01-31", ana);
  await krsi(r([dio("11", 1_000)]), "KN001");
});

test("ispravak iznosa briše raspored samo promijenjenih stavki", async () => {
  const { id } = await knjizi("2026-01-11", "3221", "2322", 1_000), t = (await k.temeljnica(id))!;
  await k.rasporedi([{ temeljnicaId: id, rb: 1, dijelovi: [dio("31", 1_000)] }], ana, ana);
  await k.ispraviIznose({ temeljnicaId: id, verzija: 0, razlog: "x", ispravioId: ana, iznosi: t.stavke.map((s) => ({ duguje: s.duguje * 2, potrazuje: s.potrazuje * 2 })) });
  expect(await izvrsenje(k, 2026)).toMatchObject({ nerasporedeno: 1 });
  await k.rasporedi([{ temeljnicaId: id, rb: 1, dijelovi: [dio("31", 2_000)] }], ana, ana);
  expect(await izvrsenje(k, 2026)).toMatchObject({ nerasporedeno: 0, redovi: [{ izvor: "31", izvrseno: 2_000 }] });
});

test("storno iste godine nestaje, a iz iduće nosi raspored izvorne stavke", async () => {
  const [a, b] = [await knjizi("2025-12-01", "3221", "2322", 1_000), await knjizi("2025-12-02", "3221", "2322", 500)];
  await rasporediPoPravilima(k, 2025, ana);
  await k.storniraj({ temeljnicaId: b.id, datum: "2025-12-03", razlog: "Krivo", odobrioId: ana });
  const s = await k.storniraj({ temeljnicaId: a.id, datum: "2026-01-05", razlog: "Krivo", odobrioId: ana });
  expect((await izvrsenje(k, 2025)).redovi).toEqual([{ izvor: "11", aktivnost: "A1", konto: "322", plan: 0, izvrseno: 1_000 }]);
  expect(await izvrsenje(k, 2026)).toMatchObject({ nerasporedeno: 0, redovi: [{ izvor: "11", izvrseno: -1_000 }] });
  await krsi(k.rasporedi([{ temeljnicaId: s.id, rb: 1, dijelovi: [dio("11", -1_000)] }], ana, ana), "KN004", "Storno");
});

test("zaključna knjiženja ne ulaze u izvršenje", async () => {
  await knjizi("2025-05-01", "3221", "2322", 1_000);
  const prije = await izvrsenje(k, 2025), p = await pripremiZakljucna(k, { naDan: "2025-12-31", konta: ["3", "6"], dobit: "92211", gubitak: "92221" });
  await k.proknjizi({ ...p!, predlozioId: ana, odobrioId: ana });
  expect(await izvrsenje(k, 2025)).toEqual(prije);
});

test("agent predlaže u eurima, a raspored i plan potvrđuje osoba", async () => {
  await knjizi("2026-01-11", "3221", "2322", 12_345);
  const [s] = await zovi("proracun_stavke", { godina: 2026 });
  expect(s).toMatchObject({ konto: "3221", iznos: 123.45, potvrdeno: false, dijelovi: null });
  const prijedlog = { stavke: [{ temeljnicaId: s.temeljnicaId, rb: s.rb, dijelovi: [{ izvor: "31", aktivnost: "A1", iznos: 123.45 }] }] };
  await zovi("raspored_predlozi", prijedlog);
  expect(await zovi("proracun_izvrsenje", { godina: 2026 })).toMatchObject({ nerasporedeno: 1, redovi: [{ izvor: null, izvrseno: 123.45 }] });
  expect(await rasporediPoPravilima(k, 2026, ana)).toBe(0);
  await k.rasporedi([{ temeljnicaId: s.temeljnicaId, rb: s.rb, dijelovi: [dio("31", 12_345)] }], ana, ana);
  await expect(zovi("raspored_predlozi", prijedlog)).rejects.toThrow("mijenja samo osoba");
  expect(await zovi("proracun_stavke", { godina: 2026 })).toEqual([]);
  expect(await zovi("proracun_stavke", { godina: 2026, konto: "32" })).toHaveLength(1);

  const plan = { godina: 2026, naziv: "Plan 2026.", redovi: [{ izvor: "31", aktivnost: "A1", konto: "322", iznos: 1000 }] };
  const { id } = await zovi("plan_predlozi", plan);
  await expect(zovi("plan_predlozi", { ...plan, redovi: [plan.redovi[0], plan.redovi[0]] })).rejects.toThrow("dvaput");
  await expect(zovi("plan_predlozi", { ...plan, redovi: [{ ...plan.redovi[0], konto: "92" }] })).rejects.toThrow("razredima");
  expect((await izvrsenje(k, 2026)).plan).toBeNull();
  await krsi(k.donesiPlan(id, agent), "KN002");
  await k.donesiPlan(id, ana);
  await krsi(k.donesiPlan(id, ana), "KN003");
  await krsi(k.obrisiPlan(id), "KN003");
  const drugi = await spremiPlan(k, { ...plan, naziv: "I. izmjena", redovi: [{ ...dio("31", 50_000), konto: "322" }] }, ana);
  await k.donesiPlan(drugi, ana);
  expect(await zovi("proracun_izvrsenje", { godina: 2026 })).toMatchObject({ plan: "I. izmjena", redovi: [{ plan: 500, izvrseno: 123.45 }] });
  expect((await k.planovi(2026)).map((p) => p.verzija)).toEqual([2, 1]);
});

test("podaci za probu", async () => {
  const id = await ured.dodajTvrtku({ naziv: "Proba", vrsta: "proracunski" });
  await ured.dajPristup(ana, id);
  const p = await ured.knjige(ana, id);
  await napuniProracunskog(p, ana, "Proba", "2026-12-22");
  const i = await izvrsenje(p, 2026);
  expect(i.nerasporedeno).toBe(13);
  expect(i.rezultat.ukupno).toBe(i.redovi.reduce((a, r) => a + ("67".includes(r.konto[0]!) ? r.izvrseno : -r.izvrseno), 0));
  expect(await p.provjeri()).toEqual([]);
});
