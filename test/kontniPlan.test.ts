import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";
import { godisnjiIzvjestaji, POZICIJE, pozicijaKonta, provjeriRaspored } from "../src/izvjestaji.ts";
import { gotoviPlan, planIzTablice, ucitajPlan } from "../src/kontniPlan.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import { procitajTablicu } from "../src/uvoz/tablica.ts";

const plan = gotoviPlan("poduzetnici");
const csv = async (t: string) => planIzTablice(await procitajTablicu("plan.csv", new TextEncoder().encode(t)));

const zaKraj: (() => Promise<void>)[] = [];
afterEach(async () => { for (const f of zaKraj.splice(0)) await f(); });
const noveKnjige = async () => {
  const mapa = mkdtempSync(join(tmpdir(), "aldo-")), ured = new SqliteUred(mapa);
  zaKraj.push(async () => { await ured.zatvori(); rmSync(mapa, { recursive: true }); });
  const osoba = await ured.dodajKorisnika("Računovođa", "osoba"), tvrtka = await ured.dodajTvrtku({ naziv: "Primjer d.o.o." });
  await ured.dajPristup(osoba, tvrtka);
  return { k: await ured.knjige(osoba, tvrtka), osoba };
};

test("gotov plan ima sve razine, bez ponavljanja, a svaki konto ima svoju skupinu", () => {
  const skupine = new Set(plan.skupine.map((s) => s.broj)), svi = [...plan.konta, ...plan.skupine].map((k) => k.broj);
  expect(new Set(svi).size).toBe(svi.length);
  expect(plan.konta.length).toBeGreaterThan(800);
  expect(plan.skupine.filter((s) => s.broj.length === 1)).toHaveLength(10);
  expect(plan.konta.filter((k) => k.broj.length !== 4 || ![1, 2, 3].every((n) => skupine.has(k.broj.slice(0, n))))).toEqual([]);
  expect(new Set(plan.konta.map((k) => k.naziv)).size).toBeGreaterThan(plan.konta.length * 0.9);
});

test("svaki konto gotovog plana ima ispravnu poziciju u izvještajima", () => {
  provjeriRaspored(plan.pozicije);
  const bez = plan.konta.filter((k) => !pozicijaKonta(k.broj, plan.pozicije)).map((k) => k.broj);
  expect(bez.filter((b) => !/^(5|800|804)/.test(b))).toEqual([]);
  const dio = (b: string) => POZICIJE.find((p) => p.id === pozicijaKonta(b, plan.pozicije)?.pozicija)?.dio;
  for (const { broj } of plan.konta.filter((k) => !bez.includes(k.broj)))
    expect([broj, dio(broj)]).toEqual([broj, /^(4|7|803)/.test(broj) ? "rdg" : /^(2|9[0-6]|995)/.test(broj) ? "pasiva" : "aktiva"]);
});

test("učitavanje ne dira postojeća konta, a ponovno učitavanje ne dodaje ništa", async () => {
  const { k, osoba } = await noveKnjige();
  await k.dodajKonta([{ broj: "1000", naziv: "Moj račun" }, { broj: "1220", naziv: "Strani kupci" }, { broj: "7510", naziv: "Prihodi od usluga u zemlji" }]);
  await k.proknjizi({ datum: "2026-03-01", opis: "Usluga", isprava: "1", predlozioId: osoba, odobrioId: osoba, stavke: [{ konto: "1220", duguje: 100 }, { konto: "7510", potrazuje: 100 }] });
  const pozicija = async (konto: string) => (await godisnjiIzvjestaji(k, 2026, "2026-12-31")).konta.find((x) => x.konto === konto)?.pozicija, prije = await pozicija("1220");

  const pregled = await ucitajPlan(k, plan, true);
  expect(await k.konta()).toHaveLength(3);
  expect(pregled).toMatchObject({ novih: plan.konta.length - 3, postojecih: 3 });
  expect(pregled.razliciti.map((r) => [r.broj, r.naziv])).toEqual([["1000", "Moj račun"], ["1220", "Strani kupci"]]);

  await ucitajPlan(k, plan, false);
  const konta = new Map((await k.konta()).map((x) => [x.broj, x.naziv]));
  expect([konta.size, konta.get("1000")]).toEqual([plan.konta.length, "Moj račun"]);
  expect((await k.skupineKonta()).length).toBe(plan.skupine.length);
  expect(await pozicija("1220")).toBe(prije);
  const raspored = await k.rasporedIzvjestaja();
  expect([pozicijaKonta("1221", raspored)?.pozicija, pozicijaKonta("4720", raspored)?.pozicija, pozicijaKonta("4700", raspored)?.pozicija]).toEqual(["aktiva:C.II.1", "rdg:IV.3", "rdg:IV.1"]);
  expect((await ucitajPlan(k, plan, false)).novih).toBe(0);
  expect(await k.rasporedIzvjestaja()).toEqual(raspored);
  expect(await k.provjeri()).toEqual([]);
});

test("konta s prometom su ona na kojima se u razdoblju knjižilo, i kad je knjiženje stornirano", async () => {
  const { k, osoba } = await noveKnjige(), proknjizi = (datum: string, duguje: string, potrazuje: string) => k.proknjizi({ datum, opis: "Proba", isprava: datum, predlozioId: osoba, odobrioId: osoba, stavke: [{ konto: duguje, duguje: 100 }, { konto: potrazuje, potrazuje: 100 }] });
  await k.dodajKonta(["1000", "1220", "4120", "7510", "9000"].map((broj) => ({ broj, naziv: `Konto ${broj}` })));
  await proknjizi("2025-12-31", "1000", "9000");
  await proknjizi("2026-01-01", "1220", "7510");
  const { id } = await proknjizi("2026-12-31", "4120", "1000");
  await k.storniraj({ temeljnicaId: id, datum: "2026-12-31", razlog: "Greška", odobrioId: osoba });
  const uGodini = async (g: number) => (await k.konta({ od: `${g}-01-01`, do: `${g}-12-31` })).map((x) => x.broj);
  expect([await uGodini(2025), await uGodini(2026), await uGodini(2027)]).toEqual([["1000", "9000"], ["1000", "1220", "4120", "7510"], []]);
  expect(await k.konta()).toHaveLength(5);
});

test("klijentov raspored ima prednost pred rasporedom iz plana", async () => {
  const { k } = await noveKnjige();
  await k.spremiRasporedIzvjestaja([{ konto: "47", pozicija: "rdg:IV.7" }]);
  await ucitajPlan(k, plan, false);
  expect(pozicijaKonta("4700", await k.rasporedIzvjestaja())?.pozicija).toBe("rdg:IV.7");
});

test("plan iz datoteke: skupine i konta prepoznaju se po brojevima", async () => {
  const p = await csv("kljuc;naziv\n1;NOVAC I POTRAŽIVANJA\n10;Novac\n100;Računi u bankama\n1000;Račun, glavni\n10001;Račun za plaće\n102;Blagajna\n0;Dugotrajna imovina\n0100;Razvoj");
  expect(p.konta).toEqual([{ broj: "0100", naziv: "Razvoj" }, { broj: "10001", naziv: "Račun za plaće" }, { broj: "102", naziv: "Blagajna" }]);
  expect(p.skupine.map((s) => s.broj)).toEqual(["0", "1", "10", "100", "1000"]);
  expect((await csv("1000 Žiro račun\n1201 Kupci u zemlji")).konta).toHaveLength(2);
});

test("plan iz datoteke: greške se javljaju prije spremanja", async () => {
  await expect(csv("ime;adresa\nAna;Zagreb")).rejects.toThrow("nema konta");
  await expect(csv("1000;Račun\n1000;Blagajna")).rejects.toThrow("dvaput");
  const excel = (redovi: [number, string][]) => () => planIzTablice([{ naziv: "List1", redovi }]);
  expect(excel([[10, "Razvoj"], [10, "Novac"], [1000, "Račun"]])).toThrow("početne nule");
  expect(excel([[1000, "Račun"]])().upozorenja).toHaveLength(1);
});

test("svaka pozicija bilance i RDG-a koju popunjavaju konta ima barem jedan konto u gotovom planu", () => {
  const ima = new Set(plan.konta.flatMap((k) => { const p = pozicijaKonta(k.broj, plan.pozicije); return p ? [p.pozicija, p.suprotno] : []; }));
  expect(POZICIJE.filter((p) => !p.zbroj && !/^rdg:(XIV|XV|XVI|XVII|XVIII|XIX)(\.|$)/.test(p.id) && !ima.has(p.id)).map((p) => p.id)).toEqual([]);
  expect(["4701", "4725", "4726", "8032", "2443"].map((b) => pozicijaKonta(b, plan.pozicije)?.pozicija)).toEqual(["rdg:IV.1", "rdg:IV.3", "rdg:IV.3", "rdg:XII", "pasiva:D.11"]);
});
