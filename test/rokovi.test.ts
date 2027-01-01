import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { type OKlijentu, moguceDodatne, OPISI, PRAVILA, rokovi, rokoviPravila } from "../src/rokovi.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";

const klijent = (x: Partial<OKlijentu> = {}): OKlijentu => ({ vrsta: "tvrtka", uSustavuPdv: true, nedostupni: [], kalendar: { oblik: "dobit", dodatne: [] }, ...x });
const popis = (k: OKlijentu, od: string, doDatuma: string) => rokoviPravila(k, od, doDatuma).map((r) => `${r.datum} ${r.kljuc}`).sort();
const jednom = (k: OKlijentu, vrsta: string, g = 2027) => rokoviPravila(k, `${g}-01-01`, `${g}-12-31`).filter((r) => r.vrsta === vrsta);

test("društvo na dobit: travanj, lipanj i prosinac 2027.", () => {
  const k = klijent({ nedostupni: ["place", "fakturiranje"] });
  expect(popis(k, "2027-01-01", "2027-12-31")).toEqual(["2027-04-30 gfi-statistika:2026", "2027-04-30 pd:2026", "2027-04-30 zakljucenje:2026", "2027-06-30 gfi-objava:2026", "2027-12-31 popis:2027"]);
});
test("rok s neradnog dana prelazi u idući mjesec i nađe se samo ondje", () => {
  const k = klijent({ kalendar: { oblik: "dobit", dodatne: ["predujam"] } }), samo = (od: string, d: string) => rokoviPravila(k, od, d).filter((r) => r.vrsta === "predujam-dobit");
  expect(samo("2027-01-01", "2027-01-31")).toEqual([]);
  expect(samo("2027-02-01", "2027-02-27")).toEqual([{ kljuc: "predujam-dobit:2026-12", vrsta: "predujam-dobit", datum: "2027-02-01", propisan: "2027-01-31", za: "2026-12", put: "porez-na-dobit" }]);
  expect(jednom(k, "predujam-dobit")).toHaveLength(12);
});
test("gdje pomicanje nije potvrđeno, ostaje propisani dan", () => {
  expect(jednom(klijent({ vrsta: "proracunski" }), "fiskalna")).toMatchObject([{ datum: "2027-02-28", za: "2026" }]);
  expect(jednom(klijent({ vrsta: "pojedinac" }), "joppd-kapitalni")).toMatchObject([{ datum: "2027-03-01", propisan: "2027-02-28" }]);
});
test("proračunski korisnik predaje za tromjesečja i godinu, a poreza na dobit nema", () => {
  const r = popis(klijent({ vrsta: "proracunski", nedostupni: ["place", "fakturiranje", "porezi"] }), "2027-01-01", "2027-12-31");
  expect(r).toEqual(["2027-02-01 proracun-godisnji:2026", "2027-02-08 proracun-objava:2026", "2027-02-28 fiskalna:2026", "2027-04-15 proracun-tromjesecni:2027-T1", "2027-07-15 proracun-tromjesecni:2027-T2", "2027-10-15 proracun-tromjesecni:2027-T3"]);
});
test("obrt na dohodak ima svoje rokove, a dodatne obveze samo kad su uključene", () => {
  const k = klijent({ uSustavuPdv: false, nedostupni: ["place"], kalendar: { oblik: "dohodak", dodatne: ["hok", "eu"] } });
  expect([...new Set(rokoviPravila(k, "2027-01-01", "2027-12-31").map((r) => r.vrsta))].sort()).toEqual(["doh", "doprinosi", "hok"]);
  expect(jednom(k, "hok").map((r) => r.kljuc)).toEqual(["hok:2027-02", "hok:2027-05", "hok:2027-08", "hok:2027-11"]);
  expect(moguceDodatne("tvrtka", "dobit")).toEqual(["eu", "predujam", "turisticka", "hgk", "hok"]);
  expect(moguceDodatne("pojedinac", "dobit")).toEqual(["inozemni", "olaksice"]);
});
test("bez modula i bez PDV-a nema ni njihovih rokova", () => {
  expect(rokoviPravila(klijent({ nedostupni: ["financijsko", "fakturiranje", "place", "porezi"] }), "2027-01-01", "2027-12-31")).toEqual([]);
  expect(jednom(klijent({ uSustavuPdv: false }), "naplate")).toEqual([]);
});
test("porez na potrošnju: obrazac do 20., uplata do kraja mjeseca, samo ugostitelju", () => {
  const samo = (k: OKlijentu) => popis(k, "2027-02-01", "2027-02-28").filter((r) => r.includes("potrosnja"));
  expect(samo(klijent({ potrosnja: true, uSustavuPdv: false }))).toEqual(["2027-02-20 potrosnja:2027-01", "2027-02-28 potrosnja-uplata:2027-01"]);
  expect([samo(klijent()), samo(klijent({ potrosnja: true, nedostupni: ["fakturiranje"] }))]).toEqual([[], []]);
});
test("svako pravilo ima izvor, a ključevi se u godini ne ponavljaju", () => {
  expect(Object.values(OPISI).filter((o) => !o.naziv || !o.izvor || !o.adresa.startsWith("https://"))).toEqual([]);
  for (const vrsta of ["tvrtka", "proracunski", "pojedinac"] as const) for (const oblik of ["dobit", "dohodak"] as const) {
    const r = rokoviPravila(klijent({ vrsta, kalendar: { oblik, dodatne: moguceDodatne(vrsta, oblik) } }), "2026-01-01", "2028-12-31").map((x) => x.kljuc);
    expect(new Set(r).size).toBe(r.length);
    expect(r.every((x) => /^[a-z0-9-]+:[\w-]{1,40}$/.test(x))).toBe(true);
  }
  expect(Object.keys(PRAVILA).length).toBeGreaterThan(20);
});

test("knjige pamte oznake, podsjetnike i postavke, a zaključen PDV vidi se sam", async () => {
  const mapa = mkdtempSync(join(tmpdir(), "aldo-")), ured = new SqliteUred(mapa);
  try {
    const osoba = await ured.dodajKorisnika("Ana", "osoba"), id = await ured.dodajTvrtku({ naziv: "Proba" });
    await ured.dajPristup(osoba, id);
    const k = await ured.knjige(osoba, id), godina = { od: "2026-01-01", do: "2026-12-31" };
    expect(await k.postavkeKalendara()).toBeNull();
    await k.spremiPostavkeKalendara({ oblik: "dohodak", dodatne: ["hok"] });
    await k.spremiPostavkeKalendara({ oblik: "dobit", dodatne: ["hgk"] });
    expect(await k.postavkeKalendara()).toEqual({ oblik: "dobit", dodatne: ["hgk"] });

    const p = await k.dodajPodsjetnik({ datum: "2026-12-28", tekst: "Nazvati banku" }, osoba);
    expect(await k.podsjetnici(godina)).toEqual([{ id: p, datum: "2026-12-28", tekst: "Nazvati banku", upisao: "Ana" }]);
    await k.oznaciRok(`podsjetnik:${p}`, osoba);
    await k.oznaciRok("pd:2026", osoba);
    await k.oznaciRok("pd:2026", osoba);
    expect((await k.obavljeniRokovi()).map((o) => [o.kljuc, o.ime])).toEqual([["pd:2026", "Ana"], [`podsjetnik:${p}`, "Ana"]]);
    expect([await k.obrisiPodsjetnik(p), await k.obrisiPodsjetnik(p)]).toEqual([true, false]);
    await k.oznaciRok("pd:2026", null);
    expect(await k.obavljeniRokovi()).toEqual([]);

    const s = { ...k, postavke: async () => ({ uSustavuPdv: true }), stanje: async () => ({ prviDatum: "2026-11-01" }), pdvPrijave: async (r: string) => (r === "2026-11" ? [{}] : []), place: async () => [{ redovi: [{}], storniran: false, datumIsplate: "2026-12-24" }], isplate: async () => [] } as never;
    const r = await rokovi(s, { vrsta: "tvrtka", nedostupni: ["financijsko", "fakturiranje"], kalendar: { oblik: "dobit", dodatne: [] } }, "2026-12-16", "2027-02-01");
    expect(r.map((x) => [x.datum, x.kljuc, !!x.zakljucen])).toEqual([["2026-12-28", "joppd:2026-12-24", false], ["2026-12-31", "pdv:2026-11", true], ["2027-01-15", "joppd-15:2026-12", false], ["2027-02-01", "pdv:2026-12", false]]);
  } finally { await ured.zatvori(); rmSync(mapa, { recursive: true }); }
});
