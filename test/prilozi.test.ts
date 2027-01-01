import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { Knjige } from "../src/knjige.ts";
import { alatiZa, izvediRadnju } from "../src/server/alati.ts";
import { radnje } from "../src/server/radnje.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import type { Korisnik } from "../src/ured.ts";
import { izravno, samoSqlite } from "./postgres.ts";

let mapa: string, ured: SqliteUred, k: Knjige, osoba: string, agent: string, tvrtkaId: string;
const tko = async (id: string): Promise<Korisnik> => (await ured.korisnici()).find((x) => x.id === id) ?? { id, ime: "Claude", vrsta: "agent" } as Korisnik;
const zovi = async (ime: string, u: object = {}, korisnik = osoba): Promise<any> => izvediRadnju(ured, await tko(korisnik), radnje.find((r) => r.ime === ime)!, { tvrtkaId, ...u });
const claude = async (ime: string, u: object = {}): Promise<any> => alatiZa(ured, await tko(agent)).pozovi(ime, { tvrtkaId, ...u });
const spremi = async (naziv: string) => (await k.dodajDokument(naziv, new TextEncoder().encode(`%PDF-1.4 ${naziv}`), osoba, "pdf")).id;
const dokument = async (id: string) => (await k.dokumenti()).find((d) => d.id === id)!;
const knjizi = (u: object = {}) => zovi("temeljnica_proknjizi", { datum: "2026-12-10", opis: "Isplata dobiti", isprava: "Odluka 1", stavke: [{ konto: "1000", duguje: 100 }, { konto: "7518", potrazuje: 100 }], ...u });
const prilozi = async (id: string) => (await k.temeljnica(id))!.prilozi.map((d) => d.naziv);

beforeEach(async () => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  osoba = await ured.dodajKorisnika("Ana", "osoba");
  agent = await ured.dodajKorisnika("Claude", "agent");
  tvrtkaId = await ured.dodajTvrtku({ naziv: "Primjer d.o.o." });
  await ured.dajPristup(osoba, tvrtkaId);
  await ured.dajPristup(agent, tvrtkaId, "predlaze");
  k = await ured.knjige(osoba, tvrtkaId);
  for (const broj of ["1000", "7518"]) await k.dodajKonto({ broj, naziv: broj });
});
afterEach(async () => { await ured.zatvori(); rmSync(mapa, { recursive: true }); });

test("dokumenti se prilažu pri knjiženju i naknadno, i kad je razdoblje zaključeno", async () => {
  const [odluka, ugovor] = [await spremi("odluka.pdf"), await spremi("ugovor.pdf")], t = await knjizi({ prilozi: [odluka, odluka] });
  expect(await prilozi(t.id)).toEqual(["odluka.pdf"]);
  expect(await dokument(odluka)).toMatchObject({ stanje: "proknjizen", temeljnicaId: t.id });
  await expect(claude("dokument_pitaj", { dokumentId: odluka, pitanje: "Što je ovo?" })).rejects.toThrow("već uz temeljnicu");

  await k.zakljuci("2026-12-31", osoba);
  await zovi("temeljnica_prilozi", { temeljnicaId: t.id, dokumentId: ugovor });
  expect(await prilozi(t.id)).toEqual(["odluka.pdf", "ugovor.pdf"]);
  await expect(zovi("temeljnica_prilozi", { temeljnicaId: t.id, dokumentId: ugovor })).rejects.toMatchObject({ code: "KN008" });
  expect((await k.temeljnice({ od: "2026-01-01", do: "2026-12-31" }, { preskoci: 0, koliko: 5 })).temeljnice[0]!.prilozi).toHaveLength(2);
});

test("maknuti dokument ostaje spremljen i može se vratiti", async () => {
  const odluka = await spremi("odluka.pdf"), t = await knjizi({ prilozi: [odluka] });
  await zovi("temeljnica_makni_prilog", { temeljnicaId: t.id, dokumentId: odluka });
  expect(await prilozi(t.id)).toEqual([]);
  expect(await dokument(odluka)).toMatchObject({ stanje: "spremljen", temeljnicaId: null });
  await expect(zovi("temeljnica_makni_prilog", { temeljnicaId: t.id, dokumentId: odluka })).rejects.toMatchObject({ code: "KN007" });
  await zovi("temeljnica_prilozi", { temeljnicaId: t.id, dokumentId: odluka });
  expect(await prilozi(t.id)).toEqual(["odluka.pdf"]);
});

test("nepostojeći dokument zaustavlja cijelo knjiženje", async () => {
  await expect(knjizi({ prilozi: [crypto.randomUUID()] })).rejects.toThrow("Dokument ne postoji");
  expect((await k.stanje()).prviDatum).toBeNull();
  const t = await knjizi();
  expect(t.broj).toBe(1);
  await expect(zovi("temeljnica_prilozi", { temeljnicaId: crypto.randomUUID(), dokumentId: await spremi("a.pdf") })).rejects.toThrow("Temeljnica ne postoji");
});

test("ispravna temeljnica preuzima dokumente pogrešne", async () => {
  const [racun, odluka, dopuna] = [await spremi("racun.pdf"), await spremi("odluka.pdf"), await spremi("dopuna.pdf")], t = await knjizi({ dokumentId: racun, prilozi: [racun, odluka] });
  expect(await k.temeljnica(t.id)).toMatchObject({ dokumentId: racun, prilozi: [{ naziv: "odluka.pdf" }] });
  await expect(zovi("temeljnica_prilozi", { temeljnicaId: t.id, dokumentId: racun })).rejects.toMatchObject({ code: "KN008" });
  const n = await zovi("temeljnica_ispravi", { temeljnicaId: t.id, razlog: "Krivi iznos", datum: "2026-12-10", opis: "Isplata dobiti", isprava: "Odluka 1", prilozi: [dopuna], stavke: [{ konto: "1000", duguje: 90 }, { konto: "7518", potrazuje: 90 }] });
  expect(await k.temeljnica(n.id)).toMatchObject({ dokumentId: racun, prilozi: [{ naziv: "odluka.pdf" }, { naziv: "dopuna.pdf" }] });
  expect(await prilozi(t.id)).toEqual(["odluka.pdf"]);
});

test("Claude vezivanje predlaže, a osoba ga odobrava", async () => {
  const odluka = await spremi("odluka.pdf"), t = await knjizi(), ulaz = { temeljnicaId: t.id, dokumentId: odluka };
  await expect(claude("temeljnica_prilozi", ulaz)).rejects.toThrow("izmjena_predlozi");
  const { izmjenaId } = await claude("izmjena_predlozi", { radnja: "temeljnica_prilozi", ulaz });
  expect(await prilozi(t.id)).toEqual([]);
  const p = await zovi("izmjena_pregledaj", { izmjenaId });
  expect(p).toMatchObject({ predmet: "1/2026, Isplata dobiti: odluka.pdf", polja: [], zapreka: null });
  await zovi("izmjena_odobri", { izmjenaId, verzija: p.verzija, polja: {} });
  expect(await prilozi(t.id)).toEqual(["odluka.pdf"]);
});

test("Claude uz novu temeljnicu predlaže više dokumenata", async () => {
  const [racun, odluka] = [await spremi("racun.pdf"), await spremi("odluka.pdf")], { paketId } = await claude("paket_otvori", { naziv: "Isplata dobiti" });
  const t = { datum: "2026-12-10", opis: "Isplata dobiti", isprava: "Odluka 1", dokumentId: racun, stavke: [{ konto: "1000", duguje: 1 }, { konto: "7518", potrazuje: 1 }] };
  await expect(claude("paket_dodaj", { paketId, temeljnice: [{ ...t, prilozi: [crypto.randomUUID()] }] })).rejects.toThrow("Dokument ne postoji");
  await claude("paket_dodaj", { paketId, temeljnice: [{ ...t, prilozi: [odluka] }] });
  expect((await dokument(odluka)).stanje).toBe("spremljen");
  await claude("paket_predaj", { paketId });
  await zovi("paket_temeljnica_spremi", { paketId, rb: 1, datum: "2026-12-10", opis: "Isplata dobiti članu", isprava: "Odluka 1", stavke: [{ konto: "1000", duguje: 200 }, { konto: "7518", potrazuje: 200 }] });
  await zovi("paket_odobri", { paketId });
  const [nova] = (await k.temeljnice({ od: "2026-01-01", do: "2026-12-31" }, { preskoci: 0, koliko: 5 })).temeljnice;
  expect(nova).toMatchObject({ opis: "Isplata dobiti članu", dokumentId: racun, prilozi: [{ naziv: "odluka.pdf" }] });
  expect(await dokument(odluka)).toMatchObject({ stanje: "proknjizen", temeljnicaId: nova!.id });

  const p2 = (await claude("paket_otvori", { naziv: "Bez datuma" })).paketId;
  await claude("paket_dodaj", { paketId: p2, temeljnice: [{ ...t, datum: undefined, dokumentId: undefined, prilozi: [odluka] }] });
  expect((await k.dopune())[0]).toMatchObject({ vrsta: "temeljnica", podaci: { prilozi: [odluka] } });
});

test("baza čuva zapis o tome tko je dokument dodao i maknuo", async () => {
  const odluka = await spremi("odluka.pdf"), t = await knjizi({ prilozi: [odluka] });
  await expect(k.dodajPrilog(t.id, await spremi("b.pdf"), agent)).rejects.toThrow();
  const db = izravno(mapa, join("tvrtke", readdirSync(join(mapa, "tvrtke"))[0]!, "knjige.sqlite"), "tvrtka");
  try {
    for (const q of ["delete from prilog", "update prilog set kada = 'x'", ...samoSqlite("insert or replace into prilog select * from prilog")]) expect(() => db.exec(q), q).toThrow("KN003");
    await k.makniPrilog(t.id, odluka, osoba);
    expect(() => db.exec("update prilog set maknuo_id = null, maknuto = null")).toThrow("KN003");
  } finally { db.close(); }
});
