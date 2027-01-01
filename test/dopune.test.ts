import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { NaProvjeri } from "../src/dopune.ts";
import type { Knjige } from "../src/knjige.ts";
import { napuniProbu } from "../src/proba.ts";
import { izvediRadnju } from "../src/server/alati.ts";
import { radnje } from "../src/server/radnje.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import type { Korisnik } from "../src/ured.ts";

let mapa: string, ured: SqliteUred, k: Knjige, osoba: string, agent: string, tvrtkaId: string;
const tko = async (id: string): Promise<Korisnik> => (await ured.korisnici()).find((x) => x.id === id) ?? { id, ime: "Claude", vrsta: "agent" } as Korisnik;
const zovi = async (korisnik: string, ime: string, u: object = {}): Promise<any> => izvediRadnju(ured, await tko(korisnik), radnje.find((r) => r.ime === ime)!, { tvrtkaId, ...u });
const naProvjeri = (): Promise<NaProvjeri> => zovi(osoba, "prijedlozi_modula");
const RADNIK = { sifra: "77", ime: "Iva", prezime: "Bezoib", zaposlenOd: "2026-11-01", opcina: "01333", opcinaRada: "01333", bruto: 1500 };

beforeEach(async () => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  osoba = await ured.dodajKorisnika("Ana", "osoba");
  agent = await ured.dodajKorisnika("Claude", "agent");
  tvrtkaId = await ured.dodajTvrtku({ naziv: "Primjer d.o.o." });
  await ured.dajPristup(osoba, tvrtkaId);
  await ured.dajPristup(agent, tvrtkaId, "predlaze");
  k = await ured.knjige(osoba, tvrtkaId);
  await napuniProbu(k, osoba, "Primjer d.o.o.", "2026-12-20");
});
afterEach(async () => {
  await ured.zatvori();
  rmSync(mapa, { recursive: true });
});

test("radnik bez OIB-a čeka na Provjeri i ne ulazi među osobe", async () => {
  const prije = (await k.osobe()).length;
  const o = await zovi(agent, "radnici_predlozi", { radnici: [RADNIK] });
  expect(o.zaDopunu).toEqual([{ id: expect.any(String), nedostaje: expect.arrayContaining(["oib"]) }]);
  expect(o.poruka).toMatch(/nedostaje/);
  expect((await k.osobe()).length).toBe(prije);
  const { dopune } = await naProvjeri();
  expect(dopune).toMatchObject([{ vrsta: "radnik", naslov: "Iva Bezoib", predlozio: "Claude" }]);
  expect(JSON.stringify(await zovi(agent, "dopune_popis"))).not.toContain("Bezoib");
  expect((await zovi(osoba, "dopuna_pregledaj", { dopunaId: dopune[0]!.id })).podaci).toMatchObject({ ime: "Iva", bruto: 150_000 });
  await expect(zovi(agent, "dopuna_zavrsi", { dopunaId: dopune[0]!.id })).rejects.toThrow();
  await zovi(osoba, "dopuna_zavrsi", { dopunaId: dopune[0]!.id });
  expect((await naProvjeri()).dopune).toEqual([]);
});

test("agent podatak može dodati naknadno, a krivi se i dalje odbija", async () => {
  const prva = await zovi(agent, "radnici_predlozi", { radnici: [RADNIK] }), { id, nedostaje } = prva.zaDopunu[0];
  await expect(zovi(agent, "radnici_predlozi", { radnici: [{ dopunaId: id, oib: "123" }] })).rejects.toThrow();
  const ostalo = { oib: "69435151530", nizaStopa: 20, visaStopa: 30, drugiStup: true, porezna: true, djece: 0, uzdrzavanih: 0, invalidnost: "ne", tjedniSati: 40 };
  const druga = await zovi(agent, "radnici_predlozi", { radnici: [{ dopunaId: id, ...Object.fromEntries(Object.entries(ostalo).filter(([p]) => nedostaje.includes(p))) }] });
  expect(druga.zaDopunu).toBeUndefined();
  expect((await k.osobe()).find((x) => x.sifra === "77")).toMatchObject({ oib: "69435151530", potvrden: false });
  expect(await k.dopune()).toEqual([]);
  await expect(zovi(agent, "radnici_predlozi", { radnici: [{ dopunaId: id, ime: "Iva" }] })).rejects.toThrow(/dopunu ne postoji/);
});

test("odbijen poziv ne ostavlja pola posla", async () => {
  const [postoji] = await k.sredstva();
  const potpuno = { inventarniBroj: postoji!.inventarniBroj, naziv: "Stol", skupina: "oprema", datumNabave: "2026-12-01", nabavna: 900, godisnjaStopa: 25, konto: "9999999" };
  await expect(zovi(agent, "sredstva_predlozi", { sredstva: [{ naziv: "Bez datuma" }, potpuno] })).rejects.toThrow();
  expect(await k.dopune()).toEqual([]);
});

test("dopunu vidi samo tko ima njezin modul, a plaću samo tko ima Plaće i isplate", async () => {
  await zovi(agent, "radnici_predlozi", { radnici: [RADNIK] });
  await zovi(agent, "sredstva_predlozi", { sredstva: [{ naziv: "Stol" }] });
  expect((await naProvjeri()).dopune).toHaveLength(2);
  await ured.iskljuciModule(osoba, ["place"]);
  expect((await naProvjeri()).dopune.map((d) => d.vrsta)).toEqual(["sredstvo"]);
  await ured.iskljuciModule(osoba, ["imovina"]);
  expect((await naProvjeri()).dopune.map((d) => d.vrsta)).toEqual(["radnik"]);
});

test("putni nalog s obračunom dopunjuje se redom", async () => {
  const { zaDopunu: [{ id, nedostaje }] } = await zovi(agent, "putni_predlozi", { nalog: { odrediste: "Split", od: "2026-12-10", do: "2026-12-11" }, obracun: { polazak: "2026-12-10T07:00" } });
  expect(nedostaje).toEqual(expect.arrayContaining(["radnik", "nalog.svrha"]));
  const nalogId = (await k.putni())[0]!.id;
  expect(await zovi(osoba, "dopuna_zavrsi", { dopunaId: id, nalogId })).toEqual({ dalje: true });
  const [d] = await k.dopune();
  expect(d).toMatchObject({ id, vrsta: "obracun", podaci: { nalogId, obracun: { polazak: "2026-12-10T07:00" } } });
  expect(d!.nedostaje).toContain("obracun.povratak");
});

test("račun i temeljnica bez podatka izdvajaju se iz paketa, a prijenos mora biti potpun", async () => {
  const { paketId } = await zovi(agent, "paket_otvori", { naziv: "Prosinac" });
  const o = await zovi(agent, "paket_dodaj", {
    paketId, ulazniRacuni: [{ oznaka: "R-5", datum: "2026-12-05", stavke: [{ opis: "Papir", osnovica: 100, pdv: "25" }] }],
    temeljnice: [{ datum: "2026-12-06", opis: "Naknada", isprava: "N-1", stavke: [{ duguje: 5 }, { konto: "1000", potrazuje: 5 }] }],
  });
  expect(o.zaDopunu).toHaveLength(2);
  expect(o.zaDopunu[1].nedostaje).toEqual(["stavke.1.konto"]);
  expect((await k.dopune()).map((d) => d.vrsta).sort()).toEqual(["temeljnica", "ulazni"]);
  const uvoz = await zovi(agent, "paket_otvori", { naziv: "Prijenos", program: "iPOS" });
  await expect(zovi(agent, "paket_dodaj", { paketId: uvoz.paketId, temeljnice: [{ opis: "Bez datuma" }] })).rejects.toThrow(/potpun/);
});
