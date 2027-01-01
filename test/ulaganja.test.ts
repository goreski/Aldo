import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { joppdTekst } from "../src/joppd.ts";
import type { Knjige } from "../src/knjige.ts";
import { napuniPojedinca } from "../src/proba.ts";
import { alatiZa } from "../src/server/alati.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import { dvijeGodine, izracunajGodinu, joppdKapitalnih, type NovoUlaganje, type OsobniPodaci, provjeriUlaganje, type Ulaganje } from "../src/ulaganja.ts";

let n = 0;
const u = (datum: string, vrsta: Ulaganje["vrsta"], komada: number, iznos: number, x: Partial<Ulaganje> = {}): Ulaganje =>
  ({ id: String(++n), datum, vrsta, oznaka: "A", komada: komada * 1e8, valuta: "EUR", iznos: iznos * 100, trosak: 0, tecaj: 1_000_000, predlozio: "Ana", potvrdeno: true, ...x });
const osoba: OsobniPodaci = { ime: "Žana", prezime: "Čačić", oib: "12345678903", opcina: "01333", ulica: "Ulica", kucniBroj: "1", mjesto: "Zagreb", email: "z@example.com" };

test("FIFO, naknade i dvije godine", () => {
  const g = izracunajGodinu([
    u("2023-01-10", "kupnja", 10, 100, { trosak: 200 }), u("2025-01-10", "kupnja", 10, 200),
    u("2025-06-01", "prodaja", 15, 450, { trosak: 300 }),
  ], 2025);
  expect(g.prodaje.map((p) => [p.stecenoDana, p.komada / 1e8, p.prihod, p.nabavna, p.dobitak, p.neoporezivo])).toEqual([
    ["2023-01-10", 10, 29_800, 10_200, 19_600, "rok"], ["2025-01-10", 5, 14_900, 10_000, 4_900, null]]);
  expect(g).toMatchObject({ dobici: 4_900, gubici: 0, osnovica: 4_900, porez: 588, neoporezivo: 19_600, upozorenja: [] });
  expect(g.polozaji).toEqual([{ oznaka: "A", naziv: null, komada: 5e8, nabavna: 10_000, oporezivoKomada: 5e8, slobodnoOd: "2027-01-10", kripto: false, paketi: [{ stecenoDana: "2025-01-10", komada: 5e8, nabavna: 10_000, izuzeto: false }] }]);
});

test("na sam dan isteka dvije godine još je oporezivo", () => {
  expect([dvijeGodine("2024-02-29"), dvijeGodine("2024-03-01")]).toEqual(["2026-02-28", "2026-03-01"]);
  const na = (d: string) => izracunajGodinu([u("2023-05-10", "kupnja", 1, 10), u(d, "prodaja", 1, 20)], 2025).prodaje[0]!.neoporezivo;
  expect([na("2025-05-10"), na("2025-05-11")]).toEqual([null, "rok"]);
  expect(izracunajGodinu([u("2015-12-31", "kupnja", 1, 10), u("2017-01-01", "prodaja", 1, 20)], 2017).prodaje[0]!.neoporezivo).toBe("prije");
});

test("gubitak se priznaje najviše do dobitaka iste godine", () => {
  const sva = [u("2024-01-01", "kupnja", 10, 100), u("2024-01-01", "kupnja", 10, 100, { oznaka: "B" }), u("2024-05-01", "prodaja", 5, 20), u("2025-05-01", "prodaja", 10, 130, { oznaka: "B" }), u("2025-05-02", "prodaja", 5, 10)];
  expect(izracunajGodinu(sva, 2024)).toMatchObject({ dobici: 0, gubici: 3_000, priznatiGubici: 0, osnovica: 0, porez: 0 });
  expect(izracunajGodinu(sva, 2025)).toMatchObject({ dobici: 3_000, gubici: 4_000, priznatiGubici: 3_000, osnovica: 0, porez: 0 });
});

test("strana valuta ide po tečaju svakog dana, a dar po danu i cijeni darovatelja", () => {
  const usd = izracunajGodinu([u("2025-01-02", "kupnja", 1, 110, { valuta: "USD", tecaj: 1_100_000 }), u("2025-02-02", "prodaja", 1, 120, { valuta: "USD", tecaj: 1_200_000 })], 2025);
  expect(usd.prodaje[0]).toMatchObject({ prihod: 10_000, nabavna: 10_000, dobitak: 0 });
  const dar = izracunajGodinu([u("2025-01-02", "kupnja", 1, 50, { stecenoDana: "2020-01-01" }), u("2025-02-02", "prodaja", 1, 120)], 2025);
  expect(dar.prodaje[0]).toMatchObject({ dobitak: 7_000, neoporezivo: "rok" });
});

test("podjela dionica dijeli se na sve nabave, a nabavna vrijednost ostaje", () => {
  const g = izracunajGodinu([u("2025-01-01", "kupnja", 1, 100), u("2025-01-02", "kupnja", 2, 300), u("2025-02-01", "podjela", 6, 0), u("2025-03-01", "prodaja", 3, 150)], 2025);
  expect(g.prodaje).toMatchObject([{ stecenoDana: "2025-01-01", komada: 3e8, dobitak: 5_000 }]);
  expect(g.polozaji[0]).toMatchObject({ komada: 6e8, nabavna: 30_000 });
});

test("prodaja bez nabave i nepotvrđeni zapisi javljaju se i zaustavljaju JOPPD", () => {
  const g = izracunajGodinu([u("2025-01-01", "kupnja", 1, 100), u("2025-02-01", "prodaja", 2, 400), u("2025-02-02", "kupnja", 1, 1, { potvrdeno: false })], 2025);
  expect(g.prodaje).toMatchObject([{ komada: 1e8, prihod: 20_000, dobitak: 10_000 }]);
  expect(g.upozorenja).toHaveLength(2);
  expect(() => joppdKapitalnih(g, osoba, "2026-01-10")).toThrow("upozorenja");
});

test("JOPPD prema uputi za fizičke osobe i položaj polja u zapisu", () => {
  const g = izracunajGodinu([u("2021-01-01", "kupnja", 1, 10), u("2025-01-01", "kupnja", 1, 100, { oznaka: "B" }), u("2025-01-01", "kupnja", 1, 100, { oznaka: "C" }), u("2025-02-01", "prodaja", 1, 60), u("2025-02-01", "prodaja", 1, 400, { oznaka: "B" }), u("2025-02-01", "prodaja", 1, 60, { oznaka: "C" })], 2025);
  expect(() => joppdKapitalnih(g, osoba, "2025-12-31")).toThrow("kad godina završi");
  const j = joppdKapitalnih(g, osoba, "2026-01-10");
  expect(j.redovi.every((r) => r.opcinaRada === "00000")).toBe(true);
  expect(j).toMatchObject({ oznaka: "25365", vrsta: 11, osoba: 1, ukupno: { porez: 3_120, neoporezivi: 5_000 } });
  const s = joppdTekst(j, { naziv: "Žana Čačić", oib: osoba.oib }, { podnositelj: { oznaka: 4, mjesto: "Zagreb", ulica: "Ulica", kucniBroj: "1", email: osoba.email } }, { id: "0f8fad5b-d9cb-469f-a165-70867728950e", vrijeme: "2026-01-10T08:00:00", autor: "Žana" }).split("\r\n");
  const polje = (i: number, od: number, d: number) => s[i]!.slice(od - 1, d), c = (i: number, od: number) => Number(polje(i, od, od + 14));
  expect(s.slice(0, -1).map((x) => x.length)).toEqual([1200, 1200, 1200, 1200, 1200]);
  expect([polje(1, 1, 17), polje(1, 279, 280)]).toEqual(["2025-12-312536511", "04"]);
  expect([559, 574, 589, 604, 1009].map((x) => c(1, x))).toEqual([0, 0, 0, 3_120, 5_000]);
  expect([polje(2, 11, 20), polje(2, 132, 146), polje(2, 147, 166), polje(2, 455, 455)]).toEqual(["0133300000", "100110060000000", "2025-01-012025-12-31", "1"]);
  expect([167, 182, 332, 347, 362, 377, 392, 407, 422, 440, 456, 471].map((x) => c(2, x))).toEqual([30_000, 0, 4_000, 0, 26_000, 0, 26_000, 3_120, 0, 0, 22_880, 0]);
  expect([polje(3, 132, 139), polje(3, 437, 439), c(3, 440), c(3, 456), c(3, 167)]).toEqual(["00000000", "002", 5_000, 5_000, 0]);
});

test("neispravni podaci se odbijaju", () => {
  const krivo = (x: Partial<NovoUlaganje>, t: string) => expect(() => provjeriUlaganje({ ...u("2025-01-01", "kupnja", 1, 1), ...x }, "2025-06-01")).toThrow(t);
  krivo({ komada: 0 }, "komada");
  krivo({ datum: "2025-06-02" }, "budućnosti");
  krivo({ tecaj: 1_100_000 }, "Tečaj");
  krivo({ stecenoDana: "2025-02-01" }, "nakon dana");
  krivo({ vrsta: "prodaja", stecenoDana: "2024-01-01" }, "samo uz nabavu");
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

test("agent predlaže u valuti i s dijelovima dionica, a potvrđuje osoba", async () => {
  expect(await ured.tvrtke(ana)).toMatchObject([{ vrsta: "pojedinac" }]);
  const a = alatiZa(ured, { id: agent, ime: "Claude", vrsta: "agent", administrator: false } as any), zovi = async (ime: string, x: object) => (await a.pozovi(ime, { tvrtkaId: klijent, ...x })) as any;
  const posao = { datum: "2025-01-02", vrsta: "kupnja", oznaka: "acmq", komada: 0.12345678, valuta: "USD", iznos: 110.55, trosak: 1, tecaj: 1.0389, referenca: "T-1" };
  const { ulaganja } = await zovi("ulaganja_predlozi", { ulaganja: [posao] });
  await expect(zovi("ulaganja_predlozi", { ulaganja: [{ ...posao, referenca: "T-2" }, posao] })).rejects.toThrow("T-1 već je upisan");
  expect(await zovi("ulaganja_popis", {})).toMatchObject([{ oznaka: "ACMQ", komada: 0.12345678, iznos: 110.55, tecaj: 1.0389, potvrdeno: false, predlozio: "Claude" }]);
  expect(await zovi("ulaganja_godina", { godina: 2025 })).toMatchObject({ polozaji: [], porez: 0, upozorenja: [expect.stringContaining("Potvrdu čeka")] });
  await expect(k.potvrdiUlaganja(ulaganja, agent)).rejects.toMatchObject({ code: "KN002" });
  await k.potvrdiUlaganja(ulaganja, ana);
  expect(await zovi("ulaganja_godina", { godina: 2025 })).toMatchObject({ polozaji: [{ oznaka: "ACMQ", komada: 0.12345678, nabavna: 107.37 }], upozorenja: [] });
  await expect(zovi("osobni_podaci", {})).rejects.toThrow("samo osoba");
  await k.obrisiUlaganje(ulaganja[0]);
  expect(await k.ulaganja()).toEqual([]);
});

test("podaci za probu daju prijavu za prošlu godinu", async () => {
  await napuniPojedinca(k, ana, "Žana Čačić", "2026-12-22");
  const g = izracunajGodinu(await k.ulaganja(), 2025), j = joppdKapitalnih(g, (await k.osobniPodaci())!, "2026-12-22");
  expect(g.upozorenja).toEqual([]);
  expect(g.priznatiGubici).toBeGreaterThan(0);
  expect(j.redovi).toHaveLength(2);
});
