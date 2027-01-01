import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { unzipSync, zipSync } from "fflate";
import type { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { aplikacija } from "../src/server/aplikacija.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import { prepoznajProgram } from "../src/uvoz/programi/index.ts";
import { naPostgresu } from "./postgres.ts";

const LOZINKA = "duga lozinka za probu", SVE = { od: "0000-01-01", do: "9999-12-31" }, tekst = (b: Uint8Array | undefined) => new TextDecoder().decode(b), bajtovi = (t: string) => new TextEncoder().encode(t);
type Sadrzaj = Record<string, Uint8Array>;
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

async function noviAldo(podaci: string) {
  const ured = new SqliteUred(podaci), a = await aplikacija(ured), app: Hono = a.app;
  let kolacic = "";
  const zovi = async (put: string, tijelo?: unknown) => {
    const r = await app.request(`http://aldo.test/api/v1${put}`, { method: tijelo ? "POST" : "GET", headers: { cookie: kolacic, ...(tijelo ? { "content-type": "application/json" } : {}) }, body: tijelo ? JSON.stringify(tijelo) : undefined });
    kolacic ||= (r.headers.get("set-cookie") ?? "").split(";")[0]!;
    return { status: r.status, json: (await r.json()) as any };
  };
  await zovi("/postavljanje", { kod: a.kod, ime: "Šef", korisnickoIme: "sef", lozinka: LOZINKA });
  const ja = (await zovi("/sjednica")).json.korisnik.id as string;
  return {
    ured, zovi, ja, podaci,
    izvoz: async (id: string): Promise<Uint8Array> => {
      const { json } = await zovi(`/tvrtke/${id}/izvoz`, { mojaLozinka: LOZINKA });
      return new Uint8Array(await (await app.request(`http://aldo.test/api/v1/preuzimanja/${json.zeton}`, { headers: { cookie: kolacic } })).arrayBuffer());
    },
    pregled: async (datoteke: Sadrzaj) => {
      const popis = Object.entries(datoteke), pocetak = await zovi("/uvoz", { datoteke: popis.map(([put, s]) => ({ put, velicina: s.length })) });
      if (pocetak.status !== 200) return { greska: pocetak.json.poruka };
      for (const n of pocetak.json.salji) expect((await app.request(`http://aldo.test/api/v1/uvoz/${pocetak.json.id}/datoteka?n=${n}`, { method: "POST", headers: { cookie: kolacic, "content-type": "application/octet-stream" }, body: popis[n]![1] as BodyInit })).status).toBe(200);
      return (await zovi(`/uvoz/${pocetak.json.id}/pregled`, {})).json;
    },
    vrati: async (p: any, u: object = {}) => {
      await zovi(`/uvoz/${p.id}/pokreni`, { naziv: p.sazetak.naziv, oib: p.sazetak.oib, ...u });
      for (;;) { const s = (await zovi("/uvoz")).json; if (s.tijek === null) return s; await new Promise((da) => setTimeout(da, 20)); }
    },
  };
}
type Aldo = Awaited<ReturnType<typeof noviAldo>>;
const sveTablice = async (a: Aldo, id: string) => {
  const r: Record<string, unknown[]> = {};
  for await (const t of (await a.ured.knjige(a.ja, id)).tablice()) if (t.naziv !== "tvrtka" && t.naziv !== "korisnik") r[t.naziv] = ["racun", "partner"].includes(t.naziv) ? t.redovi : t.redovi.map((x) => JSON.stringify(x)).sort();
  return r;
};

let mapa: string, prvi: Aldo, drugi: Aldo, tvrtka: string;
beforeEach(async () => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-vracanje-izvoza-"));
  for (const v of ["TMPDIR", "TEMP", "TMP"]) vi.stubEnv(v, mapa);
  [prvi, drugi] = [await noviAldo(join(mapa, "prvi/podaci")), await noviAldo(join(mapa, "drugi/podaci"))];
  tvrtka = (await prvi.zovi("/tvrtke", { naziv: "Čvor & sinovi d.o.o.", oib: "12345678903", proba: true })).json.id;
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await prvi.ured.zatvori();
  await drugi.ured.zatvori();
  rmSync(mapa, { recursive: true });
});

test("prepoznaje svoj izvoz kao ZIP i kao raspakiranu mapu, a pregled.xlsx iz njega ne zamjenjuje za tablicu", () => {
  const mapom = ["izvoz/aldo.json", "izvoz/PROCITAJ-ME.txt", "izvoz/pregled.xlsx", "izvoz/tablice/tvrtka.json", "izvoz/dokumenti/Račun 1.pdf", "izvoz/.DS_Store"];
  expect(prepoznajProgram(mapom)).toMatchObject({ program: "aldo", datoteke: mapom.slice(0, 5).map((izvor) => ({ izvor, cilj: izvor.slice(6) })) });
  for (const z of ["Preuzimanja/aldo-izvoz-Primjer-2026-12-29.zip", "preimenovan.zip"]) expect(prepoznajProgram([z])).toMatchObject({ program: "aldo", datoteke: [{ izvor: z, cilj: "izvoz.zip" }] });
  expect(prepoznajProgram(["aldo-izvoz-a.zip", "slika.png"]).program).toBe("aldo");
  expect(() => prepoznajProgram(["aldo-izvoz-a.zip", "aldo-izvoz-b.zip"])).toThrow(/više izvoza/);
  expect(() => prepoznajProgram(["aldo-kopija-2026-12-29-1200.zip.age"])).toThrow(/sigurnosna kopija cijelog Alda/);
});

describe("vraćanje klijenta", () => {
  test("u drugom Aldu isti je u svakoj tablici i dokumentu, a rad se nastavlja gdje je stao", async () => {
    const k = await prvi.ured.knjige(prvi.ja, tvrtka, "knjizi"), agent = await prvi.ured.dodajKorisnika("Claude", "agent");
    await k.dodajDokument("Ugovor.pdf", Buffer.from("prvi"), prvi.ja, "pdf");
    await k.dodajDokument("ugovor.pdf", Buffer.from("drugi"), prvi.ja, "pdf");
    await prvi.ured.dajPristup(agent, tvrtka, "predlaze");
    await k.zakljuci("2020-12-31", prvi.ja);
    await prvi.ured.izmijeniTvrtku(tvrtka, { naziv: "Čvor & sinovi d.o.o.", oib: "12345678903", iskljuceni: ["roba"] });
    const prije = await sveTablice(prvi, tvrtka), dnevnik = await k.dnevnik(SVE);
    for (const t of ["racun", "partner", "placa", "zakljucenje", "imovina_stavka", "izvod_stavka"]) expect([t, prije[t]!.length > 0]).toEqual([t, true]);

    const p = await drugi.pregled({ "aldo-izvoz-Čvor-2026-12-29.zip": await prvi.izvoz(tvrtka) });
    expect(p).toMatchObject({ program: "aldo", greska: null, sazetak: { naziv: "Čvor & sinovi d.o.o.", oib: "12345678903", temeljnica: new Set(dnevnik.map((r) => `${r.broj}/${r.godina}`)).size, dokumenata: (await k.dokumenti()).length } });
    expect(p.sazetak.provjera.at(-1)).toBe(dnevnik.map((r) => r.datum).sort().at(-1));
    expect(p.sazetak.napomene.some((n: string) => n.startsWith("Dokumenta "))).toBe(false);
    const { ishod, greska } = await drugi.vrati(p);
    expect([greska, Object.keys(ishod)]).toEqual([null, ["tvrtkaId"]]);
    expect(readdirSync(mapa).filter((f) => f.startsWith("aldo-prijenos-"))).toEqual([]);

    const id = ishod.tvrtkaId as string, n = await drugi.ured.knjige(drugi.ja, id, "knjizi");
    expect(await sveTablice(drugi, id)).toEqual(prije);
    expect((await drugi.ured.tvrtke(drugi.ja)).map((t) => [t.naziv, t.oib, t.vrsta, t.iskljuceni])).toEqual([["Čvor & sinovi d.o.o.", "12345678903", "tvrtka", ["roba"]]]);
    for (const d of await n.dokumenti()) expect((await n.dokument(d.id))!.sadrzaj).toEqual((await k.dokument(d.id))!.sadrzaj);
    const nova = { opis: "Nastavak", isprava: "1", predlozioId: drugi.ja, odobrioId: drugi.ja, stavke: [{ konto: "1000", duguje: 1 }, { konto: "1000", potrazuje: 1 }] };
    await expect(n.proknjizi({ ...nova, datum: "2020-12-31" })).rejects.toThrow();
    const datum = dnevnik.at(-1)!.datum, zadnji = Math.max(...dnevnik.filter((r) => r.datum.slice(0, 4) === datum.slice(0, 4)).map((r) => r.broj));
    expect((await n.proknjizi({ ...nova, datum })).broj).toBe(zadnji + 1);
    expect(await drugi.ured.provjeriBazu()).toEqual([]);
  });

  test("raspakirana mapa vraća se jednako kao ZIP, a pojedinac i bez ijednog knjiženja", async () => {
    const { id } = (await prvi.zovi("/tvrtke", { naziv: "Ana Anić", vrsta: "pojedinac" })).json;
    const z = unzipSync(await prvi.izvoz(id)), p = await drugi.pregled(Object.fromEntries(Object.entries(z).map(([n, b]) => [`Ana/${n}`, b])));
    expect(p).toMatchObject({ greska: null, sazetak: { naziv: "Ana Anić", temeljnica: 0, provjera: [] } });
    expect(p.sazetak.od).toBeUndefined();
    expect((await drugi.vrati(p)).greska).toBeNull();
    expect((await drugi.ured.tvrtke(drugi.ja)).map((t) => [t.naziv, t.vrsta])).toEqual([["Ana Anić", "pojedinac"]]);
  });

  test("izvoz koji još nema svoj zapis vraća se uz usporedbu s Excelom i napomenu o modulima", async () => {
    const z = unzipSync(await prvi.izvoz(tvrtka)), prije = await sveTablice(prvi, tvrtka);
    delete z["aldo.json"];
    const p = await drugi.pregled({ "aldo-izvoz.zip": zipSync(z) });
    expect(p.greska).toBeNull();
    expect(p.sazetak.napomene).toContainEqual(expect.stringMatching(/starije verzije Alda/));
    expect(p.sazetak.provjera).toHaveLength(1);
    const { ishod } = await drugi.vrati(p);
    expect(await sveTablice(drugi, ishod.tvrtkaId)).toEqual(prije);
  });

  test("tablice sa starije sheme prvo se učitaju u nju, pa nadograde", async () => {
    const z = unzipSync(await prvi.izvoz(tvrtka)), novi: Record<string, string[]> = { racun: ["predujam", "placeno_predujmom"], artikl: ["pnp", "povratnih"], racun_fiskalni: ["naknadno"] };
    delete z["aldo.json"];
    delete z["tablice/racun_napojnica.json"];
    for (const [t, stupci] of Object.entries(novi)) if (z[`tablice/${t}.json`]) {
      const redovi = JSON.parse(tekst(z[`tablice/${t}.json`]!)).map((r: any) => Object.fromEntries(Object.entries(r).filter(([k]) => !stupci.includes(k))));
      z[`tablice/${t}.json`] = bajtovi(`[\n${redovi.map((r: any) => JSON.stringify(r)).join(",\n")}\n]\n`);
    }
    const p = await drugi.pregled({ "stari.zip": zipSync(z) }), { ishod, greska } = await drugi.vrati(p);
    expect(greska).toBeNull();
    expect((await sveTablice(drugi, ishod.tvrtkaId)).racun).toEqual((await sveTablice(prvi, tvrtka)).racun);
  });
});

describe("neispravan izvoz", () => {
  const izmijenjen = async (promijeni: (z: Sadrzaj) => void) => { const z = unzipSync(await prvi.izvoz(tvrtka)); promijeni(z); return (await drugi.pregled({ "aldo-izvoz.zip": zipSync(z) })) as any; };
  const redci = (z: Sadrzaj, t: string, f: (r: any[]) => any[]) => { z[`tablice/${t}.json`] = bajtovi(`[\n${f(JSON.parse(tekst(z[`tablice/${t}.json`]!))).map((r) => JSON.stringify(r)).join(",\n")}\n]\n`); };
  const zapis = (z: Sadrzaj, f: (r: any) => void) => { const r = JSON.parse(tekst(z["aldo.json"])); f(r); z["aldo.json"] = bajtovi(JSON.stringify(r)); };

  test("odbija se prije upisa i kaže koji dio ne valja", async () => {
    expect((await izmijenjen((z) => redci(z, "stavka", (r) => r.slice(1)))).greska).toMatch(/tablica stavka/);
    expect((await izmijenjen((z) => { delete z["tablice/partner.json"]; })).greska).toMatch(/tablica partner/);
    expect((await izmijenjen((z) => redci(z, "konto", (r) => r.map((x) => ({ ...x, zlo: 1 }))))).greska).toMatch(/tablica konto/);
    expect((await izmijenjen((z) => redci(z, "stavka", (r) => r.map((x) => ({ ...x, duguje: "sto" }))))).greska).toMatch(/tablica stavka/);
    expect((await izmijenjen((z) => { z["tablice/stavka.json"] = z["tablice/stavka.json"]!.slice(0, -3); })).greska).toMatch(/tablica stavka/);
    expect((await izmijenjen((z) => zapis(z, (r) => { r.shema = 9999; }))).greska).toMatch(/novije verzije/);
    expect((await drugi.pregled({ "nesto.zip": zipSync({ "a.txt": bajtovi("a") }) }) as any).greska).toBe("Ova datoteka nije izvoz iz Alda");
    expect((await drugi.pregled({ "nesto.zip": bajtovi("nije ni zip datoteka uopće") }) as any).greska).toBe("Ova datoteka nije izvoz iz Alda");
    expect(await drugi.ured.sveTvrtke()).toEqual([]);
  });

  test("kad salda ne odgovaraju, klijent se ne sprema", async () => {
    const p = await izmijenjen((z) => zapis(z, (r) => { r.salda.at(-1).konta["1000"] = 123456789; }));
    expect(p.greska).toBeNull();
    const { ishod } = await drugi.vrati(p);
    expect(ishod.razlike).toEqual([expect.stringMatching(/^Konto 1000 .*1\.234\.567,89/)]);
    expect([await drugi.ured.sveTvrtke(), readdirSync(join(drugi.podaci, "tvrtke"))]).toEqual([[], []]);
  });

  test("dokument ne može završiti izvan mape klijenta, a onaj kojeg nema samo se navede", async () => {
    await (await prvi.ured.knjige(prvi.ja, tvrtka)).dodajDokument("Ugovor.pdf", Buffer.from("sadržaj ugovora"), prvi.ja, "pdf");
    expect((await izmijenjen((z) => redci(z, "dokument", (r) => r.map((x) => (x.naziv === "Ugovor.pdf" ? { ...x, datoteka: "../../../zlo.pdf" } : x))))).greska).toMatch(/tablica dokument/);
    expect((await izmijenjen((z) => { delete z["dokumenti/Ugovor.pdf"]; redci(z, "dokument", (r) => r.map((x) => (x.naziv === "Ugovor.pdf" ? { ...x, datoteka: "../../../ured.sqlite" } : x))); })).greska).toMatch(/tablica dokument/);
    const p = await izmijenjen((z) => { z["dokumenti/Ugovor.pdf"] = bajtovi("drugi sadržaj"); });
    expect([p.greska, p.sazetak.napomene[0]]).toEqual([null, "Dokumenta Ugovor.pdf nema u izvozu ili je mijenjan, pa nije vraćen."]);
  });

  test("klijent s istim OIB-om ne udvostručuje se", async () => {
    const p = await prvi.pregled({ "aldo-izvoz.zip": await prvi.izvoz(tvrtka) });
    expect((await prvi.vrati(p)).greska).toMatch(/već postoji/);
    expect(await prvi.ured.sveTvrtke()).toHaveLength(1);
  });
});

test.skipIf(naPostgresu)("prijenos prekinut usred preuzimanja briše se i kad su knjige ostale neispravne", async () => {
  const id = await drugi.ured.dodajTvrtku({ naziv: "Pola", uPrijenosu: true }), losa = join(mapa, "losa.sqlite"), dokumenti = join(mapa, "nema");
  mkdirSync(dirname(losa), { recursive: true });
  await expect(drugi.ured.preuzmiKnjige(tvrtka, { baza: losa, dokumenti })).rejects.toThrow("samo dok traje prijenos");
  await drugi.ured.zatvori();
  const put = join(drugi.podaci, "tvrtke", readdirSync(join(drugi.podaci, "tvrtke"))[0]!, "knjige.sqlite");
  writeFileSync(losa, "ovo nije baza");
  for (const s of ["-wal", "-shm"]) rmSync(put + s, { force: true });
  copyFileSync(losa, put);
  expect(readFileSync(put, "utf8")).toBe("ovo nije baza");
  drugi.ured = new SqliteUred(drugi.podaci);
  await drugi.ured.odbaciPrekinute();
  expect([await drugi.ured.sveTvrtke(), readdirSync(join(drugi.podaci, "tvrtke")), id.length > 0]).toEqual([[], [], true]);
});
