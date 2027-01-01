import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { validateXML } from "xmllint-wasm";
import { izracunajIsplatu, podijeliPoUdjelima, pozivPlatitelja, type RedIsplate, type VrstaIsplate } from "../src/isplate.ts";
import { type Joppd, joppdTekst, joppdXml, sastaviJoppd, zbrojevi } from "../src/joppd.ts";
import type { Knjige } from "../src/knjige.ts";
import { gotoviPlan, ucitajPlan } from "../src/kontniPlan.ts";
import { obrazacJoppd } from "../src/obrasci/joppd.ts";
import { izracunajObracun, PRAZNA_PLACA, proknjiziPlacu, uobicajeno, zbrojevi as zbrojiPlacu } from "../src/place.ts";
import { rokoviJoppd } from "../src/rokovi.ts";
import { alatiZa, izvediRadnju } from "../src/server/alati.ts";
import { radnje } from "../src/server/radnje.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import type { Korisnik } from "../src/ured.ts";

let mapa: string, ured: SqliteUred, k: Knjige, osoba: string, agent: string, tvrtkaId: string, ana: string, ivo: string, radnik: string;
const tko = async (id: string): Promise<Korisnik> => (await ured.korisnici()).find((x) => x.id === id) ?? { id, ime: "Claude", vrsta: "agent" } as Korisnik;
const zovi = async (ime: string, u: object = {}, korisnik = osoba): Promise<any> => izvediRadnju(ured, await tko(korisnik), radnje.find((r) => r.ime === ime)!, { tvrtkaId, ...u });
const claude = async (ime: string, u: object = {}): Promise<any> => alatiZa(ured, await tko(agent)).pozovi(ime, { tvrtkaId, ...u });
const krsi = (p: Promise<unknown>, code: string, tekst = "") => expect(p).rejects.toMatchObject({ code, message: expect.stringContaining(tekst) });
const PODNOSITELJ = { naziv: "Primjer d.o.o.", oib: "12345678903", oznaka: 1, mjesto: "Zagreb", ulica: "Ulica", kucniBroj: "1", email: "ured@primjer.hr" }, IZDANJE = { id: "2A0E165C-8194-4fab-befa-50e6ac7c9729", vrijeme: "2026-07-01T09:30:00", autor: "Ana Horvat" };

beforeEach(async () => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  [osoba, agent, tvrtkaId] = [await ured.dodajKorisnika("Ana Horvat", "osoba"), await ured.dodajKorisnika("Claude", "agent"), await ured.dodajTvrtku({ naziv: "Primjer d.o.o." })];
  await ured.dajPristup(osoba, tvrtkaId);
  await ured.dajPristup(agent, tvrtkaId, "predlaze");
  k = await ured.knjige(osoba, tvrtkaId);
  await ucitajPlan(k, gotoviPlan("poduzetnici"), false);
  [ana, ivo, radnik] = await k.spremiRadnike([
    { ...PRAZNA_PLACA, sifra: "V1", ime: "Ana", prezime: "Čavić", oib: "12345678903", opcina: "01333", iban: "HR1210010051863000160", uloge: ["vlasnik"] },
    { ...PRAZNA_PLACA, sifra: "V2", ime: "Ivo", prezime: "Šarić", oib: "69435151530", opcina: "04090", iban: "HR1210010051863000160", uloge: ["suradnik"] },
    { ...PRAZNA_PLACA, sifra: "7", ime: "Žana", prezime: "Đurić", oib: "98765432106", opcina: "01333", opcinaRada: "01333", iban: "HR1210010051863000160", zaposlenOd: "2020-01-01", tjedniSati: 40, bruto: 200_000, nizaStopa: 2300, visaStopa: 3300 },
  ] as any, osoba, osoba) as [string, string, string];
  await k.proknjizi({ datum: "2026-01-01", opis: "Početno stanje", isprava: "PS", stavke: [{ konto: "1000", duguje: 2_000_000 }, { konto: "9400", potrazuje: 2_000_000 }], predlozioId: osoba, odobrioId: osoba });
});
afterEach(async () => {
  expect(await k.provjeri()).toEqual([]);
  await ured.zatvori();
  rmSync(mapa, { recursive: true });
});

const racunaj = (vrsta: VrstaIsplate, iznos: number, x: Partial<RedIsplate> = {}) => izracunajIsplatu(vrsta, { radnikId: "", iznos, unos: "bruto", ...(vrsta !== "dobit" && { stopa: 2000, drugiStup: true }), ...x }, "2026-07-01");
const spremi = async (u: object) => (await zovi("isplata_spremi", { datum: "2026-06-30", datumIsplate: "2026-07-01", osnova: "Odluka skupštine od 30. 6. 2026.", unos: "bruto", ...u })).id as string;
const dobit = (iznos = 1_000_000) => spremi({ vrsta: "dobit", redovi: [{ radnikId: ana, iznos: iznos * 0.6 }, { radnikId: ivo, iznos: iznos * 0.4 }] });
const djelo = (x: object = {}) => spremi({ vrsta: "djelo", osnova: "Ugovor 5/2026", redovi: [{ radnikId: ivo, iznos: 100_000, stopa: 2000, drugiStup: true }], ...x });
const proknjizi = async (id: string) => { const p = await zovi("isplata_pregledaj", { isplataId: id }); await zovi("isplata_proknjizi", { isplataId: id, verzija: p.verzija, trosak: p.ukupno.trosak, neto: p.ukupno.neto }); };
const zadnja = async () => { const { temeljnice } = await k.temeljnice({ od: "2026-01-01", do: "2026-12-31" }, { preskoci: 0, koliko: 100 }), x = temeljnice.reduce((a, t) => (t.broj > a.broj ? t : a)); return { ...x, salda: Object.fromEntries(x.stavke.map((s) => [s.konto, s.duguje - s.potrazuje])) }; };
const izvjesce = async (datum = "2026-07-01", danas = datum) => sastaviJoppd(await k.place(), await k.putni(), await k.isplate(), datum, 1, danas);
async function greske(j: Joppd): Promise<string[]> {
  const put = join(import.meta.dirname, "sheme/joppd"), sheme = readdirSync(put).map((fileName) => ({ fileName, contents: readFileSync(join(put, fileName), "utf8") })), glavna = (s: { fileName: string }) => /^Obrazac[A-Z]+-v/.test(s.fileName);
  return (await validateXML({ xml: { fileName: "obrazac.xml", contents: joppdXml(j, PODNOSITELJ, IZDANJE) }, schema: sheme.filter(glavna), preload: sheme.filter((s) => !glavna(s)) })).errors.map((e) => e.message);
}

test("dobit: 12 % na cijeli iznos, bez doprinosa", () => {
  expect(racunaj("dobit", 1_000_000)).toMatchObject({ dohodak: 1_000_000, porez: 120_000, neto: 880_000, mio1: 0, zdravstveno: 0, trosak: 1_000_000 });
  expect(racunaj("dobit", 880_000, { unos: "neto" }).bruto).toBe(1_000_000);
});

test("drugi dohodak: doprinosi, izdatak autora i porez po nižoj stopi", () => {
  expect(racunaj("djelo", 100_000)).toEqual({ bruto: 100_000, izdatak: 0, osnovica: 100_000, mio1: 7_500, mio2: 2_500, dohodak: 90_000, porez: 18_000, neto: 72_000, zdravstveno: 7_500, trosak: 107_500 });
  expect(racunaj("nadzor", 100_000, { drugiStup: false })).toMatchObject({ mio1: 10_000, mio2: 0, neto: 72_000 });
  expect(racunaj("autor", 100_000)).toEqual({ bruto: 100_000, izdatak: 30_000, osnovica: 70_000, mio1: 5_250, mio2: 1_750, dohodak: 63_000, porez: 12_600, neto: 80_400, zdravstveno: 5_250, trosak: 105_250 });
});

test("neto u bruto: objavljeni koeficijenti i povratak na isti cent", () => {
  expect(racunaj("djelo", 1_000_000, { unos: "neto" }).bruto).toBe(1_388_889);
  expect(racunaj("autor", 1_000_000, { unos: "neto" }).bruto).toBe(1_243_781);
  for (const vrsta of ["dobit", "djelo", "autor", "nadzor"] as const) for (const stopa of [1500, 2000, 2300]) for (let neto = 1; neto < 3_000_000; neto = neto * 3 + 7) {
    const x = racunaj(vrsta, neto, { unos: "neto", ...(vrsta !== "dobit" && { stopa }) });
    expect(Math.abs(x.neto - neto)).toBeLessThanOrEqual(1);
    expect(x.bruto - x.mio1 - x.mio2 - x.porez).toBe(x.neto);
  }
});

test("stopa izvan zakonskih granica, prazan iznos i godina bez pravila", () => {
  expect(() => racunaj("djelo", 100, { stopa: 1400 })).toThrow("od 15 do 23");
  expect(() => racunaj("djelo", 100, { stopa: 2400 })).toThrow("od 15 do 23");
  expect(() => racunaj("djelo", 100, { stopa: undefined })).toThrow("Upišite stopu");
  expect(() => racunaj("dobit", 0)).toThrow("veći od nule");
  expect(() => izracunajIsplatu("dobit", { radnikId: "", iznos: 1, unos: "bruto" }, "2023-05-05")).toThrow("nisu upisana pravila");
});

test("podjela dobiti po udjelima točna je na cent", () => {
  expect(podijeliPoUdjelima(100, [1, 1, 1])).toEqual([34, 33, 33]);
  expect(podijeliPoUdjelima(1_000_001, [6_000, 4_000])).toEqual([600_001, 400_000]);
  expect(podijeliPoUdjelima(100, [0, 0])).toEqual([0, 0]);
});

test("dobit se knjiži, a storno je oslobađa", async () => {
  const id = await dobit();
  await krsi(zovi("isplata_proknjizi", { isplataId: id, verzija: 1, trosak: 1, neto: 1 }), "KN009");
  await proknjizi(id);
  const t = await zadnja();
  expect(t).toMatchObject({ datum: "2026-06-30", nastala: { ekran: "isplate", id }, salda: { "9400": 1_000_000, "2040": -880_000, "2422": -120_000 } });
  await krsi(proknjizi(id), "KN003");
  await krsi(k.obrisiIsplatu(id), "KN003");
  await krsi(k.obrisiRadnika(ana), "KN003", "primatelj isplate");
  await k.spremiRadnike([{ ...(await k.osobe()).find((o) => o.id === ana)!, iban: undefined, opcina: "99999" }], osoba, osoba);
  expect((await izvjesce()).redovi[0]).toMatchObject({ opcina: "01333", nacinIsplate: 1 });
  expect(await rokoviJoppd(k)).toEqual([{ isplata: "2026-07-01", rok: "2026-07-02" }]);
  await k.storniraj({ temeljnicaId: t.id, datum: "2026-07-01", razlog: "Pogreška", odobrioId: osoba });
  expect((await zovi("isplate_popis"))[0]).toMatchObject({ id, storniran: true });
  expect(await rokoviJoppd(k)).toEqual([]);
  await expect(izvjesce()).rejects.toThrow("Na taj dan nema");
});

test("predujam dobiti i drugi dohodak idu na svoja konta", async () => {
  await proknjizi(await spremi({ vrsta: "predujam", redovi: [{ radnikId: ana, iznos: 100_000 }] }));
  expect((await zadnja()).salda).toEqual({ "1312": 100_000, "2040": -88_000, "2422": -12_000 });
  await proknjizi(await djelo());
  expect((await zadnja()).salda).toEqual({ "4620": 100_000, "4624": 7_500, "2330": -72_000, "2421": -18_000, "2433": -10_000, "2434": -7_500 });
  await proknjizi(await spremi({ vrsta: "autor", redovi: [{ radnikId: ivo, iznos: 100_000 }] }));
  expect((await zadnja()).salda).toEqual({ "4621": 100_000, "4624": 5_250, "2331": -80_400, "2421": -12_600, "2433": -7_000, "2434": -5_250 });
});

test("JOPPD: plaća, dobit i honorari istog dana u jednom izvješću koje prolazi službenu shemu", async () => {
  await k.spremiPostavkePlaca({ konta: { bruto: "4200", zdravstvenoTrosak: "4230", neoporezivoTrosak: "4619", neto: "2300", mio1: "2430", mio2: "2431", porez: "2420", zdravstveno: "2432", neoporezivo: "2329", obustave: "2310" }, podnositelj: PODNOSITELJ });
  const n = { mjesec: "2026-06", datumIsplate: "2026-07-01", radnici: (await k.radnici()).flatMap((r) => uobicajeno(r, "2026-06") ?? []) }, placa = zbrojiPlacu(await izracunajObracun(k, n));
  await proknjiziPlacu(k, osoba, await k.spremiPlacu(n, osoba), placa);
  for (const id of [await dobit(), await djelo({ oznaka: "4010" }), await spremi({ vrsta: "autor", redovi: [{ radnikId: ivo, iznos: 100_000, stopa: 2000, drugiStup: true }] })]) await proknjizi(id);
  const j = await izvjesce();
  expect(j).toMatchObject({ oznaka: "26182", osoba: 3 });
  expect(j.redovi.map((r) => [r.stjecatelj, r.primitak, r.opcinaRada, r.bruto, r.dohodak, r.porez, r.isplaceno])).toEqual([
    ["0001", "0001", "01333", 200_000, 160_000, placa.porez, placa.neto], ["4002", "4001", "00000", 100_000, 63_000, 12_600, 80_400], ["4002", "4010", "00000", 100_000, 90_000, 18_000, 72_000],
    ["1001", "1001", "00000", 600_000, 600_000, 72_000, 528_000], ["1001", "1001", "00000", 400_000, 400_000, 48_000, 352_000]]);
  expect(j.redovi[1]).toMatchObject({ od: "2026-01-01", do: "2026-12-31", mjesecOsiguranja: 0, radnoVrijeme: 0, sati: 0, izvanPlace: { izdatak: 30_000, osnovica: 70_000 } });
  const z = zbrojevi(j);
  expect(z.predujam).toEqual([placa.porez, placa.porez, 0, 120_000, 0, 0, 30_600, 0]);
  expect([z.mio1.slice(0, 2), z.mio2.slice(0, 2), [z.zdravstveno[0], z.zdravstveno[4]]]).toEqual([[placa.mio1, 12_750], [placa.mio2, 4_250], [placa.zdravstveno, 12_750]]);
  expect([await greske(j), await greske(await izvjesce("2026-07-01", "2027-02-01"))]).toEqual([[], []]);
  const s = joppdTekst(j, PODNOSITELJ, { podnositelj: PODNOSITELJ }, IZDANJE).split("\r\n"), autor = s[3]!, iznosi = autor.slice(166);
  expect(s.slice(0, -1).every((x) => x.length === 1200)).toBe(true);
  expect(autor.slice(131, 139)).toBe("40024001");
  expect(Array.from({ length: 5 }, (_, i) => Number(iznosi.slice(i * 15, i * 15 + 15)))).toEqual([100_000, 70_000, 5_250, 1_750, 5_250]);
  expect((await obrazacJoppd(j, PODNOSITELJ, "Ana Horvat")).length).toBeGreaterThan(1000);
});

test("Claude otvara JOPPD tek kad mu administrator uključi osobne podatke", async () => {
  await proknjizi(await dobit());
  const izvor = async () => alatiZa(ured, (await ured.poKljucu("otisak"))!, "http://aldo:3000"), poveznica = `http://aldo:3000/#/t/${tvrtkaId}/place/joppd:2026-07-01`, u = { tvrtkaId, datum: "2026-07-01" };
  const veza = await ured.dodajKljuc("otisak", agent);

  const popis = await (await izvor()).pozovi("joppd_popis", { tvrtkaId });
  expect(popis).toEqual([{ datum: "2026-07-01", oznaka: "26182", sadrzi: ["isplata dobiti"], rok: "2026-07-02", poveznica }]);
  await expect((await izvor()).pozovi("joppd_pregledaj", u)).rejects.toThrow("na ekranu Povezivanje");
  await expect((await izvor()).pozovi("joppd_datoteka", u)).rejects.toThrow("samo osoba");

  const sef = await ured.dodajKorisnika("Šef", "osoba", { korisnickoIme: "sef", lozinka: "x", administrator: true });
  await expect(zovi("veza_osobni", { kljucId: veza, dopusteno: true })).rejects.toThrow();
  await zovi("veza_osobni", { kljucId: veza, dopusteno: true }, sef);
  expect(await ured.kljucevi()).toMatchObject([{ id: veza, osobni: true }]);
  await djelo();
  const j = await (await izvor()).pozovi("joppd_pregledaj", u) as any;
  expect(j).toMatchObject({ oznaka: "26182", osoba: 2, poveznica, ukupno: { porez: 1200 }, stranicaA: { podnositelj: null, redaka: 2 } });
  expect(j.stranicaA.iznosi).toEqual([{ oznaka: "V.2.", naziv: expect.stringContaining("dohotka od kapitala"), iznos: 1200 }]);
  expect(j.stranicaB[0]).toMatchObject({ rb: 1, bruto: 6000, porez: 720, isplaceno: 5280, izvanPlace: { izdatak: 0, osnovica: 0 } });
  expect(j.stranicaB[0].oib).toMatch(/^\d{11}$/);
  expect(j.upozorenja).toEqual(expect.arrayContaining([expect.stringContaining("Podnositelj nije upisan"), expect.stringContaining("neproknjiženi nacrti (1)")]));
  expect((await (await izvor()).pozovi("joppd_pregledaj", { ...u, odRetka: 2 }) as any).stranicaB).toHaveLength(1);
  expect((await zovi("joppd_pregledaj", { datum: "2026-07-01" })).redovi).toHaveLength(2);
  expect(JSON.stringify(await zovi("povijest", {}))).not.toContain(j.stranicaB[0].oib);

  await ured.iskljuciModule(agent, ["place"]);
  await expect((await izvor()).pozovi("joppd_pregledaj", u)).rejects.toThrow("Modul Plaće i isplate nije uključen");
  await ured.iskljuciModule(agent, []);
  await zovi("veza_osobni", { kljucId: veza, dopusteno: false }, sef);
  await expect((await izvor()).pozovi("joppd_pregledaj", u)).rejects.toThrow("osobnim podacima");
});

test("Claude priprema nacrt bez osobnih podataka, a osoba ga dopuni i proknjiži", async () => {
  const r = await claude("isplata_predlozi", { vrsta: "djelo", osnova: "Ugovor 7/2026", datumIsplate: "2026-07-01", unos: "neto", primatelji: [{ sifra: "V2", iznos: 720 }] });
  expect(r).toMatchObject({ nedostaje: ["Osobi V2 upišite stopu poreza i mirovinski stup"], ukupno: null, redovi: [{ osoba: { sifra: "V2" } }] });
  expect(JSON.stringify(r)).not.toMatch(/Šarić|69435151530|HR12/);
  expect((await zovi("prijedlozi_modula")).moduli).toMatchObject([{ ekran: "isplate", dio: r.id, oznaka: "2026-07-01", predlozio: "Claude" }]);
  await krsi(zovi("isplata_proknjizi", { isplataId: r.id, verzija: 1, trosak: 0, neto: 0 }), "KN004", "Osobi V2");
  const bolji = await claude("isplata_predlozi", { isplataId: r.id, vrsta: "djelo", osnova: "Ugovor 7/2026", datumIsplate: "2026-07-01", unos: "neto", primatelji: [{ sifra: "V2", iznos: 720, stopa: 20, drugiStup: true }] });
  expect(bolji).toMatchObject({ id: r.id, nedostaje: [], ukupno: { bruto: 1000, neto: 720, trosak: 1075 } });
  expect(radnje.find((x) => x.ime === "isplata_proknjizi")!.alat).toBe(false);
  await spremi({ id: r.id, vrsta: "djelo", unos: "neto", redovi: [{ radnikId: ivo, iznos: 72_000, stopa: 2000, drugiStup: true }] });
  await expect(claude("isplata_predlozi", { isplataId: r.id, vrsta: "djelo", osnova: "x", datumIsplate: "2026-07-01", primatelji: [{ sifra: "V2", iznos: 1 }] })).rejects.toThrow("uređuje osoba");
  await proknjizi(r.id);
  expect((await zovi("prijedlozi_modula")).moduli).toEqual([]);
});

test("upozorenja i zapreke prije knjiženja", async () => {
  const p = async (id: string) => zovi("isplata_pregledaj", { isplataId: id });
  expect((await p(await dobit())).upozorenja).toEqual([]);
  expect((await p(await dobit(3_000_000))).upozorenja).toEqual([expect.stringContaining("Na kontu 9400 je 20.000,00 dobiti, a isplaćuje se 30.000,00")]);
  const radnikov = await p(await spremi({ vrsta: "djelo", redovi: [{ radnikId: radnik, iznos: 10_000 }] }));
  expect(radnikov).toMatchObject({ redovi: [{ stopa: 2300, drugiStup: true }], upozorenja: [expect.stringContaining("Osoba 7 je zaposlena")] });
  await k.spremiRadnike([{ ...(await k.osobe()).find((o) => o.id === ana)!, iban: undefined, opcina: "99276" }], osoba, osoba);
  const strani = await dobit();
  expect(await p(strani)).toMatchObject({ nedostaje: [expect.stringContaining("nerezident")], upozorenja: [expect.stringContaining("nema IBAN")] });
  await krsi(proknjizi(strani), "KN004", "nerezident");
  await krsi(spremi({ vrsta: "dobit", datum: "2026-07-02", redovi: [{ radnikId: ana, iznos: 1 }] }), "KN004", "poslije isplate");
  await krsi(spremi({ vrsta: "dobit", redovi: [{ radnikId: ana, iznos: 1 }, { radnikId: ana, iznos: 1 }] }), "KN004", "dvaput");
  await krsi(spremi({ vrsta: "dobit", oznaka: "4010", redovi: [{ radnikId: ana, iznos: 1 }] }), "KN004", "ugovor o djelu");
  await krsi(spremi({ vrsta: "dobit", redovi: [] }), "KN004", "barem jednog");
});

const napojnice = (x: object = {}, iznos = 100_000) => spremi({ vrsta: "napojnica", osnova: "Interni akt", redovi: [{ radnikId: radnik, iznos }], ...x });

test("napojnica: bez poreza do 3.600 EUR godišnje, a iznad toga 20 % bez doprinosa", () => {
  const n = (iznos: number, isplaceno = 0, kodDrugih?: number) => izracunajIsplatu("napojnica", { radnikId: "", iznos, unos: "bruto", kodDrugih }, "2026-07-01", isplaceno);
  expect(n(360_000)).toEqual({ bruto: 360_000, izdatak: 0, osnovica: 0, mio1: 0, mio2: 0, dohodak: 0, porez: 0, neto: 360_000, zdravstveno: 0, trosak: 360_000, neoporezivo: 360_000 });
  expect(n(360_001)).toMatchObject({ neoporezivo: 360_000, dohodak: 1, porez: 0 });
  expect(n(100_000, 300_000)).toMatchObject({ neoporezivo: 60_000, dohodak: 40_000, porez: 8_000, neto: 92_000, mio1: 0, zdravstveno: 0 });
  expect(n(100_000, 200_000, 150_000)).toMatchObject({ neoporezivo: 10_000, dohodak: 90_000, porez: 18_000 });
  expect(n(100_000, 0, 500_000)).toMatchObject({ neoporezivo: 0, porez: 20_000 });
});

test("napojnice se kroz godinu zbrajaju, a storno i nova godina oslobađaju neoporezivi iznos", async () => {
  await proknjizi(await napojnice({}, 300_000));
  const prva = await zadnja();
  expect(prva.salda).toEqual({ "2329": 300_000, "2323": -300_000 });
  const id = await napojnice({ datumIsplate: "2026-08-03", datum: "2026-08-03" }), p = await zovi("isplata_pregledaj", { isplataId: id });
  expect(p).toMatchObject({ nedostaje: [], ukupno: { bruto: 100_000, neoporezivo: 60_000, porez: 8_000, neto: 92_000 } });
  await k.storniraj({ temeljnicaId: prva.id, datum: "2026-07-01", razlog: "Pogreška", odobrioId: osoba });
  await krsi(zovi("isplata_proknjizi", { isplataId: id, verzija: p.verzija, trosak: p.ukupno.trosak, neto: p.ukupno.neto }), "KN009");
  expect((await zovi("isplata_pregledaj", { isplataId: id })).ukupno).toMatchObject({ neoporezivo: 100_000, porez: 0 });
  await proknjizi(await napojnice({}, 300_000));
  await proknjizi(id);
  expect((await zadnja()).salda).toEqual({ "2329": 100_000, "2323": -92_000, "2421": -8_000 });
  expect((await zovi("isplata_pregledaj", { isplataId: await napojnice({ datumIsplate: "2027-01-15" }) })).ukupno).toMatchObject({ neoporezivo: 100_000 });
  expect(await claude("napojnice_stanje", { godina: 2026 })).toMatchObject({ primljeno: 0, isplaceno: 4000, zaIsplatu: 0, bezPoreza: 3600, osobe: [{ sifra: "7", isplaceno: 3600, preostalo: 0 }] });
});

test("napojnica na JOPPD-u: neoporezivi redak 74 i oporezivi 4001/4056, prema službenoj shemi", async () => {
  await proknjizi(await napojnice({ gotovina: true }, 460_000));
  const j = await izvjesce(), nula = { bruto: 0, porez: 0 };
  expect(j).toMatchObject({ osoba: 1, ukupno: { porez: 20_000, neoporezivi: 360_000, mio1: 0, zdravstveno: 0 } });
  expect(j.redovi).toMatchObject([
    { stjecatelj: "0000", primitak: "0000", opcinaRada: "01333", od: "2026-07-01", do: "2026-07-31", ...nula, sifraNeoporezivog: "74", neoporezivi: 360_000, nacinIsplate: 4, isplaceno: 360_000 },
    { stjecatelj: "4001", primitak: "4056", opcinaRada: "00000", od: "2026-01-01", do: "2026-12-31", bruto: 100_000, izvanPlace: { izdatak: 0, osnovica: 0 }, dohodak: 100_000, osnovicaPoreza: 100_000, porez: 20_000, sifraNeoporezivog: "0", nacinIsplate: 1, isplaceno: 80_000 }]);
  expect(zbrojevi(j).predujam).toEqual([0, 0, 0, 0, 0, 0, 20_000, 0]);
  expect([await greske(j), await greske(await izvjesce("2026-07-01", "2027-02-01"))]).toEqual([[], []]);
  expect(pozivPlatitelja("napojnica", PODNOSITELJ.oib, j.oznaka)).toBe("HR67 12345678903-26182-15");
});

test("rok za JOPPD s napojnicama je 15. u idućem mjesecu, osim kad je isti dan i druga isplata", async () => {
  await proknjizi(await napojnice());
  expect(await rokoviJoppd(k)).toEqual([{ isplata: "2026-07-01", rok: "2026-08-17" }]);
  await proknjizi(await napojnice({ datumIsplate: "2026-12-10" }));
  await proknjizi(await napojnice({ datumIsplate: "2026-12-31" }));
  expect((await rokoviJoppd(k)).slice(0, 3)).toEqual(expect.arrayContaining([{ isplata: "2026-12-10", rok: "2026-12-31" }, { isplata: "2026-12-31", rok: "2027-01-15" }]));
  await proknjizi(await dobit());
  expect(await rokoviJoppd(k)).toContainEqual({ isplata: "2026-07-01", rok: "2026-07-02" });
});

test("napojnica i plaća dijele isti neoporezivi iznos", async () => {
  await proknjizi(await napojnice({}, 350_000));
  const n = (iznos: number) => k.radnici().then((r) => izracunajObracun(k, { mjesec: "2026-07", datumIsplate: "2026-08-05", radnici: r.flatMap((x) => uobicajeno(x, "2026-07") ?? []).map((u) => ({ ...u, neoporezivo: [{ sifra: "74", iznos }] })) }));
  expect((await n(10_000))[0]!.neoporezivo).toEqual([{ sifra: "74", iznos: 10_000 }]);
  await krsi(n(10_001), "KN004", "Razliku isplatite na ekranu Dobit i honorari");
});

test("napojnica: upozorenja, izjava o drugim isplatiteljima i konta", async () => {
  const p = async (id: string) => zovi("isplata_pregledaj", { isplataId: id });
  const id = await napojnice({ gotovina: true, redovi: [{ radnikId: ana, iznos: 10_000 }, { radnikId: radnik, iznos: 10_000, kodDrugih: 355_000 }] });
  expect((await p(id)).upozorenja).toEqual([expect.stringContaining("upisano je još 0,00 napojnica"), expect.stringContaining("Osoba V1 nije zaposlena"), expect.stringContaining("Osobi 7 oporezivi dio")]);
  await proknjizi(id);
  expect(await p(await napojnice({ datumIsplate: "2026-12-10" }, 1_000))).toMatchObject({ redovi: [{ kodDrugih: 355_000 }], ukupno: { neoporezivo: 0, porez: 200 }, upozorenja: expect.arrayContaining([expect.stringContaining("do 31. 12.")]) });
  await krsi(napojnice({ unos: "neto" }), "KN004", "punom iznosu");
  await krsi(spremi({ vrsta: "dobit", gotovina: true, redovi: [{ radnikId: ana, iznos: 1 }] }), "KN004", "samo napojnice");
  const { napojnice: _, obvezaNapojnice, ...stara } = await zovi("isplate_postavke");
  await zovi("isplate_postavke_spremi", { konta: stara });
  expect([obvezaNapojnice, (await zovi("isplate_postavke")).obvezaNapojnice]).toEqual(["2323", "2323"]);
  await zovi("isplate_postavke_spremi", { konta: { ...stara, obvezaNapojnice: "2329" } });
  await expect(p(await napojnice())).rejects.toThrow("istom kontu");
});
