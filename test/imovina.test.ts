import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { nabaveBezSredstva, type PodaciSredstva, pripremiAmortizaciju, proknjiziAmortizaciju, proknjiziIzlaz, provjeriSredstvo, registar } from "../src/imovina.ts";
import type { Knjige, Pravilo } from "../src/knjige.ts";
import { zaprimiRacun } from "../src/racuni.ts";
import { alatiZa } from "../src/server/alati.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";

let mapa: string, ured: SqliteUred, k: Knjige, osoba: string, agent: string, tvrtka: string, n = 0;
const KONTA = ["0310", "0319", "0250", "1000", "1400", "2200", "2400", "4300", "4870", "7510", "1201", "9000"];
beforeEach(async () => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  [osoba, agent, tvrtka] = [await ured.dodajKorisnika("Ana", "osoba"), await ured.dodajKorisnika("Claude", "agent"), await ured.dodajTvrtku({ naziv: "Primjer d.o.o." })];
  await ured.dajPristup(osoba, tvrtka);
  await ured.dajPristup(agent, tvrtka, "predlaze");
  k = await ured.knjige(osoba, tvrtka);
  await k.dodajKonta(KONTA.map((broj) => ({ broj, naziv: `Konto ${broj}` })));
});
afterEach(async () => {
  expect(await k.provjeri()).toEqual([]);
  await ured.zatvori();
  rmSync(mapa, { recursive: true });
});

const krsi = (p: Promise<unknown>, code: Pravilo, tekst = "") => expect(p).rejects.toMatchObject({ code, message: expect.stringContaining(tekst) });
const st = (x: Partial<PodaciSredstva> = {}): PodaciSredstva => ({
  inventarniBroj: String(++n), naziv: "Računalo", skupina: "racunala", datumNabave: "2026-01-15", datumUporabe: "2026-01-20", nabavna: 100_000, godisnjaStopa: 5000, konto: "0310", kontoIspravka: "0319", kontoAmortizacije: "4300", ...x,
});
const dodaj = async (x: Partial<PodaciSredstva> = {}) => (await k.spremiSredstva([st(x)], osoba, osoba))[0]!;
const iznosi = async (m: string) => (await pripremiAmortizaciju(k, m)).redovi.map((r) => [r.od, r.do, r.iznos, r.ostaje]);
const knjizi = async (m: string) => proknjiziAmortizaciju(k, osoba, m, (await pripremiAmortizaciju(k, m)).ukupno);
const salda = async (naDan = "2030-12-31") => Object.fromEntries((await k.brutoBilanca({ od: naDan, do: naDan })).filter((r) => r.saldo).map((r) => [r.konto, r.saldo]));
const storniraj = async (vrsta: string, datum = "2030-01-01") => {
  const t = (await k.temeljnice({ od: "2020-01-01", do: "2030-12-31" }, { preskoci: 0, koliko: 200 })).temeljnice.find((x) => x.opis.startsWith(vrsta) && !x.storniranaS)!;
  await k.storniraj({ temeljnicaId: t.id, datum, razlog: "Pogreška", odobrioId: osoba });
};

test("počinje mjesec nakon uporabe i ne otpiše više od nabavne", async () => {
  await dodaj();
  expect(await iznosi("2026-01")).toEqual([]);
  expect(await iznosi("2026-02")).toEqual([["2026-02", "2026-02", 4167, 95833]]);
  expect(await iznosi("2026-12")).toEqual([["2026-02", "2026-12", 45833, 54167]]);
  for (let m = 2; m <= 12; m++) await knjizi(`2026-${String(m).padStart(2, "0")}`);
  expect(await salda()).toEqual({ "4300": 45833, "0319": -45833 });
  await knjizi("2029-06");
  expect((await k.sredstva())[0]!.knjizenja.at(-1)).toMatchObject({ od: "2027-01", do: "2029-06", iznos: 54167 });
  expect(await iznosi("2030-01")).toEqual([]);
  await krsi(knjizi("2030-01"), "KN004", "nema što");
});

test("nastavlja iza drugog programa, a promjena stope vrijedi samo unaprijed", async () => {
  const id = await dodaj({ ranijeOtpisano: 25_000, ranijeDo: "2026-07" });
  expect(await iznosi("2026-08")).toEqual([["2026-08", "2026-08", 4167, 70833]]);
  await knjizi("2026-08");
  await k.spremiSredstva([{ ...st({ ranijeOtpisano: 25_000, ranijeDo: "2026-07", godisnjaStopa: 10_000 }), id }], osoba, osoba);
  expect((await iznosi("2026-09"))[0]![2]).toBe(8334);
  await krsi(k.spremiSredstva([{ ...st({ nabavna: 1, ranijeOtpisano: 25_000, ranijeDo: "2026-07" }), id }], osoba, osoba), "KN003", "ne mijenjaju");
});

test("dio amortizacije koji se porezno ne priznaje", async () => {
  await dodaj({ skupina: "auto", nabavna: 10_800_000, godisnjaStopa: 2000 });
  await dodaj({ skupina: "ostalo", nabavna: 120_000, godisnjaStopa: 4000 });
  await dodaj({ skupina: "racunala", nabavna: 120_000, godisnjaStopa: 10_000 });
  expect((await pripremiAmortizaciju(k, "2026-02")).redovi.map((r) => [r.iznos, r.nepriznato])).toEqual([[180_000, 90_000], [4_000, 2_000], [10_000, 0]]);
});

test("prodaja obračuna mjesec izlaza i isknjiži sredstvo, a storno sve vraća", async () => {
  await k.proknjizi({ datum: "2026-01-15", opis: "Nabava", isprava: "1", stavke: [{ konto: "0310", duguje: 100_000 }, { konto: "9000", potrazuje: 100_000 }], predlozioId: osoba, odobrioId: osoba });
  const sredstvoId = await dodaj(), izlaz = (datum: string, konto?: string) => proknjiziIzlaz(k, osoba, { sredstvoId, datum, razlog: "prodaja", konto });
  await knjizi("2026-06");
  await krsi(izlaz("2026-05-10", "4870"), "KN004", "obračunata do 06/2026");
  await krsi(izlaz("2026-08-10"), "KN004", "neotpisanu vrijednost od 708,33");
  await izlaz("2026-08-10", "4870");
  expect(await salda()).toEqual({ "4300": 29167, "4870": 70833, "9000": -100_000 });
  expect(await registar(k, "2026-08-31")).toMatchObject({ upozorenja: [], sredstva: [{ isknjizeno: "2026-08-10", sadasnja: 0 }] });
  expect(await registar(k, "2026-07-31")).toMatchObject({ upozorenja: [], sredstva: [{ isknjizeno: null, sadasnja: 79167, ispravak: 20833 }] });
  await krsi(izlaz("2026-09-10", "4870"), "KN004", "više nije u uporabi");
  expect(await iznosi("2026-12")).toEqual([]);
  await krsi(storniraj("Amortizacija"), "KN005", "kasnija");
  await storniraj("Prodaja", "2026-08-10");
  await storniraj("Amortizacija", "2026-06-30");
  expect(await salda()).toEqual({ "0310": 100_000, "9000": -100_000 });
  expect((await iznosi("2026-08"))[0]).toEqual(["2026-02", "2026-08", 29167, 70833]);
  await krsi(k.obrisiSredstvo(sredstvoId), "KN003");
});

test("popis se slaže s knjigom i kad je amortizacija tog mjeseca knjižena s kasnijim datumom", async () => {
  await k.proknjizi({ datum: "2026-01-15", opis: "Nabava", isprava: "1", stavke: [{ konto: "0310", duguje: 100_000 }, { konto: "9000", potrazuje: 100_000 }], predlozioId: osoba, odobrioId: osoba });
  const sredstvoId = await dodaj();
  await knjizi("2026-06");
  await proknjiziIzlaz(k, osoba, { sredstvoId, datum: "2026-06-10", razlog: "rashod", konto: "4870" });
  for (const dan of ["2026-06-09", "2026-06-10", "2026-06-30"]) expect((await registar(k, dan)).upozorenja).toEqual([]);
});

test("u obračunu nema sredstava koja nisu u uporabi, zemljišta ni nepotvrđenih", async () => {
  await dodaj({ datumUporabe: undefined });
  await dodaj({ skupina: "bez-amortizacije", godisnjaStopa: 0, konto: "0250", kontoIspravka: undefined, kontoAmortizacije: undefined });
  const [id] = await k.spremiSredstva([st()], agent);
  expect(await pripremiAmortizaciju(k, "2026-12")).toMatchObject({ redovi: [], nepotvrdeno: 1 });
  await expect(k.potvrdiSredstva([id!], agent)).rejects.toMatchObject({ code: "KN002" });
  await k.potvrdiSredstva([id!], osoba);
  expect(await iznosi("2026-02")).toHaveLength(1);
  await krsi(k.spremiSredstva([{ ...st(), id }], agent), "KN003");
  await krsi(k.spremiSredstva([st({ inventarniBroj: "X" }), st({ inventarniBroj: "X" })], osoba, osoba), "KN008");
  expect(await k.sredstva()).toHaveLength(3);
});

test("neispravni podaci se odbijaju", () => {
  const konta = new Set(KONTA), krivo = (x: Partial<PodaciSredstva>, t: string) => expect(() => provjeriSredstvo(st(x), konta)).toThrow(t);
  provjeriSredstvo(st(), konta);
  krivo({ datumUporabe: "2026-01-01" }, "prije nabave");
  krivo({ kontoIspravka: undefined }, "ispravka");
  krivo({ ranijeOtpisano: 5 }, "zadnji obračunati");
  krivo({ ranijeOtpisano: 5, ranijeDo: "2026-01" }, "nakon mjeseca");
  krivo({ skupina: "bez-amortizacije" }, "stopa 0");
  krivo({ konto: "0999" }, "ne postoji");
});

test("agent nalazi nabavu na računu i predlaže sredstva, a osoba potvrđuje", async () => {
  await k.spremiPostavke({
    naziv: "Primjer", oib: "12345678903", adresa: "a", postanskiBroj: "1", mjesto: "Zagreb", iban: "HR1210010051863000160", uSustavuPdv: true, poNaplati: false, prostor: "1", uredaj: "1", rokPlacanja: 15,
    konta: { kupci: "1201", dobavljaci: "2200", prihod: "7510", banka: "1000", pdv: { 25: "2400", 13: "2400", 5: "2400" }, pretporez: { 25: "1400", 13: "1400", 5: "1400" } },
  });
  const p = await k.dodajPartnera({ naziv: "Trgovina" });
  await zaprimiRacun(k, osoba, { partnerId: p, oznaka: "9", datum: "2026-01-15", datumKnjizenja: "2026-01-15", dospijece: "2026-02-15", stavke: [
    { opis: "Papir", konto: "4300", osnovica: 1000, pdv: "25", pdvIznos: 250, odbitakPosto: 100 }, { opis: "Dva računala", konto: "0310", osnovica: 200_000, pdv: "25", pdvIznos: 50_000, odbitakPosto: 50 }] });
  const a = alatiZa(ured, { id: agent, ime: "Claude", vrsta: "agent", administrator: false } as any), zovi = async (ime: string, u: object = {}) => (await a.pozovi(ime, { tvrtkaId: tvrtka, ...u })) as any;
  const [nabava, ...ostalo] = await zovi("imovina_nabave");
  expect(ostalo).toEqual([]);
  expect(nabava).toMatchObject({ opis: "Dva računala", stavkaRacuna: 2, iznos: 2250 });
  const { inventarniBroj: _, ...jedno } = { ...st(), nabavna: 1125, godisnjaStopa: 50, racunId: nabava.racunId, stavkaRacuna: 2 };
  await zovi("sredstva_predlozi", { sredstva: [{ ...jedno, inventarniBroj: "A1" }] });
  expect((await nabaveBezSredstva(k))[0]!.iznos).toBe(112_500);
  const { sredstva: [drugo] } = await zovi("sredstva_predlozi", { sredstva: [{ ...jedno, inventarniBroj: "A2" }] });
  await zovi("sredstva_predlozi", { sredstva: [{ ...jedno, id: drugo, inventarniBroj: "A3" }] });
  expect(await nabaveBezSredstva(k)).toEqual([]);
  expect((await registar(k, "2026-01-31")).upozorenja).toEqual([]);
  await k.potvrdiSredstva((await k.sredstva()).map((s) => s.id), osoba);
  expect(await zovi("imovina_popis", { naDan: "2026-01-31" })).toMatchObject({ upozorenja: [], sredstva: [{ inventarniBroj: "A1", nabavna: 1125, sadasnja: 1125, godisnjaStopa: 50, predlozio: "Claude" }, { inventarniBroj: "A3" }] });
  expect(await zovi("amortizacija_pripremi", { mjesec: "2026-12" })).toMatchObject({ ukupno: 1031.26, redovi: [{ iznos: 515.63 }, {}] });
  await expect(zovi("amortizacija_proknjizi", { mjesec: "2026-12", ukupno: 1 })).rejects.toThrow("To odobrava osoba");
});
