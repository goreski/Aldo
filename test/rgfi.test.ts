import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { unzipSync, strFromU8 } from "fflate";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Knjige } from "../src/knjige.ts";
import { napuniProbu } from "../src/proba.ts";
import { dugotrajna, type GodinaRgfi, kategorija, type PregledRgfi, SEKCIJE, SVE_SEKCIJE, type UnosRgfi, type VrstaRgfi } from "../src/rgfi.ts";
import type { Sredstvo } from "../src/imovina.ts";
import { alatiZa, izvediRadnju } from "../src/server/alati.ts";
import { radnje } from "../src/server/radnje.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import type { Korisnik } from "../src/ured.ts";
import { nepopunjena } from "../web/src/poljaIzmjene.ts";

type Pregled = PregledRgfi & { dokumenti: { id: string; vrsta: VrstaRgfi; dokumentId: string; naziv: string; zastario: boolean; potpisao: string | null }[]; gotovi: VrstaRgfi[]; predaje: { id: string; promijenjeno: boolean; stanje: { dokumenti: unknown[] } }[] };
let mapa: string, ured: SqliteUred, k: Knjige, osoba: string, agent: string, tvrtkaId: string;
const tko = async (id: string): Promise<Korisnik> => (await ured.korisnici()).find((x) => x.id === id)!;
const zovi = async (ime: string, u: object = {}): Promise<any> => izvediRadnju(ured, await tko(osoba), radnje.find((r) => r.ime === ime)!, { tvrtkaId, ...u });
const claude = async (ime: string, u: object = {}): Promise<any> => alatiZa(ured, await tko(agent)).pozovi(ime, { tvrtkaId, ...u });
const pregled = (godina = 2026): Promise<Pregled> => zovi("rgfi_pregledaj", { godina });
const spremi = (godina: number, unos: UnosRgfi) => zovi("rgfi_spremi", { godina, ...unos });
async function citaj(b64: string): Promise<{ stranica: number; tekst: string }> {
  const d = await getDocument({ data: new Uint8Array(Buffer.from(b64, "base64")), verbosity: 0 }).promise, t: string[] = [];
  for (let i = 1; i <= d.numPages; i++) t.push((await (await d.getPage(i)).getTextContent()).items.map((x) => ("str" in x ? x.str : "")).join(""));
  const stranica = d.numPages;
  await d.loadingTask.destroy();
  return { stranica, tekst: t.join("").replace(/\s+/g, "") };
}
const bez = (t: string) => t.replace(/\s+/g, "");
async function dovrsen(godina = 2026): Promise<UnosRgfi> {
  const p = await pregled(godina), nema = SVE_SEKCIJE.filter((s) => SEKCIJE[s].vrsta === "pitanje");
  return {
    ...p.unos, drustvo: { ...p.unos.drustvo, mb: "01234567" }, zastupnik: "Ana Horvat", sastavljeno: `${godina + 1}-03-05`, zaposlenih: 2, zaposlenihPrije: 2, biljeske: { ...p.prijedlozi, djelatnost: "Društvo se bavi dizajnom." }, nema,
    odluka: { datum: `${godina + 1}-03-08`, donosi: "skupstina", potpisuje: "Ana Horvat", prijedlog: false, raspodjela: [{ namjena: p.rezultat > 0 ? "zadrzana" : "prijenos", iznos: Math.abs(p.rezultat) }] },
  };
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  osoba = await ured.dodajKorisnika("Ana", "osoba");
  agent = await ured.dodajKorisnika("Claude", "agent");
  tvrtkaId = await ured.dodajTvrtku({ naziv: "Primjer d.o.o." });
  await ured.dajPristup(osoba, tvrtkaId);
  await ured.dajPristup(agent, tvrtkaId, "predlaze");
  k = await ured.knjige(osoba, tvrtkaId);
  vi.setSystemTime(new Date("2026-12-24T10:00:00Z"));
  await napuniProbu(k, osoba, "Primjer d.o.o.", "2026-12-24");
  vi.setSystemTime(new Date("2027-03-10T10:00:00Z"));
});
afterEach(async () => {
  vi.useRealTimers();
  await ured.zatvori();
  rmSync(mapa, { recursive: true });
});

test("kategorija: smije se prijeći najviše jedna granica", () => {
  const p = (aktiva: number, netoprihod: number, radnika: number) => kategorija({ aktiva, netoprihod, radnika });
  expect([p(45_000_000, 90_000_000, 10), p(99_000_000, 90_000_000, 10), p(99_000_000, 90_000_001, 10), p(500_000_001, 1_000_000_001, 5), p(9e9, 9e9, 5)]).toEqual(["mikro", "mikro", "mali", "srednji", "veliki"]);
});

test("Aldo ne potvrđuje umjesto osobe: dok nema odgovora, bilješke i odluke nisu gotove", async () => {
  const p = await pregled();
  expect(p).toMatchObject({ zavrsena: true, uKnjigama: true, spremljeno: false, potrebno: ["bilanca", "rdg", "biljeske", "odluka-gfi", "odluka-dobit"], gotovi: ["bilanca", "rdg"], unos: { drustvo: { pravniOblik: "d.o.o." }, nema: [] } });
  expect(p.nedostaje.map((n) => n.poruka)).toEqual(expect.arrayContaining(["Bilješka bez odgovora: Događaji nakon datuma bilance", "Upišite matični broj društva"]));
  const nacrt = await citaj((await zovi("rgfi_obrazac", { godina: 2026, vrsta: "biljeske" })).sadrzaj);
  expect(nacrt.tekst).toContain(bez("[Dopunite: događaji nakon datuma bilance]"));
  expect(await zovi("rgfi_dokumenti_spremi", { godina: 2026 })).toEqual({ spremljeno: ["Bilanca", "Račun dobiti i gubitka"], preskoceno: ["Bilješke uz financijske izvještaje", "Odluka o utvrđivanju financijskih izvještaja", "Odluka o upotrebi dobiti ili pokriću gubitka"] });
  await expect(zovi("rgfi_predaja_upisi", { godina: 2026, datum: "2027-03-10", svrha: "objava" })).rejects.toThrow("Još nije gotovo");
});

test("cijela godina: bilješke, odluke, predaja, rok u kalendaru i ponovna predaja nakon ispravka", async () => {
  await spremi(2026, await dovrsen());
  const p = await pregled();
  expect([p.nedostaje, p.spremljeno, p.gotovi.length]).toEqual([[], true, 5]);
  const b = await citaj((await zovi("rgfi_obrazac", { godina: 2026, vrsta: "biljeske" })).sadrzaj);
  for (const t of ["Matični broj01234567", "Društvo se bavi dizajnom.", "mikro poduzetnik", "Nakon datuma bilance nije bilo značajnih događaja", "Neto vrijednost 31.12.2026."]) expect(b.tekst).toContain(bez(t));
  expect(b.tekst).not.toContain("[Dopunite");
  const o = await citaj((await zovi("rgfi_obrazac", { godina: 2026, vrsta: "odluka-gfi" })).sadrzaj);
  expect(o.tekst).toContain(bez("skupština društva Primjer d.o.o."));

  const { id } = await zovi("rgfi_predaja_upisi", { godina: 2026, datum: "2027-03-10", svrha: "oboje", oznaka: "12-34" });
  const nakon = await pregled();
  expect(nakon.dokumenti.map((d) => d.vrsta).sort()).toEqual(["bilanca", "biljeske", "odluka-dobit", "odluka-gfi", "rdg"]);
  expect(nakon.predaje).toMatchObject([{ promijenjeno: false, stanje: { dokumenti: { length: 5 } } }]);
  expect((await k.obavljeniRokovi()).map((r) => r.kljuc)).toEqual(expect.arrayContaining(["gfi-objava:2026", "gfi-statistika:2026"]));
  expect((await zovi("rgfi_popis") as GodinaRgfi[]).find((g) => g.godina === 2026)).toMatchObject({ statistika: "2027-03-10", objava: "2027-03-10", dokumenata: 5 });
  expect(await zovi("rgfi_dokumenti_spremi", { godina: 2026 })).toEqual({ spremljeno: [], preskoceno: [] });

  await k.proknjizi({ datum: "2026-12-31", opis: "Naknadno", isprava: "N-1", predlozioId: osoba, odobrioId: osoba, stavke: [{ konto: "4100", duguje: 1000 }, { konto: "1000", potrazuje: 1000 }] });
  const poslije = await pregled();
  expect(poslije.predaje[0]!.promijenjeno).toBe(true);
  expect(poslije.dokumenti.filter((d) => d.zastario).map((d) => d.vrsta)).toEqual(expect.arrayContaining(["bilanca", "rdg"]));
  expect(poslije.nedostaje).toMatchObject([{ uz: "odluke" }]);

  await zovi("rgfi_predaja_ukloni", { predajaId: id });
  expect((await k.obavljeniRokovi()).filter((r) => r.kljuc.startsWith("gfi-"))).toEqual([]);
});

test("potpisani primjerak zamjenjuje izvornik, a promijenjene knjige se vide i na njemu", async () => {
  await spremi(2026, await dovrsen());
  await zovi("rgfi_dokumenti_spremi", { godina: 2026 });
  const b = (await pregled()).dokumenti.find((d) => d.vrsta === "biljeske")!, id = await k.dodajPotpisani({ naziv: "Bilješke-potpisano.pdf", sadrzaj: new Uint8Array([1, 2, 3]), izvornikId: b.dokumentId, vlasnik: "Ana Horvat", izdao: "Fina" }, osoba);
  const potpisan = (await pregled()).dokumenti.find((d) => d.vrsta === "biljeske")!;
  expect(potpisan).toMatchObject({ dokumentId: id, potpisao: "Ana Horvat", zastario: false });
  await zovi("rgfi_dokumenti_spremi", { godina: 2026 });
  expect((await pregled()).dokumenti.find((d) => d.vrsta === "biljeske")!.dokumentId).toBe(id);
  await spremi(2026, { ...(await pregled()).unos, zastupnik: "Iva Ivić" });
  expect((await pregled()).dokumenti.find((d) => d.vrsta === "biljeske")!.zastario).toBe(true);
});

test("godina prije Alda: čuvaju se dodani dokumenti i datum predaje, a ništa ne nedostaje", async () => {
  const { id } = await k.dodajDokument("GFI 2019.pdf", new Uint8Array([9]), osoba);
  await zovi("rgfi_dokument_dodaj", { godina: 2019, vrsta: "bilanca", dokumentId: id });
  await zovi("rgfi_predaja_upisi", { godina: 2019, datum: "2020-04-28", svrha: "oboje" });
  expect(await pregled(2019)).toMatchObject({ uKnjigama: false, potrebno: [], nedostaje: [], upozorenja: [], dokumenti: [{ naziv: "GFI 2019.pdf", zastario: false }], predaje: [{ promijenjeno: false }] });
  expect((await zovi("rgfi_popis") as GodinaRgfi[]).at(-1)).toMatchObject({ godina: 2019, objava: "2020-04-28", uKnjigama: false });
  expect((await k.dokumenti()).find((d) => d.id === id)!.stanje).toBe("spremljen");
  const zip = unzipSync(new Uint8Array(Buffer.from((await zovi("rgfi_paket", { godina: 2019 })).sadrzaj, "base64")));
  expect(Object.keys(zip)).toEqual(["00 Popis.txt", "01 GFI 2019.pdf"]);
});

test("ZIP ima sve za predaju i popis onoga što nedostaje", async () => {
  const zip = unzipSync(new Uint8Array(Buffer.from((await zovi("rgfi_paket", { godina: 2026 })).sadrzaj, "base64"))), popis = strFromU8(zip["00 Popis.txt"]!);
  expect(Object.keys(zip)).toHaveLength(6);
  expect(popis).toContain("(nije dovršeno)");
  expect(popis).toContain("Do 30.4.2027. za statistiku");
});

test("srednji poduzetnik prilaže ono što Aldo ne slaže, a u likvidaciji odluke ne trebaju", async () => {
  const u = await dovrsen();
  await spremi(2026, { ...u, kategorija: "srednji" });
  const p = await pregled();
  expect(p.potrebno).toEqual(expect.arrayContaining(["novcani-tok", "kapital", "godisnji", "revizija"]));
  expect(p.nedostaje.map((n) => n.uz)).toEqual(["prilozi", "prilozi", "prilozi", "prilozi"]);
  await expect(zovi("rgfi_predaja_upisi", { godina: 2026, datum: "2027-03-10", svrha: "objava" })).rejects.toThrow("Priložite sve dokumente");
  await spremi(2026, { ...u, drustvo: { ...u.drustvo, stanje: "likvidacija" } });
  expect((await pregled()).potrebno).toEqual(["bilanca", "rdg", "biljeske"]);
});

test("iduća godina kreće od trajnih podataka, a odgovore treba dati ponovno", async () => {
  await spremi(2025, await dovrsen(2025));
  const p = await pregled(2026);
  expect(p).toMatchObject({ spremljeno: false, unos: { zaposlenihPrije: 2, zastupnik: "Ana Horvat", drustvo: { mb: "01234567" }, biljeske: { djelatnost: "Društvo se bavi dizajnom." }, nema: [] } });
  expect(p.lani!.nema).toContain("dogadaji");
});

test("neispravni unosi se odbijaju, a proturječja se javljaju", async () => {
  const u = await dovrsen();
  await expect(spremi(2026, { ...u, biljeske: { ...u.biljeske, jamstva: "Zadužnica" } })).rejects.toThrow("upisan je tekst i označeno");
  await expect(spremi(2026, { ...u, sastavljeno: "2026-12-31" })).rejects.toThrow("nakon kraja godine");
  await expect(zovi("rgfi_predaja_upisi", { godina: 2026, datum: "2027-03-11", svrha: "objava" })).rejects.toThrow("u budućnosti");
  await k.dodajKonta([{ broj: "9900", naziv: "Dana jamstva" }, { broj: "9950", naziv: "Obveze po jamstvima" }]);
  await k.proknjizi({ datum: "2026-12-31", opis: "Jamstvo", isprava: "J-1", predlozioId: osoba, odobrioId: osoba, stavke: [{ konto: "9900", duguje: 500000 }, { konto: "9950", potrazuje: 500000 }] });
  await spremi(2026, u);
  expect((await pregled()).upozorenja.join(" ")).toContain("Uz bilješku Izvanbilančne obveze i jamstva piše da toga nema");
});

test("neaktivno društvo predaje samo izjavu", async () => {
  const nova = await ured.dodajTvrtku({ naziv: "Mirna d.o.o." });
  await ured.dajPristup(osoba, nova);
  const u = { tvrtkaId: nova }, p = await zovi("rgfi_pregledaj", { ...u, godina: 2026 });
  await (await ured.knjige(osoba, nova)).spremiPostavke({ ...(await k.postavke())!, naziv: "Mirna d.o.o." });
  await zovi("rgfi_spremi", { ...u, godina: 2026, ...p.unos, neaktivan: true, zastupnik: "Ana Horvat", sastavljeno: "2027-03-01" });
  expect(await zovi("rgfi_pregledaj", { ...u, godina: 2026 })).toMatchObject({ potrebno: ["neaktivnost"], gotovi: ["neaktivnost"], nedostaje: [] });
  expect((await citaj((await zovi("rgfi_obrazac", { ...u, godina: 2026, vrsta: "neaktivnost" })).sadrzaj)).tekst).toContain(bez("nije imalo poslovnih događaja"));
});

test("Claude pripremi bilješke, a osoba ih odobri", async () => {
  const p = await claude("rgfi_pregledaj", { godina: 2026 });
  expect(p.aktiva).toBe((await pregled()).aktiva / 100);
  const { izmjenaId } = await claude("izmjena_predlozi", { radnja: "rgfi_spremi", ulaz: { godina: 2026, drustvo: { mb: "01234567" }, biljeske: { djelatnost: "Dizajn i savjetovanje." }, odluka: { raspodjela: [{ namjena: "zadrzana", iznos: 1.5 }] } } });
  const v = await zovi("izmjena_pregledaj", { izmjenaId });
  expect(v.polja.find((x: { put: string }) => x.put === "biljeske.djelatnost")).toMatchObject({ bit: "Dizajn i savjetovanje." });
  expect(v.polja.find((x: { put: string }) => x.put === "nema")).toMatchObject({ vrsta: "popis", obavezno: true, bit: [] });
  expect(nepopunjena(v.polja, Object.fromEntries(v.polja.map((x: { put: string; bit: unknown }) => [x.put, String(x.bit ?? "")])))).toEqual([]);
  expect(v.upozorenja).toEqual(["Broj pitanja u bilješkama bez odgovora: 12. Prijedlog možete odobriti, a na pitanja zatim odgovorite na ekranu RGFI"]);
  await zovi("izmjena_odobri", { izmjenaId, verzija: v.verzija, polja: {} });
  expect(await k.unosRgfi(2026)).toMatchObject({ drustvo: { mb: "01234567", pravniOblik: "d.o.o." }, biljeske: { djelatnost: "Dizajn i savjetovanje.", osnova: expect.any(String) }, nema: [], odluka: { raspodjela: [{ iznos: 150 }] } });
});

test("dugotrajna imovina: kretanje po skupinama, i kad je sredstvo u godini otišlo", () => {
  const s = (x: Partial<Sredstvo>): Sredstvo => ({ id: "1", inventarniBroj: "1", naziv: "x", skupina: "oprema", datumNabave: "2024-05-01", nabavna: 100_000, godisnjaStopa: 2500, konto: "0310", potvrdeno: true, predlozio: "", knjizenja: [], ...x });
  const am = (datum: string, iznos: number, vrsta: "amortizacija" | "izlaz" = "amortizacija") => ({ vrsta, datum, iznos, temeljnica: "", od: null, do: datum.slice(0, 7), nepriznato: 0 });
  expect(dugotrajna([
    s({ knjizenja: [am("2025-12-31", 40_000), am("2026-12-31", 25_000)] }), s({ datumNabave: "2026-02-01", nabavna: 50_000, knjizenja: [am("2026-12-31", 10_000)] }),
    s({ nabavna: 20_000, knjizenja: [am("2025-12-31", 8_000), am("2026-06-15", 2_000, "izlaz")] }), s({ knjizenja: [am("2025-06-01", 0, "izlaz")] }), s({ potvrdeno: false }), s({ datumNabave: "2027-01-01" }),
  ], 2026)).toEqual([{ skupina: "oprema", stope: [2500], nabavnaPrije: 120_000, povecanje: 50_000, smanjenje: 20_000, nabavna: 150_000, ispravakPrije: 48_000, amortizacija: 37_000, ispravakIzlaza: 10_000, ispravak: 75_000, neto: 75_000 }]);
});
