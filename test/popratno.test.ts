import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strFromU8, unzipSync } from "fflate";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { godisnjiIzvjestaji, provjeriRaspored } from "../src/izvjestaji.ts";
import type { Knjige, Stavka } from "../src/knjige.ts";
import { prijavaPd } from "../src/pd.ts";
import { alatiZa, izvediRadnju } from "../src/server/alati.ts";
import type { PregledPrijenosa } from "../src/server/pregledPrijenosa.ts";
import { radnje } from "../src/server/radnje.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import type { Korisnik } from "../src/ured.ts";
import type { Zapis } from "../src/uvoz/nexusdb.ts";
import { uvezi } from "../src/uvoz/prijenos.ts";
import type { IposGodina, IposPodaci } from "../src/uvoz/programi/ipos/izvor.ts";
import { prijavePdv } from "../src/uvoz/programi/ipos/popratno.ts";
import { RASPORED_IPOS } from "../src/uvoz/programi/ipos/raspored.ts";
import { pripremiUvoz } from "../src/uvoz/programi/ipos/uvoz.ts";
import { odvojiZakljucna } from "../src/uvoz/zakljucna.ts";

let mapa: string, ured: SqliteUred, k: Knjige, osoba: string, tvrtkaId: string;
const tko = async (id: string): Promise<Korisnik> => (await ured.korisnici()).find((x) => x.id === id)!;
const zovi = async (ime: string, u: object = {}): Promise<any> => izvediRadnju(ured, await tko(osoba), radnje.find((r) => r.ime === ime)!, { tvrtkaId, ...u });
const pregled = (): Promise<PregledPrijenosa> => zovi("prijenos_pregledaj");
const dokument = (p: PregledPrijenosa, godina: number, kljuc: string) => p.godine.find((g) => g.godina === godina)?.dokumenti.find((d) => d.kljuc === kljuc);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-03-10T10:00:00Z"));
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  osoba = await ured.dodajKorisnika("Ana", "osoba");
  tvrtkaId = await ured.dodajTvrtku({ naziv: "Primjer d.o.o." });
  await ured.dajPristup(osoba, tvrtkaId);
  k = await ured.knjige(osoba, tvrtkaId);
});
afterEach(async () => {
  vi.useRealTimers();
  await ured.zatvori();
  rmSync(mapa, { recursive: true });
});

const glava = (Knjizenje: number, Dokument: number, Broj: number, Datum: string, OpisKnj = ""): Zapis => ({ Knjizenje, Dokument, Broj, Datum, OpisKnj });
const stavka = (Knjizenje: number, Konto: string, iznos: number): Zapis => ({ Knjizenje, Konto, Duguje: iznos > 0 ? iznos : 0, Potrazuje: iznos < 0 ? -iznos : 0 });
const prazni = () => ({ dokumenti: [], stavke: [], zatvaranja: [] });

function primjer(): IposPodaci {
  const g2024: IposGodina = {
    godina: 2024, kupci: prazni(), dobavljaci: prazni(),
    temeljnice: [glava(1, 1, 1, "2024-01-01"), glava(2, 2, 1, "2024-02-10", "Prihod"), glava(3, 2, 2, "2024-03-10", "Trošak"), glava(4, 99, 1, "2024-12-31", "Raspored troškova"), glava(5, 99, 2, "2024-12-31", "Raspored prihoda"), glava(6, 99, 3, "2024-12-31", "Porez na dobit"), glava(7, 99, 4, "2024-12-31", "Dobit u bilanci")],
    stavke: [
      stavka(1, "1000", 5000), stavka(1, "9000", -5000),
      stavka(2, "1000", 1260), stavka(2, "7500", -1000), stavka(2, "7412", -10), stavka(2, "2400", -250),
      stavka(3, "4190", 600), stavka(3, "1400", 50), stavka(3, "1000", -650),
      stavka(4, "4190", -600), stavka(4, "790", 600),
      stavka(5, "7500", 1000), stavka(5, "7412", 10), stavka(5, "790", -1010),
      stavka(6, "8030", 41), stavka(6, "2430", -41),
      stavka(7, "790", 410), stavka(7, "9500", -369), stavka(7, "8030", -41),
    ],
    pdv: [{ DatumOd: "2024-01-01", DatumDo: "2024-03-31", P2301: 1000, P2302: 250, P3301: 200, P3302: 50, P5102: -12.5 }],
    ira: [{ Redbr: 1, FiskalBroj: "1-1-1", Datum: "2024-02-10", Partner: 8, IznosRn: 1250, Osn25: 1000, Por25: 250 }],
    ura: [{ Redbr: 1, Brojrn: "T-5", Datum: "2024-03-10", Naziv: "Dobavljač", IznosRn: 700, Osnov25: 200, PorOdbi25: 50 }],
    imovina: { dokumenti: [glava(1, 4, 1, "2024-12-31")], stavke: [{ Knjizenje: 1, Sifra: 3, NvDug: 1000, IvPot: 250 }] },
    neprocitano: ["virman"],
  };
  const g2025: IposGodina = {
    godina: 2025, kupci: prazni(), dobavljaci: prazni(),
    temeljnice: [glava(1, 1, 1, "2025-01-01"), glava(2, 2, 1, "2025-05-05", "Trošak"), glava(3, 2, 2, "2025-12-31", "Zaključak s knjiženjem")],
    stavke: [
      stavka(1, "1000", 5610), stavka(1, "1400", 50), stavka(1, "2400", -250), stavka(1, "2430", -41), stavka(1, "9000", -5000), stavka(1, "9500", -369),
      stavka(2, "4190", 300), stavka(2, "1000", -300),
      stavka(3, "2430", 41), stavka(3, "1000", -41), stavka(3, "4190", -300), stavka(3, "951", 300),
    ],
  };
  const naziv: Record<string, string> = { 1000: "Žiro račun", 1400: "Pretporez 25%", 2400: "Obveza za PDV 25%", 2430: "Obveza za porez na dobit", 4190: "Usluge", 7412: "Kamate", 7500: "Prihodi", 790: "Razlika", 8030: "Porez na dobit", 9000: "Kapital", 9500: "Dobit", 951: "Gubitak", "0310": "Oprema", "0391": "Ispravak opreme", 4310: "Amortizacija" };
  return {
    konta: [...Object.entries(naziv).map(([Konto, Naziv]) => ({ Konto, Naziv, Sintetika_analitika: "A" })), { Konto: "74", Naziv: "Prihodi od ulaganja", Sintetika_analitika: "S" }],
    partneri: [{ Sifra: 7, Naziv: "Primjer", Naziv_dugi: "Primjer d.o.o.", OIB: "12345678903", Ulica: "Ilica 1", Ptt: "10000", Mjesto: "Zagreb", IBAN: "HR12 1001 0051 8630 0016 0" }, { Sifra: 8, Naziv: "Kupac" }],
    vrste: new Map([[1, "Početno stanje"], [2, "Temeljnica"], [99, "Zaključna knjiženja"]]),
    godine: [g2024, g2025], tvrtka: { Sifra: 7, Naziv: "Primjer", Naziv_dugi: "Primjer d.o.o.", OIB: "12345678903", Ulica: "Ilica 1", Ptt: "10000", Mjesto: "Zagreb", IBAN: "HR12 1001 0051 8630 0016 0" },
    imovina: [{ Sifra: 3, Naziv: "Stroj", Amort: 2, Datum_nabave: "2024-01-15" }], skupineImovine: [{ Sifra: 2, StopaZak: 25, KtoSredstva: "0310", KtoAmort: "0391", KtoTroska: "4310" }],
    joppd: {
      glave: [{ Ident: 2404501, identDatum: "2024-02-14", joppd_vrstaIzv: 1, broj_redova: 2 }],
      stavke: [{ Ident: 2404501, Redbr: 1, oib: "12345678903", ime_prezime: "Izmišljena Iva", joppd_ozn_stjecatelja: 1, joppd_ozn_primitka: 1, Razdoblje_od: "2024-01-01", Razdoblje_do: "2024-01-31", iznos_oporez_primitka: 1000, iznos_dopr_mirov1: 150, iznos_isplate: 700 }],
    },
  };
}
const uvoz = async () => { const plan = pripremiUvoz(primjer()); expect(await uvezi(k, plan, osoba)).toEqual([]); return plan; };

test("polja obrasca PDV-a idu u retke s obrasca, a nepoznata ostaju pod svojom oznakom", () => {
  const [p] = prijavePdv([{ DatumOd: "2024-01-01", DatumDo: "2024-01-31", P1101: 5, P1B01: 7, P2301: 100, P2302: 25, P2C01: 3, P3302: 4.56, P5102: -10, P9999: 1, Napomena: "x" }]);
  expect(p).toEqual({ vrsta: "pdv", godina: 2024, podaci: {
    od: "2024-01-01", do: "2024-01-31", prije: -1000, ostalo: [{ oznaka: "P9999", iznos: 100 }],
    redci: [{ redak: "I.1", vrijednost: 500, porez: 0 }, { redak: "I.11", vrijednost: 700, porez: 0 }, { redak: "II.3", vrijednost: 10000, porez: 2500 }, { redak: "II.12", vrijednost: 300, porez: 0 }, { redak: "III.3", vrijednost: 0, porez: 456 }],
  } });
});

test("raspored starijeg kontnog plana ima samo postojeće pozicije", () => {
  expect(() => provjeriRaspored(RASPORED_IPOS)).not.toThrow();
});

test("zaključna knjiženja prepoznaju se po kontima, a obična knjiženja na kraju godine ostaju", () => {
  const t = (stavke: Stavka[], datum = "2025-12-31") => odvojiZakljucna([{ datum, opis: "Opis", isprava: "2-1", stavke }]).map((x) => [x.isprava, x.stavke.map((s) => s.konto)]);
  const s = (konto: string, iznos: number): Stavka => (iznos > 0 ? { konto, duguje: iznos } : { konto, potrazuje: -iznos });
  expect(t([s("4190", -300), s("790", 300)])).toEqual([["Zaključak", ["4190", "790"]]]);
  expect(t([s("7500", 300), s("9500", -300)])).toEqual([["Zaključak", ["7500", "9500"]]]);
  expect(t([s("4190", -300), s("951", 300), s("2430", 41), s("1000", -41)])).toEqual([["2-1", ["2430", "1000"]], ["Zaključak", ["4190", "951"]]]);
  expect(t([s("4310", 700), s("0391", -700)])).toEqual([["2-1", ["4310", "0391"]]]);
  expect(t([s("9500", 300), s("9400", -300)])).toEqual([["2-1", ["9500", "9400"]]]);
  expect(t([s("1200", 300), s("7500", -300)])).toEqual([["2-1", ["1200", "7500"]]]);
  expect(t([s("4190", -300), s("790", 300)], "2025-06-30")).toEqual([["2-1", ["4190", "790"]]]);
});

test("zaključene prenesene godine imaju račun dobiti i gubitka, a gubitak se nudi u sljedećoj prijavi", async () => {
  await uvoz();
  const g = await godisnjiIzvjestaji(k, 2025, "2026-03-10");
  expect([g.prethodna["rdg:IX"], g.prethodna["rdg:X"], g.prethodna["rdg:III.7"], g.prethodna["rdg:XII"]]).toEqual([101000, 60000, 1000, 4100]);
  expect([g.tekuca["rdg:X"], g.tekuca["rdg:XIII"], g.nerasporedeno]).toEqual([30000, -30000, []]);
  expect(g.tekuca["aktiva:E"]).toBe(g.tekuca["pasiva:F"]);
  const pd = await prijavaPd(k, 2026, "2026-03-10");
  expect(pd.unos.gubici).toEqual([{ godina: 2025, iznos: 30000 }]);
  expect(pd.upozorenja).toContain("Preneseni gubici izračunati su iz knjiga prošlih godina. Usporedite ih s predanom prijavom poreza na dobit.");
});

test("pregled razlikuje dokumente starog programa od sastavljenih i kaže što nedostaje", async () => {
  await uvoz();
  const p = await pregled(), stanje = (g: number, d: string) => dokument(p, g, d)?.stanje;
  expect(p.izvori).toMatchObject([{ program: "iPOS", od: "2024-01-01", do: "2025-12-31" }]);
  expect(p.provjereno).toEqual(["2024-12-31", "2025-12-31"]);
  expect(p.godine.map((g) => g.godina)).toEqual([2025, 2024]);
  expect(["bilanca", "rdg", "pd-izracun", "gfi-pod", "pdv", "pdv-knjige", "ira", "ura", "zbirne", "joppd"].map((d) => stanje(2024, d))).toEqual(["sastavljeno", "sastavljeno", "nacrt", "nedostaje", "preneseno", "sastavljeno", "preneseno", "preneseno", "nema", "preneseno"]);
  expect(["pd", "gfi-pod", "pdv", "joppd"].map((d) => stanje(2025, d))).toEqual(["nacrt", "nacrt", undefined, "nema"]);
  expect(dokument(p, 2024, "pdv")!.poruke).toEqual([{ poruka: "Porez i pretporez slažu se s knjigama" }]);
  expect(p.imovina).toEqual({ ukupno: 1, nepotvrdeno: 1 });
  expect(p.napomene.join("\n")).toMatch(/tablica virman[\s\S]*JOPPD 24045: u zaglavlju piše 2 redaka, a zapisano ih je 1[\s\S]*Konto 0310: u popisu imovine je 1\.000,00, a u knjigama na dan 31\.12\.2025 0,00/);
  expect(await zovi("prijenos_tvrtka")).toEqual({ naziv: "Primjer d.o.o.", oib: "12345678903", adresa: "Ilica 1", postanskiBroj: "10000", mjesto: "Zagreb", iban: "HR1210010051863000160" });
});

test("sve se može preuzeti odjednom, po godinama i s popisom", async () => {
  await uvoz();
  const zip = await zovi("prijenos_sve"), d = unzipSync(new Uint8Array(Buffer.from(zip.sadrzaj, "base64"))), imena = Object.keys(d);
  expect(zip.naziv).toBe("Primjer d.o.o. prijenos.zip");
  expect(imena).toEqual(expect.arrayContaining(["00 Popis.txt", "2024/Bilanca 2024.pdf", "2024/Izračun poreza na dobit 2024.pdf", "2024/Prijave PDV-a 2024.pdf", "2024/Izvješća JOPPD 2024.pdf", "2025/Prijava poreza na dobit 2025.pdf"]));
  expect(imena.filter((i) => i.endsWith(".pdf")).every((i) => strFromU8(d[i]!.slice(0, 5)) === "%PDF-")).toBe(true);
  expect(strFromU8(d["00 Popis.txt"]!)).toContain("Ovo nisu potvrde o predaji");
  expect((await zovi("prijenos_dokument", { godina: 2024, kljuc: "ira" })).naziv).toBe("Knjiga izlaznih računa 2024.pdf");
  await expect(zovi("prijenos_dokument", { godina: 2025, kljuc: "ira" })).rejects.toThrow("ne može složiti");
});

test("bez prenesenih knjiga nema se što pokazati, a isključeni moduli se ne vide", async () => {
  expect((await pregled()).izvori).toEqual([]);
  await expect(zovi("prijenos_sve")).rejects.toThrow("nema prenesenih knjiga");
  await uvoz();
  await ured.izmijeniTvrtku(tvrtkaId, { naziv: "Primjer d.o.o.", iskljuceni: ["porezi", "place", "imovina"] });
  const p = await pregled();
  expect(p.imovina).toBeNull();
  expect([dokument(p, 2024, "pdv"), dokument(p, 2024, "joppd"), dokument(p, 2024, "bilanca")?.stanje]).toEqual([undefined, undefined, "sastavljeno"]);
});

test("agent vidi pregled, a preneseni podaci se ne mogu mijenjati", async () => {
  await uvoz();
  const agent = await ured.dodajKorisnika("Claude", "agent");
  await ured.dajPristup(agent, tvrtkaId, "predlaze");
  expect(await alatiZa(ured, await tko(agent)).pozovi("prijenos_pregledaj", { tvrtkaId })).toMatchObject({ godine: [{ godina: 2025 }, { godina: 2024 }] });
  expect((await k.stanje()).preneseno).toBe(true);
});
