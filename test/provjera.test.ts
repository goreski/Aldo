import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { NaProvjeri } from "../src/dopune.ts";
import { napuniProbu } from "../src/proba.ts";
import { izvediRadnju } from "../src/server/alati.ts";
import { radnje } from "../src/server/radnje.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import type { Korisnik } from "../src/ured.ts";

vi.stubGlobal("location", { hash: "" });
vi.stubGlobal("history", { state: null, replaceState() {} });
vi.stubGlobal("addEventListener", () => {});
const { poredaj, sljedeci } = await import("../web/src/slijed.ts");

let mapa: string, ured: SqliteUred, osoba: string, agent: string, tvrtkaId: string;
const zovi = async (korisnik: string, ime: string, u: object = {}): Promise<any> => {
  const tko = (await ured.korisnici()).find((x) => x.id === korisnik) ?? { id: korisnik, ime: "Claude", vrsta: "agent" } as Korisnik;
  return izvediRadnju(ured, tko, radnje.find((r) => r.ime === ime)!, { tvrtkaId, ...u });
};
beforeEach(async () => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  osoba = await ured.dodajKorisnika("Ana", "osoba");
  agent = await ured.dodajKorisnika("Claude", "agent");
  tvrtkaId = await ured.dodajTvrtku({ naziv: "Primjer d.o.o." });
  await ured.dajPristup(osoba, tvrtkaId);
  await ured.dajPristup(agent, tvrtkaId, "predlaze");
  await napuniProbu(await ured.knjige(osoba, tvrtkaId), osoba, "Primjer d.o.o.", "2026-12-20");
});
afterEach(async () => { await ured.zatvori(); rmSync(mapa, { recursive: true }); });

const stavka = (osnovica: number) => ({ opis: "Papir", konto: "4010", osnovica, pdv: "25", pdvIznos: osnovica / 4, odbitakPosto: 100 });
const racun = (oznaka: string, osnovica: number, jos: object = {}) => ({ partner: "P", oznaka, datum: "2026-12-18", datumKnjizenja: "2026-12-18", dospijece: "2027-01-10", stavke: [stavka(osnovica)], ...jos });
const paket = async (naziv: string, ulazniRacuni: object[], predaj = true): Promise<string> => {
  const { paketId } = await zovi(agent, "paket_otvori", { naziv });
  await zovi(agent, "paket_dodaj", { paketId, partneri: [{ oznaka: "P", naziv: "Hosting d.o.o.", oib: "69435151530" }], ulazniRacuni });
  if (predaj) await zovi(agent, "paket_predaj", { paketId });
  return paketId;
};
const popis = (): Promise<NaProvjeri> => zovi(osoba, "prijedlozi_modula");

test("paket se prepoznaje po računu, iznosu i pitanju, a broj odgovara popisu", async () => {
  const prije = (await popis()).paketi.length;
  await paket("Jedan", [racun("H-1", 100, { pitanje: "Je li to reprezentacija?" })]);
  await paket("Dva", [racun("H-2", 100), racun("H-3", 200)]);
  await paket("U izradi", [racun("H-4", 10)], false);
  await zovi(agent, "osobe_predlozi", { osobe: [{ sifra: "V9", ime: "Marko", prezime: "Vanjski", oib: "12345678903", opcina: "01333", uloge: ["suradnik"] }] });
  const n = await popis(), ime = (x: string) => n.paketi.find((p) => p.naziv === x);
  expect(ime("Jedan")).toMatchObject({ jedini: { vrsta: "ulazni", naziv: "Hosting d.o.o.", oznaka: "H-1", datum: "2026-12-18" }, iznos: 12_500, pitanje: "Je li to reprezentacija?" });
  expect(ime("Dva")).toMatchObject({ jedini: null, iznos: 37_500, pitanje: null });
  expect(ime("U izradi")).toMatchObject({ stanje: "priprema" });
  expect(n.paketi).toHaveLength(prije + 3);
  expect(n.moduli).toMatchObject([{ ekran: "osobe", opis: "Marko Vanjski", zapis: expect.any(String), kada: expect.any(String) }]);
  const broj = n.paketi.filter((p) => p.stanje === "predan").length + n.dopune.length + n.izmjene.length + n.moduli.length;
  expect((await zovi(osoba, "na_provjeri"))[tvrtkaId]).toBe(broj);
});

test("riješeno nije među onim što čeka, a najnovije je prvo", async () => {
  const a = await paket("Prvi", [racun("H-1", 100)]), b = await paket("Drugi", [racun("H-2", 100)]);
  await zovi(osoba, "paket_odobri", { paketId: a });
  await zovi(osoba, "paket_odbaci", { paketId: b });
  const { izmjenaId } = await zovi(agent, "izmjena_predlozi", { radnja: "postavke_spremi", ulaz: { rokPlacanja: 30 } });
  await zovi(osoba, "izmjena_odbij", { izmjenaId, komentar: "Ostaje 15" });
  expect((await popis()).paketi.map((p) => p.id)).not.toEqual(expect.arrayContaining([a]));
  const r = await zovi(osoba, "rijeseno_popis");
  expect(r.map((x: { odluceno: string }) => x.odluceno)).toEqual(r.map((x: { odluceno: string }) => x.odluceno).toSorted().reverse());
  expect(r).toEqual(expect.arrayContaining([expect.objectContaining({ id: a, odobreno: true, odlucio: "Ana" }), expect.objectContaining({ id: b, odobreno: false }), expect.objectContaining({ id: izmjenaId, vrsta: "izmjena", odobreno: false, komentar: "Ostaje 15" })]));
});

test("isplate su prve, zatim najstarije, a bez vremena zadnje", () => {
  const r = [{ n: 1, kada: null, rok: null }, { n: 2, kada: "2026-12-02", rok: null }, { n: 3, kada: "2026-12-01", rok: null }, { n: 4, kada: null, rok: "2027-01-10" }, { n: 5, kada: null, rok: "2026-12-30" }];
  expect(poredaj(r).map((x) => x.n)).toEqual([5, 4, 3, 2, 1]);
});

test("nakon odluke slijedi prvi koji još čeka, a s kraja se ide na početak", () => {
  const prije = ["a", "b", "c", "d"];
  expect(sljedeci(prije, "b", ["a", "c", "d"])).toBe("c");
  expect(sljedeci(prije, "b", ["a", "d", "novi"])).toBe("d");
  expect(sljedeci(prije, "d", ["a", "b"])).toBe("a");
  expect(sljedeci(prije, "b", ["novi"])).toBe("novi");
  expect(sljedeci(prije, "b", ["b"])).toBeNull();
});
