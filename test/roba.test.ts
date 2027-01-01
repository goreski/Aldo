import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { Knjige, Pravilo } from "../src/knjige.ts";
import { izdajRacun, zaprimiRacun } from "../src/racuni.ts";
import { type NoviRobni, proknjiziNacrt, proknjiziRobni, racuniBezRobe, stanjeZaliha } from "../src/roba.ts";
import { alatiZa } from "../src/server/alati.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";

let mapa: string, ured: SqliteUred, k: Knjige, osoba: string, agent: string, tvrtka: string, glavno: string, ducan: string, stolac: string, stol: string;
beforeEach(async () => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  [osoba, agent, tvrtka] = [await ured.dodajKorisnika("Ana", "osoba"), await ured.dodajKorisnika("Claude", "agent"), await ured.dodajTvrtku({ naziv: "Primjer d.o.o." })];
  await ured.dajPristup(osoba, tvrtka);
  await ured.dajPristup(agent, tvrtka, "predlaze");
  k = await ured.knjige(osoba, tvrtka);
  await k.dodajKonta(["1000", "1201", "1400", "2200", "2400", "6500", "6600", "6610", "7100", "7110", "7510", "7800", "9000"].map((broj) => ({ broj, naziv: `Konto ${broj}` })));
  const konta = { kontoNabave: "6500", kontoTroska: "7100", kontoManjka: "7110", kontoViska: "7800" };
  [glavno, ducan] = [await k.spremiSkladiste({ naziv: "Glavno", konto: "6600", ...konta }), await k.spremiSkladiste({ naziv: "Dućan", konto: "6610", ...konta })];
  const artikl = (naziv: string) => k.spremiArtikl({ naziv, jm: "kom", cijena: 1_000_000, pdv: "25", kpd: "31.00.11", aktivan: true, zaliha: true });
  [stolac, stol] = [await artikl("Stolac"), await artikl("Stol")];
});
afterEach(async () => {
  expect(await k.provjeri()).toEqual([]);
  await ured.zatvori();
  rmSync(mapa, { recursive: true });
});

const krsi = (p: Promise<unknown>, code: Pravilo, tekst = "") => expect(p).rejects.toMatchObject({ code, message: expect.stringContaining(tekst) });
const knjizi = (n: Partial<NoviRobni> & Pick<NoviRobni, "vrsta" | "datum" | "stavke">) => proknjiziRobni(k, osoba, { skladisteId: glavno, ...n });
const primka = (datum: string, kolicina: number, vrijednost: number, vise: Partial<NoviRobni> = {}) => knjizi({ vrsta: "primka", datum, stavke: [{ artiklId: stolac, kolicina, vrijednost }], ...vise });
const izdatnica = (datum: string, kolicina: number, vise: Partial<NoviRobni> = {}) => knjizi({ vrsta: "izdatnica", datum, stavke: [{ artiklId: stolac, kolicina }], ...vise });
const stanje = async (naDan = "2030-12-31") => (await stanjeZaliha(k, naDan)).redovi.map((r) => [r.skladiste, r.naziv, r.kolicina, r.vrijednost]);
const salda = async () => Object.fromEntries((await k.brutoBilanca({ od: "2030-12-31", do: "2030-12-31" })).filter((r) => r.saldo).map((r) => [r.konto, r.saldo]));

test("prosječna cijena, zavisni troškovi i glavna knjiga se slažu do centa", async () => {
  await primka("2026-01-10", 3000, 10_000);
  await primka("2026-01-20", 4000, 20_001, { zavisni: 1_000 });
  expect(await stanje()).toEqual([["Glavno", "Stolac", 7000, 31_001]]);
  await izdatnica("2026-02-01", 2000);
  expect(await stanje()).toEqual([["Glavno", "Stolac", 5000, 22_144]]);
  expect(await salda()).toEqual({ "6500": -31_001, "6600": 22_144, "7100": 8_857 });
  await izdatnica("2026-02-02", 5000);
  expect(await stanje()).toEqual([]);
  expect(await salda()).toEqual({ "6500": -31_001, "7100": 31_001 });
  expect(await stanje("2026-01-15")).toEqual([["Glavno", "Stolac", 3000, 10_000]]);
  expect((await stanjeZaliha(k, "2026-12-31")).upozorenja).toEqual([]);
});

test("zavisni troškovi dijele se po vrijednosti i ništa se ne izgubi", async () => {
  const { id } = await knjizi({ vrsta: "primka", datum: "2026-01-10", zavisni: 100, stavke: [{ artiklId: stolac, kolicina: 1000, vrijednost: 100 }, { artiklId: stol, kolicina: 1000, vrijednost: 100 }, { artiklId: stol, kolicina: 1000, vrijednost: 100 }] });
  const v = (await k.robni(id))!.stavke.map((s) => s.vrijednost);
  expect(v.reduce((a, b) => a + b)).toBe(400);
  expect(v.every((x) => x === 133 || x === 134)).toBe(true);
});

test("ne može se izdati više nego što ima, ni upisati dokument unatrag", async () => {
  await primka("2026-01-10", 3000, 9_000);
  await krsi(izdatnica("2026-01-11", 4000), "KN004", "ima 3 kom, a treba 4");
  await krsi(knjizi({ vrsta: "izdatnica", datum: "2026-01-11", stavke: [{ artiklId: stolac, kolicina: 2000 }, { artiklId: stolac, kolicina: 2000 }] }), "KN004", "ima 1 kom");
  await krsi(izdatnica("2026-01-09", 1000), "KN004", "kasnijim datumom");
  await krsi(izdatnica("2026-01-11", 1000, { skladisteId: ducan }), "KN004");
  await krsi(primka("2026-01-12", 1000, -500), "KN004", "isti predznak");
  await krsi(knjizi({ vrsta: "izdatnica", datum: "2026-01-12", stavke: [{ artiklId: stolac, kolicina: 1000, vrijednost: 5 }] }), "KN004", "računa Aldo");
  expect((await k.robniDokumenti({ od: "2026-01-01", do: "2026-12-31" })).map((d) => d.oznaka)).toEqual(["1/2026"]);
  await k.zakljuci("2026-01-31", osoba);
  await krsi(izdatnica("2026-01-20", 1000), "KN001");
});

test("premještaj između skladišta nosi vrijednost, a na istom kontu nema temeljnice", async () => {
  await primka("2026-01-10", 3000, 10_000);
  const { id } = await knjizi({ vrsta: "premjestaj", datum: "2026-01-11", uSkladisteId: ducan, stavke: [{ artiklId: stolac, kolicina: 1000 }] });
  expect(await stanje()).toEqual(expect.arrayContaining([["Glavno", "Stolac", 2000, 6_667], ["Dućan", "Stolac", 1000, 3_333]]));
  expect(await salda()).toEqual({ "6500": -10_000, "6600": 6_667, "6610": 3_333 });
  expect(await k.robni(id)).toMatchObject({ vrijednost: 3_333, temeljnica: "2/2026" });
  const trece = await k.spremiSkladiste({ naziv: "Treće", konto: "6600", kontoNabave: "6500", kontoTroska: "7100", kontoManjka: "7110", kontoViska: "7800" });
  const bez = await knjizi({ vrsta: "premjestaj", datum: "2026-01-12", uSkladisteId: trece, stavke: [{ artiklId: stolac, kolicina: 1000 }] });
  expect((await k.robni(bez.id))!.temeljnica).toBeNull();
  await krsi(knjizi({ vrsta: "premjestaj", datum: "2026-01-12", uSkladisteId: glavno, stavke: [{ artiklId: stolac, kolicina: 1000 }] }), "KN004", "različita");
  await k.ponistiRobni(bez.id, osoba, "2026-01-12", "Pogreška");
  expect((await stanje()).length).toBe(2);
  expect((await stanjeZaliha(k, "2026-12-31")).upozorenja).toEqual([]);
});

test("inventura knjiži manjak i višak, a početno stanje ne dira glavnu knjigu", async () => {
  await k.proknjizi({ datum: "2026-01-01", opis: "Početno stanje", isprava: "PS", predlozioId: osoba, odobrioId: osoba, stavke: [{ konto: "6600", duguje: 30_000 }, { konto: "9000", potrazuje: 30_000 }] });
  expect((await stanjeZaliha(k, "2026-01-01")).upozorenja).toEqual([expect.stringContaining("6600")]);
  await knjizi({ vrsta: "pocetno", datum: "2026-01-01", stavke: [{ artiklId: stolac, kolicina: 10_000, vrijednost: 10_000 }, { artiklId: stol, kolicina: 2000, vrijednost: 20_000 }] });
  expect((await stanjeZaliha(k, "2026-01-01")).upozorenja).toEqual([]);
  const { id } = await knjizi({ vrsta: "inventura", datum: "2026-12-31", stavke: [{ artiklId: stolac, kolicina: 8000 }, { artiklId: stol, kolicina: 3000 }] });
  expect(await stanje()).toEqual([["Glavno", "Stol", 3000, 30_000], ["Glavno", "Stolac", 8000, 8_000]]);
  expect(await salda()).toMatchObject({ "6600": 38_000, "7110": 2_000, "7800": -10_000 });
  expect((await k.robni(id))!.podaci.brojano).toHaveLength(2);
  const ista = await knjizi({ vrsta: "inventura", datum: "2026-12-31", stavke: [{ artiklId: stolac, kolicina: 8000 }] });
  expect(await k.robni(ista.id)).toMatchObject({ temeljnica: null, stavke: [] });
  await krsi(knjizi({ vrsta: "inventura", datum: "2026-12-31", stavke: [{ artiklId: stolac, kolicina: 1 }, { artiklId: stolac, kolicina: 1 }] }), "KN004", "dvaput");
});

test("poništava se samo zadnji dokument, i kad se stornira njegova temeljnica", async () => {
  const p = await primka("2026-01-10", 3000, 9_000), i = await izdatnica("2026-01-11", 1000);
  await krsi(k.ponistiRobni(p.id, osoba, "2026-01-12", "Pogreška"), "KN005", "novijih");
  const t = (await k.temeljnice({ od: "2026-01-01", do: "2026-12-31" }, { preskoci: 0, koliko: 10 })).temeljnice.find((x) => x.opis.startsWith("Izdatnica"))!;
  await k.storniraj({ temeljnicaId: t.id, datum: "2026-01-12", razlog: "Pogreška", odobrioId: osoba });
  expect((await k.robni(i.id))!.ponisten).toBe(true);
  expect(await stanje()).toEqual([["Glavno", "Stolac", 3000, 9_000]]);
  await k.ponistiRobni(p.id, osoba, "2026-01-12", "Pogreška");
  expect(await stanje()).toEqual([]);
  expect(await salda()).toEqual({});
  await krsi(k.ponistiRobni(p.id, osoba, "2026-01-12", "Opet"), "KN005");
  expect((await primka("2026-01-13", 1000, 500)).oznaka).toBe("2/2026");
});

test("računi vode na primku i izdatnicu, a povrat robe ide po prosječnoj cijeni", async () => {
  await k.spremiPostavke({ naziv: "Primjer d.o.o.", oib: "12345678903", adresa: "Ulica 1", postanskiBroj: "10000", mjesto: "Zagreb", iban: "HR1210010051863000160", uSustavuPdv: true, poNaplati: false, prostor: "1", uredaj: "1", rokPlacanja: 15,
    konta: { kupci: "1201", dobavljaci: "2200", prihod: "7510", banka: "1000", pdv: { 25: "2400", 13: "2400", 5: "2400" }, pretporez: { 25: "1400", 13: "1400", 5: "1400" } } });
  const partnerId = await k.dodajPartnera({ naziv: "Namještaj d.o.o.", adresa: "Ulica 2", postanskiBroj: "10000", mjesto: "Zagreb" });
  const ulazni = (await zaprimiRacun(k, osoba, { partnerId, oznaka: "R-1", datum: "2026-01-10", datumKnjizenja: "2026-01-10", dospijece: "2026-01-20", stavke: [{ opis: "Stolci", konto: "6500", osnovica: 9_000, pdv: "25", pdvIznos: 2_250, odbitakPosto: 100 }] })).id;
  expect(await racuniBezRobe(k)).toMatchObject([{ racunId: ulazni, smjer: "ulazni", vrijednost: 9_000, stavke: [{ opis: "Stolci", vrijednost: 9_000 }] }]);
  const prijevoz = (await zaprimiRacun(k, osoba, { partnerId, oznaka: "P-1", datum: "2026-01-10", datumKnjizenja: "2026-01-10", dospijece: "2026-01-20", stavke: [{ opis: "Prijevoz", konto: "6500", osnovica: 500, pdv: "25", pdvIznos: 125, odbitakPosto: 100 }] })).id;
  expect(await racuniBezRobe(k)).toHaveLength(2);
  await krsi(primka("2026-01-10", 2000, 6_000, { racunId: ulazni, zavisni: 500, zavisniRacunId: ulazni }), "KN004", "zavisnih");
  await primka("2026-01-10", 2000, 6_000, { racunId: ulazni, zavisni: 500, zavisniRacunId: prijevoz });
  expect(await racuniBezRobe(k)).toHaveLength(1);
  expect((await racuniBezRobe(k))[0]!.vrijednost).toBe(3_000);
  await primka("2026-01-11", 1000, 3_000, { racunId: ulazni });
  expect(await racuniBezRobe(k)).toEqual([]);
  const stavke = [{ naziv: "Stolac", jm: "kom", kolicina: 2000, cijena: 1_000_000, pdv: "25" as const, kpd: "31.00.11", artiklId: stolac }, { naziv: "Dostava", jm: "kom", kolicina: 1000, cijena: 100_000, pdv: "25" as const, kpd: "49.41.19" }];
  const izlazni = (await izdajRacun(k, osoba, { partnerId, datum: "2026-01-15", dospijece: "2026-01-30", stavke })).id;
  expect(await racuniBezRobe(k)).toMatchObject([{ racunId: izlazni, smjer: "izlazni", stavke: [{ artiklId: stolac, kolicina: 2000 }] }]);
  await krsi(primka("2026-01-15", 1000, 1, { racunId: izlazni }), "KN004", "ne može ići");
  await izdatnica("2026-01-15", 2000, { racunId: izlazni });
  expect(await racuniBezRobe(k)).toEqual([]);
  const ispravak = (await izdajRacun(k, osoba, { partnerId, datum: "2026-01-20", dospijece: "2026-01-30", ispravlja: izlazni, stavke: [{ ...stavke[0]!, kolicina: -1000 }] })).id;
  expect((await racuniBezRobe(k))[0]!.stavke[0]!.kolicina).toBe(-1000);
  await izdatnica("2026-01-20", -1000, { racunId: ispravak });
  expect(await stanje()).toEqual([["Glavno", "Stolac", 2000, 6_334]]);
});

test("kad robe nema, povrat ide po zadnjoj poznatoj cijeni", async () => {
  await krsi(izdatnica("2026-01-09", -1000), "KN004", "nema nabavne cijene");
  await primka("2026-01-10", 2000, 6_000);
  await izdatnica("2026-01-11", 2000);
  await izdatnica("2026-01-12", -1000);
  expect(await stanje()).toEqual([["Glavno", "Stolac", 1000, 3_000]]);
});

test("agent predlaže u eurima, a knjiži osoba", async () => {
  const a = alatiZa(ured, { id: agent, ime: "Claude", vrsta: "agent", administrator: false } as any), zovi = async (ime: string, u: object) => (await a.pozovi(ime, { tvrtkaId: tvrtka, ...u })) as any;
  await expect(zovi("roba_proknjizi", {})).rejects.toThrow("roba_predlozi");
  await zovi("roba_predlozi", { dokumenti: [
    { vrsta: "primka", datum: "2026-01-10", skladisteId: glavno, stavke: [{ artiklId: stolac, kolicina: 2.5, vrijednost: 75.5 }, { novi: { naziv: "Lampa", jm: "kom", cijena: 19.9, pdv: "25" }, kolicina: 1, vrijednost: 10 }] },
    { vrsta: "izdatnica", datum: "2026-01-11", skladisteId: glavno, stavke: [{ novi: { naziv: "Lampa", jm: "kom", cijena: 19.9, pdv: "25" }, kolicina: 1 }] },
  ] });
  expect(await stanje()).toEqual([]);
  const [prvi, drugi] = await k.robniNacrti();
  expect(prvi).toMatchObject({ predlozio: "Claude", stavke: [{ kolicina: 2500, vrijednost: 7_550 }, { novi: { cijena: 199_000 } }] });
  await proknjiziNacrt(k, osoba, prvi!.id);
  await proknjiziNacrt(k, osoba, drugi!.id);
  expect((await k.artikli()).filter((a) => a.naziv === "Lampa")).toHaveLength(1);
  expect(await k.robniNacrti()).toEqual([]);
  expect(await zovi("zalihe_stanje", { naDan: "2026-12-31" })).toMatchObject({ redovi: [{ naziv: "Stolac", kolicina: 2.5, vrijednost: 75.5, prosjecna: 30.2 }], upozorenja: [] });
  expect(await zovi("roba_kartica", { artiklId: stolac })).toMatchObject([{ kolicina: 2.5, stanjeKolicine: 2.5, vrijednostStanja: 75.5 }]);
});
