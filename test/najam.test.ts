import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { Knjige } from "../src/knjige.ts";
import { novosti } from "../src/novosti.ts";
import { rokovi as rokoviKlijenta } from "../src/rokovi.ts";
import { alatiZa } from "../src/server/alati.ts";
import { izvediRadnju } from "../src/server/izvedi.ts";
import { radnje } from "../src/server/radnje.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import { izracunajNajam, type Najam, najamninaZaMjesec, type Nekretnina, type NoviUgovor, obvezeNajma, porezNaNajam, type Primitak, provjeriNekretninu, provjeriPrimitak, provjeriUgovor, stanjeUgovora, type Turizam, type Ugovor } from "../src/najam.ts";

const ID = "00000000-0000-4000-8000-000000000001", zapis = { predlozio: "Ana", potvrdeno: true };
const stan = (x: Partial<Nekretnina> = {}): Nekretnina => ({ id: "n1", naziv: "Stan", vrsta: "stan", mjesto: "Zagreb", mojUdio: 10_000, ...zapis, ...x });
const ugovor = (x: Partial<Ugovor> = {}): Ugovor => ({ id: ID, nekretninaId: "n1", najmoprimac: "Iva", sklopljen: "2026-01-10", od: "2026-01-16", najamnina: 62_000, danPlacanja: 10, ovjeren: false, promjene: [], ...zapis, ...x });
const uplata = (datum: string, iznos: number, x: Partial<Primitak> = {}): Primitak => ({ id: `${datum}${iznos}`, vrsta: "najamnina", zaId: ID, datum, iznos, ...zapis, ...x });
const turizam = (x: Partial<Turizam> = {}): Turizam => ({ odobreno: "2024-05-02", jedinica: "krevet", kategorija: "II", obroci: false, godine: [{ godina: 2024, kreveti: 4, pomocni: 2, pausal: 9_000, pristojba: 600 }], ...x });
const najam = (x: Partial<Najam> = {}): Najam => ({ nekretnine: [stan()], ugovori: [], primici: [], ...x });
const rokovi = (n: Najam, godina: number) => obvezeNajma(n, `${godina}-01-01`, `${godina}-12-31`).map((o) => [o.kljuc, o.datum, o.iznos]);

test("porez na najamninu je 8,4 % nakon 30 % izdataka, i samo na dio suvlasnika", () => {
  expect(porezNaNajam(50_000, 10_000, 2026)).toEqual({ primici: 50_000, izdaci: 15_000, dohodak: 35_000, porez: 4_200 });
  expect(porezNaNajam(50_000, 5_000, 2026)).toMatchObject({ primici: 25_000, porez: 2_100 });
  expect(porezNaNajam(50_000, 10_000, 2020).porez).toBeNull();
});

test("nepun mjesec i nova najamnina računaju se po danima", () => {
  const u = ugovor({ do: "2026-04-15", promjene: [{ od: "2026-03-17", iznos: 93_000 }] });
  expect(["2025-12", "2026-01", "2026-02", "2026-03", "2026-04", "2026-05"].map((m) => najamninaZaMjesec(u, m))).toEqual([0, 32_000, 62_000, 32_000 + 45_000, 46_500, 0]);
});

test("uplate zatvaraju najstarije mjesece, a dug je tek nakon dospijeća", () => {
  const p = [uplata("2026-02-01", 32_000), uplata("2026-03-01", 50_000), uplata("2026-03-02", 99_999, { potvrdeno: false })];
  expect(stanjeUgovora(ugovor(), p, "2026-03-10")).toMatchObject({ dug: 12_000, kasniOd: "2026-02-10", preplaceno: 0 });
  expect(stanjeUgovora(ugovor(), p, "2026-03-11")).toMatchObject({ dug: 74_000 });
  expect(stanjeUgovora(ugovor(), p, "2026-01-20").mjeseci).toEqual([{ mjesec: "2026-01", dospijece: "2026-01-16", iznos: 32_000, placeno: 32_000 }]);
  expect(stanjeUgovora(ugovor({ danPlacanja: 31 }), [], "2026-02-28").mjeseci[1]!.dospijece).toBe("2026-02-28");
  expect(stanjeUgovora(ugovor(), [uplata("2026-01-16", 100_000)], "2026-02-01")).toMatchObject({ dug: 0, kasniOd: null, preplaceno: 68_000 });
});

test("ugovor se prijavljuje u osam dana, osim kad ga je ovjerio bilježnik, a porez plaća svaki mjesec", () => {
  const n = najam({ ugovori: [ugovor({ do: "2026-03-31", promjene: [{ od: "2026-03-01", iznos: 70_000 }] })] }), bez = ID.replaceAll("-", "");
  expect(rokovi(n, 2026)).toEqual([
    [`najam-prijava:${bez}`, "2026-01-18", null], ["najam-porez:2026-01", "2026-02-02", 2_688], ["najam-porez:2026-02", "2026-03-02", 5_208],
    [`najam-prijava:${bez}-260301`, "2026-03-09", null], ["najam-porez:2026-03", "2026-03-31", 5_880]]);
  for (const o of obvezeNajma(n, "2026-01-01", "2026-12-31")) expect(o.kljuc).toMatch(/^[a-z0-9-]+:[\w-]{1,40}$/);
  expect(rokovi(najam({ ugovori: [ugovor({ ovjeren: true, do: "2026-01-31" })] }), 2026).map((x) => x[0])).toEqual(["najam-porez:2026-01"]);
  expect(rokovi(najam({ ugovori: [ugovor({ potvrdeno: false })] }), 2026)).toEqual([]);
});

test("turistički paušal po krevetu u četiri rate, pristojba i članarina jednom ili u tri obroka", () => {
  const n = (x: Partial<Turizam> = {}) => najam({ nekretnine: [stan({ turizam: turizam(x) })] });
  expect(rokovi(n(), 2026)).toEqual([["tz2:2025", "2026-01-15", null], ["turizam-porez:2026-T1", "2026-03-31", 9_000], ["turizam-porez:2026-T2", "2026-06-30", 9_000],
    ["tz-pausal:2026-07", "2026-07-31", 3_600 + 2_986], ["turizam-porez:2026-T3", "2026-09-30", 9_000], ["turizam-porez:2026-T4", "2026-12-31", 9_000]]);
  expect(rokovi(n({ obroci: true }), 2026).filter(([k]) => String(k).startsWith("tz-")).map(([, d, i]) => [d, i])).toEqual([["2026-07-31", 2_195], ["2026-08-31", 2_195], ["2026-09-30", 2_196]]);
  expect(izracunajNajam(n(), 2026)).toMatchObject({ ukupnoTurizam: { porez: 36_000, dohodak: 300_000 }, upozorenja: [] });
});

test("prva godina: prijava u osam dana, cijela tromjesečja i članarina do kraja godine", () => {
  const n = najam({ nekretnine: [stan({ turizam: turizam({ odobreno: "2026-05-02", godine: [{ godina: 2026, kreveti: 4, pomocni: 0, pausal: 10_000, pristojba: 600 }] }) })] });
  expect(rokovi(n, 2026)).toEqual([["turizam-prijava:n1", "2026-05-10", null], ["tz-pausal:2026-07", "2026-07-31", 2_400], ["turizam-porez:2026-T3", "2026-09-30", 10_000], ["turizam-porez:2026-T4", "2026-12-31", 10_000], ["tz-pausal:2026-12", "2026-12-31", 2_388]]);
  const kasnije = najam({ nekretnine: [stan({ turizam: turizam({ odobreno: "2027-01-01" }) })] });
  expect(rokovi(kasnije, 2027).some(([k]) => String(k).startsWith("turizam-prijava"))).toBe(false);
});

test("bez odluke vrijedi zakonski iznos, koji je od 2027. viši", () => {
  const n = najam({ nekretnine: [stan({ turizam: turizam({ godine: [{ godina: 2024, kreveti: 2, pomocni: 0, pristojba: 600 }] }) })] });
  expect([2026, 2027].map((g) => izracunajNajam(n, g).ukupnoTurizam.porez)).toEqual([27_000, 30_000]);
  expect(izracunajNajam(n, 2024).ukupnoTurizam.porez).toBeNull();
  const star = najam({ nekretnine: [stan({ turizam: turizam() })] });
  expect([izracunajNajam(star, 2026).upozorenja.length, izracunajNajam(star, 2027).upozorenja]).toEqual([0, ["Stan: paušal od 90,00 eura izvan je raspona za 2027., od 100,00 do 200,00. Provjerite ima li općina ili grad novu odluku."]]);
});

test("provizija platforme nosi PDV do kraja idućeg mjeseca, a primici preko praga upozorenje", () => {
  const p = (datum: string, vrsta: Primitak["vrsta"], iznos: number) => uplata(datum, iznos, { vrsta, zaId: "n1", oznaka: "1" });
  const n = najam({ nekretnine: [stan({ turizam: turizam() })], primici: [p("2026-07-03", "gost", 6_000_100), p("2026-07-05", "provizija", 10_000), p("2026-07-20", "provizija", 5_000)] });
  expect(rokovi(n, 2026).find(([k]) => k === "provizija-pdv:2026-07")).toEqual(["provizija-pdv:2026-07", "2026-08-31", 3_750]);
  const g = izracunajNajam(n, 2026);
  expect(g.turizam[0]).toMatchObject({ promet: 6_000_100, provizije: 15_000 });
  expect(g.upozorenja).toEqual(["Računi gostima prelaze 60.000,00 eura u godini. Paušal i oslobođenje od PDV-a tada prestaju."]);
});

test("ograničenja, nepotvrđeni zapisi i zbroj godine", () => {
  const n = najam({ nekretnine: [stan({ turizam: turizam({ godine: [{ godina: 2024, kreveti: 21, pomocni: 0, pausal: 9_000, pristojba: 1 }] }) })], ugovori: [ugovor({ do: "2026-02-28" }), ugovor({ id: "b", potvrdeno: false })], primici: [uplata("2026-02-03", 32_000)] });
  const g = izracunajNajam(n, 2026);
  expect(g.ukupnoNajam).toEqual({ primici: 94_000, izdaci: 28_200, dohodak: 65_800, porez: 2_688 + 5_208 });
  expect(g.najam).toMatchObject([{ ugovoreno: 94_000, naplaceno: 32_000 }]);
  expect(g.upozorenja).toEqual(["Potvrdu čeka još zapisa: 1. Nisu u izračunu.", "Paušalno se oporezuje najviše 20 kreveta. Iznad toga dohodak se utvrđuje prema poslovnim knjigama."]);
});

test("neispravni podaci se odbijaju", () => {
  const u = (x: Partial<NoviUgovor>) => () => provjeriUgovor(ugovor(x));
  expect(u({ do: "2025-01-01" })).toThrow("završiti");
  expect(u({ najamnina: 0 })).toThrow("najamninu");
  expect(u({ promjene: [{ od: "2026-01-16", iznos: 1 }] })).toThrow("unutar trajanja");
  expect(() => provjeriNekretninu(stan({ mojUdio: 0 }))).toThrow("Udio");
  expect(() => provjeriNekretninu(stan({ turizam: turizam({ godine: [] }) }))).toThrow("broj kreveta");
  expect(() => provjeriPrimitak(uplata("2026-02-02", 100), "2026-02-01")).toThrow("budućnosti");
  expect(() => provjeriPrimitak(uplata("2026-02-02", 100, { vrsta: "gost" }), "2026-03-01")).toThrow("broj računa");
});

let mapa: string, ured: SqliteUred, k: Knjige, ana: string, agent: string, klijent: string;
beforeEach(async () => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  [ana, agent, klijent] = [await ured.dodajKorisnika("Ana", "osoba"), await ured.dodajKorisnika("Claude", "agent"), await ured.dodajTvrtku({ naziv: "Žana Čačić", vrsta: "pojedinac" })];
  await ured.dajPristup(ana, klijent);
  await ured.dajPristup(agent, klijent, "predlaze");
  k = await ured.knjige(ana, klijent);
});
afterEach(async () => { await ured.zatvori(); rmSync(mapa, { recursive: true }); });
const alat = async (ime: string, x: object = {}) => (await alatiZa(ured, { id: agent, ime: "Claude", vrsta: "agent", administrator: false } as any).pozovi(ime, { tvrtkaId: klijent, ...x })) as any;
const osoba = async (ime: string, x: object = {}) => (await izvediRadnju(ured, { id: ana, ime: "Ana", vrsta: "osoba", administrator: true } as any, radnje.find((r) => r.ime === ime)!, { tvrtkaId: klijent, ...x })) as any;
const APARTMAN = { naziv: "Apartman", vrsta: "stan", mjesto: "Split", turizam: { odobreno: "2025-05-02", jedinica: "krevet", kategorija: "I", godine: [{ godina: 2025, kreveti: 4, pausal: 199.08, pristojba: 7.5 }] } };
const NAJMOPRIMAC = { najmoprimac: "Iva Ivić", oib: "12345678903", sklopljen: "2026-01-10", od: "2026-02-01", najamnina: 650.5, danPlacanja: 10, ovjeren: false };

test("agent predlaže u eurima, potvrđuje osoba, i to nekretninu prije ugovora i uplata", async () => {
  const { nekretnine: [n] } = await alat("nekretnine_predlozi", { nekretnine: [APARTMAN] }), { ugovori: [u] } = await alat("ugovori_najma_predlozi", { ugovori: [{ nekretninaId: n, ...NAJMOPRIMAC }] });
  const { najamnine: [p] } = await alat("najamnine_predlozi", { najamnine: [{ ugovorId: u, datum: "2026-02-05", iznos: 650.5, referenca: "R-1" }] }), { racuni: [r] } = await alat("gosti_predlozi", { racuni: [{ nekretninaId: n, vrsta: "gost", datum: "2026-07-01", oznaka: "1/2026", iznos: 420 }] });
  await expect(alat("najamnine_predlozi", { najamnine: [{ ugovorId: u, datum: "2026-02-05", iznos: 1, referenca: "R-1" }] })).rejects.toThrow("R-1 već je upisana");
  await expect(alat("najamnine_predlozi", { najamnine: [{ ugovorId: n, datum: "2026-02-05", iznos: 1 }] })).rejects.toThrow("ne postoji");
  expect(await alat("najam_godina", { godina: 2026 })).toMatchObject({ najam: [], turizam: [], obveze: [], upozorenja: ["Potvrdu čeka još zapisa: 4. Nisu u izračunu."] });
  await expect(k.potvrdiNajam([n], agent)).rejects.toMatchObject({ code: "KN002" });
  await expect(k.potvrdiNajam([u], ana)).rejects.toThrow("Prvo potvrdite nekretninu");
  await osoba("najam_potvrdi", { zapisi: [r, p, u, n] });
  const popis = await alat("najam_popis");
  expect(popis).toMatchObject({ nekretnine: [{ naziv: "Apartman", mojUdio: 100, turizam: { godine: [{ pausal: 199.08, pomocni: 0 }] } }], ugovori: [{ najamnina: 650.5, potvrdeno: true }], primici: [{ iznos: 650.5 }, { iznos: 420 }] });
  expect([popis.ugovori[0].oib, (await osoba("najam_popis")).ugovori[0].oib]).toEqual([undefined, "12345678903"]);
  const g = await alat("najam_godina", { godina: 2026 });
  expect(g).toMatchObject({ ukupnoNajam: { primici: 7_155.5, porez: 601.04 }, ukupnoTurizam: { primici: 420, porez: 796.32, dohodak: 6_636 }, upozorenja: [] });
  expect(g.obveze.find((o: any) => o.vrsta === "turizam-porez").iznos).toBe(199.08);
  await expect(osoba("najam_obrisi", { zapisId: n })).rejects.toThrow("Prvo obrišite");
  for (const zapisId of [p, r, u, n]) await osoba("najam_obrisi", { zapisId });
  expect(await k.najam()).toEqual({ nekretnine: [], ugovori: [], primici: [] });
});

test("nepotpun prijedlog čeka dopunu, a izmjena mijenja samo poslano", async () => {
  expect(await alat("nekretnine_predlozi", { nekretnine: [{ naziv: "Stan", vrsta: "stan" }] })).toMatchObject({ nekretnine: [], zaDopunu: [{ nedostaje: ["mjesto"] }] });
  const { id: n } = await osoba("nekretnina_spremi", { naziv: "Stan", vrsta: "stan", mjesto: "Osijek", mojUdio: 5_000 }), { id: u } = await osoba("ugovor_najma_spremi", { nekretninaId: n, ...NAJMOPRIMAC, najamnina: 65_050 });
  const { id: p } = await osoba("najamnina_spremi", { ugovorId: u, datum: "2026-02-05", iznos: 100 });
  await expect(osoba("gost_spremi", { nekretninaId: n, vrsta: "gost", datum: "2026-07-01", oznaka: "1", iznos: 100 })).rejects.toThrow("prvo upišite podatke o turističkom najmu");
  await alat("izmjena_predlozi", { radnja: "ugovor_najma_spremi", ulaz: { id: u, najamnina: 700 }, razlog: "Aneks" });
  await alat("izmjena_predlozi", { radnja: "najamnina_spremi", ulaz: { id: p, iznos: 650.5 }, razlog: "Ispravak" });
  for (const i of await k.izmjene()) await osoba("izmjena_odobri", { izmjenaId: i.id, verzija: (await osoba("izmjena_pregledaj", { izmjenaId: i.id })).verzija });
  expect(await k.najam()).toMatchObject({ nekretnine: [{ mojUdio: 5_000 }], ugovori: [{ najamnina: 70_000, najmoprimac: "Iva Ivić", oib: "12345678903", potvrdeno: true }], primici: [{ iznos: 65_050, zaId: u, vrsta: "najamnina" }] });
});

test("odbačena nekretnina odnosi i ono što joj pripada", async () => {
  const { nekretnine: [n] } = await alat("nekretnine_predlozi", { nekretnine: [APARTMAN] }), { ugovori: [u] } = await alat("ugovori_najma_predlozi", { ugovori: [{ nekretninaId: n, ...NAJMOPRIMAC }] });
  await alat("najamnine_predlozi", { najamnine: [{ ugovorId: u, datum: "2026-02-05", iznos: 1 }] });
  await alat("gosti_predlozi", { racuni: [{ nekretninaId: n, vrsta: "provizija", datum: "2026-07-01", iznos: 42 }] });
  const redovi = await k.prijedloziModula();
  expect(redovi.map((r) => [r.ekran, r.koliko])).toEqual([["najmovi", 2], ["nekretnine", 1], ["turizam", 1]]);
  const { ekran, dio, oznaka, predlozioId, koliko } = redovi[1]!;
  await osoba("prijedlog_odbaci", { ekran, dio, oznaka, predlozioId, koliko });
  expect(await k.najam()).toEqual({ nekretnine: [], ugovori: [], primici: [] });
});

test("kalendar i novosti znaju iznose, a označeno više ne podsjeća", async () => {
  const { id: n } = await osoba("nekretnina_spremi", { naziv: "Stan", vrsta: "stan", mjesto: "Osijek" });
  await osoba("ugovor_najma_spremi", { nekretninaId: n, ...NAJMOPRIMAC, najamnina: 50_000, ovjeren: true, do: "2026-05-31" });
  const zadano = { vrsta: "pojedinac" as const, nedostupni: [], kalendar: { oblik: "dobit" as const, dodatne: [] } };
  expect(await rokoviKlijenta(k, zadano, "2026-04-01", "2026-04-30")).toEqual([{ kljuc: "najam-porez:2026-04", vrsta: "najam-porez", datum: "2026-04-30", za: "2026-04", iznos: 4_200, put: "najam" }]);
  expect(await rokoviKlijenta(k, { ...zadano, nedostupni: ["najam"] }, "2026-04-01", "2026-04-30")).toEqual([]);
  const sada = () => novosti(k, { danas: "2026-04-25", nedostupni: [] });
  expect(await sada()).toEqual([
    { vrsta: "najam-kasni", koliko: 1, iznos: 150_000 }, { vrsta: "najam-rok", kljuc: "najam-porez:2026-04", obveza: "najam-porez", rok: "2026-04-30", iznos: 4_200 }, { vrsta: "najam-istjece", id: expect.any(String), najmoprimac: "Iva Ivić", do: "2026-05-31" }]);
  await osoba("rok_oznaci", { kljuc: "najam-porez:2026-04", obavljen: true });
  expect((await sada()).map((x) => x.vrsta)).toEqual(["najam-kasni", "najam-istjece"]);
});
