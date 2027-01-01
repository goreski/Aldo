import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { sastaviJoppd } from "../src/joppd.ts";
import type { Knjige } from "../src/knjige.ts";
import { type PodaciRadnika, type Radnik } from "../src/place.ts";
import { izracunajPut, type ObracunPuta, type PodaciNaloga, proknjiziPut, provjeriNalog } from "../src/putni.ts";
import { alatiZa } from "../src/server/alati.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";

let mapa: string, ured: SqliteUred, k: Knjige, osoba: string, agent: string, tvrtka: string, radnik: Radnik;
const podaci: PodaciRadnika = {
  sifra: "7", ime: "Žana", prezime: "Čačić", oib: "12345678903", opcina: "01333", opcinaRada: "01333", iban: "HR1210010051863000160", zaposlenOd: "2020-01-01", tjedniSati: 40, bruto: 200_000,
  nizaStopa: 2000, visaStopa: 3000, drugiStup: true, porezna: true, djece: 0, uzdrzavanih: 0, invalidnost: "ne", polaPoreza: false, neoporezivo: [], obustave: [],
};
const nalog: PodaciNaloga = { datum: "2026-05-01", odrediste: "Split", svrha: "Sastanak s kupcem", od: "2026-05-04", do: "2026-05-05", vozilo: "privatni", automobil: "Škoda Octavia ZG 1234-AB", predujam: 10_000 };
const o = (polazak: string, povratak: string, x: Partial<ObracunPuta> = {}): ObracunPuta => ({ datum: "2026-06-01", datumIsplate: "2026-06-02", polazak, povratak, drzave: [], udaljeno: true, obroci: [], troskovi: [], predujam: 0, izvjesce: "Dogovoreno.", ...x });
const splitski = (x: Partial<ObracunPuta> = {}) => o("2026-05-04T06:00", "2026-05-05T19:30", {
  obroci: [1], automobil: { brojiloOd: 1000, brojiloDo: 1830, kilometara: 820, relacija: "Zagreb, Split, Zagreb" }, predujam: 10_000,
  troskovi: [{ vrsta: "nocenje", opis: "Hotel", iznos: 9_000, platio: "tvrtka" }, { vrsta: "prijevoz", opis: "Cestarina", iznos: 4_860, platio: "radnik" }], ...x,
});
const konta = { dnevnice: "4400", kilometri: "4401", prijevoz: "4402", nocenje: "4402", ostalo: "4402", obveza: "2300", predujam: "1240" };
const krsi = (p: Promise<unknown>, code: string, tekst = "") => expect(p).rejects.toMatchObject({ code, message: expect.stringContaining(tekst) });
const nadji = async (id: string) => (await k.putni()).find((p) => p.id === id)!;

beforeEach(async () => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  [osoba, agent, tvrtka] = [await ured.dodajKorisnika("Ana", "osoba"), await ured.dodajKorisnika("Claude", "agent"), await ured.dodajTvrtku({ naziv: "Primjer d.o.o." })];
  await ured.dajPristup(osoba, tvrtka);
  await ured.dajPristup(agent, tvrtka, "predlaze");
  k = await ured.knjige(osoba, tvrtka);
  await k.dodajKonta(["1000", ...new Set(Object.values(konta))].map((broj) => ({ broj, naziv: broj })));
  await k.spremiRadnike([podaci], osoba, osoba);
  radnik = (await k.radnici())[0]!;
});
afterEach(async () => {
  expect(await k.provjeri()).toEqual([]);
  await ured.zatvori();
  rmSync(mapa, { recursive: true });
});

const ukratko = (x: ObracunPuta) => izracunajPut(x, "javni").dnevnice.map((d) => `${d.drzava ?? "HR"} ${d.pola ? "½" : "1"} ${d.iznos / 100}`);

test("dnevnice u zemlji: pragovi od 8 i 12 sati, svaka 24 sata i obroci", () => {
  const dan = (do_: string, x = {}) => ukratko(o("2026-05-04T06:00", `2026-05-04T${do_}`, x));
  expect([dan("14:00"), dan("14:01"), dan("18:00"), dan("18:01")]).toEqual([[], ["HR ½ 15"], ["HR ½ 15"], ["HR 1 30"]]);
  expect(dan("20:00", { udaljeno: false })).toEqual([]);
  expect(ukratko(o("2026-05-04T06:00", "2026-05-06T15:00", { obroci: [1, 2, 1] }))).toEqual(["HR 1 21", "HR 1 12", "HR ½ 10.5"]);
});

test("put u inozemstvo: primjeri iz mišljenja Porezne uprave i TEB-a", () => {
  const de = (polazak: string, granica: string, natrag: string, povratak: string) => ukratko(o(polazak, povratak, { drzave: [{ drzava: "Njemačka", od: granica }], granica: natrag }));
  expect(de("2026-05-04T06:00", "2026-05-04T06:30", "2026-05-08T18:00", "2026-05-08T18:30")).toEqual(["Njemačka 1 90", "Njemačka 1 90", "Njemačka 1 90", "Njemačka 1 90", "Njemačka ½ 45", "HR ½ 15"]);
  expect(de("2026-05-04T06:00", "2026-05-04T09:00", "2026-05-06T16:00", "2026-05-06T19:00")).toEqual(["Njemačka 1 90", "Njemačka 1 90", "HR 1 30"]);
  expect(de("2026-05-04T06:00", "2026-05-04T11:00", "2026-05-05T15:00", "2026-05-05T20:30")).toEqual(["Njemačka 1 90", "HR 1 30"]);
  expect(de("2026-05-04T06:00", "2026-05-04T09:00", "2026-05-04T16:00", "2026-05-04T19:00")).toEqual(["HR 1 30"]);
});

test("više država, dolari i pogrešni prelasci granice", () => {
  const put = { polazak: "2026-05-04T06:00", povratak: "2026-05-07T20:00", granica: "2026-05-07T19:00" };
  const x = o(put.polazak, put.povratak, { granica: put.granica, drzave: [{ drzava: "Slovenija", od: "2026-05-04T07:00" }, { drzava: "Austrija", od: "2026-05-04T10:00" }, { drzava: "Mađarska", od: "2026-05-06T08:00" }] });
  expect(ukratko(x)).toEqual(["Austrija 1 90", "Austrija 1 90", "Mađarska 1 70", "Mađarska ½ 35", "HR ½ 15"]);
  expect(izracunajPut(x, "javni").upozorenja[0]).toContain("više država");
  const sad = o(put.polazak, "2026-05-05T06:00", { granica: "2026-05-05T06:00", drzave: [{ drzava: "Sjedinjene Američke Države", od: put.polazak }] });
  expect(() => izracunajPut(sad, "javni")).toThrow("tečaj");
  expect(ukratko({ ...sad, tecajUsd: 12_500 })).toEqual(["Sjedinjene Američke Države 1 80"]);
  expect(() => izracunajPut({ ...x, granica: undefined }, "javni")).toThrow("granicu u povratku");
  expect(() => izracunajPut({ ...x, granica: "2026-05-06T07:00" }, "javni")).toThrow("redom");
  expect(() => izracunajPut(o("2026-05-04T06:00", "2026-05-04T05:00"), "javni")).toThrow("nakon polaska");
  expect(() => izracunajPut(o("2023-05-04T06:00", "2023-05-04T20:00"), "javni")).toThrow("2024");
});

test("od nacrta do knjiženja, isplate i JOPPD-a", async () => {
  expect(() => provjeriNalog({ ...nalog, automobil: undefined }, radnik)).toThrow("registraciju");
  expect(() => provjeriNalog({ ...nalog, datum: "2026-05-05" }, radnik)).toThrow("prije puta");
  expect(() => izracunajPut(splitski(), "javni")).toThrow("privatni automobil");
  expect(() => izracunajPut(splitski({ automobil: { brojiloOd: 1000, brojiloDo: 1100, kilometara: 101, relacija: "x" } }), "privatni")).toThrow("brojilu");
  const id = await k.spremiPutni({ radnikId: radnik.id, nalog }, osoba);
  await krsi(k.izdajPutni(id, 1, agent), "KN002");
  await krsi(k.izdajPutni(id, 2, osoba), "KN009");
  expect(await k.izdajPutni(id, 1, osoba)).toBe("1/2026");
  await krsi(k.spremiPutni({ id, radnikId: radnik.id, nalog: { ...nalog, svrha: "Drugo" } }, osoba), "KN003", "Poništite");
  await krsi(k.obrisiPutni(id), "KN003");
  await krsi(k.obrisiRadnika(radnik.id), "KN003", "putne naloge");
  await k.spremiObracunPuta(id, splitski({ izvjesce: "" }), osoba);
  const knjizi = async (zaIsplatu: number) => proknjiziPut(k, osoba, id, { verzija: (await nadji(id)).verzija, zaIsplatu });
  await krsi(knjizi(1), "KN004", "izvješće");
  await k.spremiObracunPuta(id, splitski(), osoba);
  await krsi(knjizi(1), "KN004", "konta");
  await k.spremiPostavkePutnih({ konta, dnevnica: 3000, kilometar: 50 });
  await krsi(knjizi(1), "KN009");
  await knjizi(40_960);
  expect((await k.brutoBilanca({ od: "2026-06-01", do: "2026-06-01" })).filter((r) => r.saldo).map((r) => [r.konto, r.saldo])).toEqual([["1240", -10_000], ["2300", -40_960], ["4400", 5_100], ["4401", 41_000], ["4402", 4_860]]);
  expect(await nadji(id)).toMatchObject({ oznaka: "1/2026", temeljnica: "1/2026", proknjizeno: { radnik: { ime: "Žana" }, izracun: { ukupnoNeoporezivo: 46_100 } } });
  await krsi(k.spremiObracunPuta(id, splitski(), osoba), "KN003", "storno");
  await krsi(k.ponistiPutni(id, "Greška"), "KN003");

  const j = sastaviJoppd([], await k.putni(), [], "2026-06-02", 1);
  expect(j).toMatchObject({ osoba: 1, ukupno: { neoporezivi: 46_100, porez: 0 }, redovi: [{ sifraNeoporezivog: "17", stjecatelj: "0000", neoporezivi: 46_100, isplaceno: 46_100, od: "2026-06-01", do: "2026-06-30" }] });

  const t = (await k.dnevnik({ od: "2026-06-01", do: "2026-06-01" }))[0]!;
  await k.storniraj({ temeljnicaId: t.id, datum: "2026-06-01", razlog: "Krivi kilometri", odobrioId: osoba });
  expect(await nadji(id)).toMatchObject({ temeljnica: null, proknjizeno: null, oznaka: "1/2026" });
  expect(() => sastaviJoppd([], [], [], "2026-06-02", 1)).toThrow("Na taj dan");
  await k.spremiObracunPuta(id, splitski({ predujam: 60_000 }), osoba);
  await knjizi(-9_040);
  expect((await k.brutoBilanca({ od: "2026-06-01", do: "2026-06-01" })).find((r) => r.konto === "2300")!.saldo).toBe(9_040);

  const drugi = await k.spremiPutni({ radnikId: radnik.id, nalog }, osoba);
  await krsi(k.ponistiPutni(drugi, "x"), "KN004");
  expect(await k.izdajPutni(drugi, 1, osoba)).toBe("2/2026");
  await k.ponistiPutni(drugi, "Put je otkazan");
  await krsi(k.spremiObracunPuta(drugi, splitski(), osoba), "KN003", "Poništen");
});

test("agent priprema nalog i obračun, a ime radnika ne vidi", async () => {
  const a = alatiZa(ured, (await ured.korisnici()).find((x) => x.id === agent)!), zovi = (ime: string, x: object = {}) => a.pozovi(ime, { tvrtkaId: tvrtka, ...x }) as Promise<any>;
  const { predujam, ...n } = nalog, { automobil, ...s } = splitski({ predujam: 100, troskovi: [{ vrsta: "prijevoz", opis: "Cestarina", iznos: 48.6, platio: "radnik" }] });
  const p = await zovi("putni_predlozi", { radnik: "7", nalog: { ...n, predujam: 100 }, obracun: { ...s, automobil } });
  expect(p).toMatchObject({ oznaka: null, odAgenta: true, radnik: { sifra: "7" }, nalog: { predujam: 100 }, izracun: { ukupnoDnevnice: 51, ukupnoKilometri: 410, zaIsplatu: 409.6, dnevnice: [{ osnovica: 30, obroka: 1, iznos: 21 }, { iznos: 30 }] } });
  const popis = await zovi("putni_popis");
  expect(popis).toMatchObject([{ id: p.id, odrediste: "Split", trosak: 509.6 }]);
  expect(JSON.stringify([p, popis])).not.toMatch(/Žana|Čačić|12345678903/);
  await k.izdajPutni(p.id, (await nadji(p.id)).verzija, osoba);
  await expect(zovi("putni_predlozi", { nalogId: p.id, radnik: "7", nalog: { ...n, predujam: 0 } })).rejects.toThrow("Izdan");
  await zovi("putni_predlozi", { nalogId: p.id, obracun: { ...s, automobil } });
  await k.spremiObracunPuta(p.id, splitski(), osoba);
  await expect(zovi("putni_predlozi", { nalogId: p.id, obracun: { ...s, automobil } })).rejects.toThrow("uređuje osoba");
  await expect(zovi("putni_predlozi", { obracun: s })).rejects.toThrow("nalogId");
});
