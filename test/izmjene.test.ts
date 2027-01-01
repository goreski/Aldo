import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { z } from "zod";
import type { NaProvjeri } from "../src/dopune.ts";
import type { PregledIzmjene } from "../src/izmjene.ts";
import type { Knjige } from "../src/knjige.ts";
import { obrazacPd } from "../src/obrasci/pd.ts";
import { PRAZAN_PD, pdXml, prijavaPd } from "../src/pd.ts";
import { napuniProbu } from "../src/proba.ts";
import { alatiZa, izvediRadnju } from "../src/server/alati.ts";
import { djelitelj } from "../src/server/euri.ts";
import { opustiSve, polja } from "../src/server/oblikIzmjene.ts";
import { NAZIVI_RADNJI } from "../src/server/povijest.ts";
import { NAZIVI_IZBORA, PREDLOZIVO } from "../src/server/predlozivo.ts";
import { radnje } from "../src/server/radnje.ts";
import { DRUGI_PUT, putevi, SAMO_OSOBA } from "../src/server/zaAgenta.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import type { Korisnik } from "../src/ured.ts";
import { en } from "../web/src/en.ts";
import { nazivPolja } from "../web/src/poljaIzmjene.ts";

let mapa: string, ured: SqliteUred, k: Knjige, osoba: string, agent: string, tvrtkaId: string;
const tko = async (id: string): Promise<Korisnik> => (await ured.korisnici()).find((x) => x.id === id) ?? { id, ime: "Claude", vrsta: "agent" } as Korisnik;
const zovi = async (ime: string, u: object = {}, korisnik = osoba): Promise<any> => izvediRadnju(ured, await tko(korisnik), radnje.find((r) => r.ime === ime)!, { tvrtkaId, ...u });
const claude = async (ime: string, u: object = {}): Promise<any> => alatiZa(ured, await tko(agent)).pozovi(ime, { tvrtkaId, ...u });
const predlozi = (radnja: string, ulaz: object, ostalo: object = {}) => claude("izmjena_predlozi", { radnja, ulaz, ...ostalo });
const pregled = (izmjenaId: string): Promise<PregledIzmjene> => zovi("izmjena_pregledaj", { izmjenaId });
const odobri = async (izmjenaId: string, upisano: object = {}) => zovi("izmjena_odobri", { izmjenaId, verzija: (await pregled(izmjenaId)).verzija, polja: upisano });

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

test("Claude predlaže zadana konta, a mijenjaju se tek kad osoba odobri", async () => {
  const prije = (await k.postavke())!, konta = await k.konta(), drugi = konta.find((x) => x.broj.startsWith("10") && x.broj !== prije.konta.banka)!.broj;
  const zadana = await claude("zadana_konta");
  expect(zadana[0]).toMatchObject({ radnja: "postavke_spremi", spremljeno: { banka: prije.konta.banka } });
  const { izmjenaId, nedostaje } = await predlozi("postavke_spremi", { konta: { banka: drugi } }, { razlog: "Glavni račun je u drugoj banci" });
  expect(nedostaje).toBeUndefined();
  expect(await k.postavke()).toEqual(prije);
  expect(((await zovi("prijedlozi_modula")) as NaProvjeri).izmjene).toMatchObject([{ id: izmjenaId, naziv: "Izmjena podataka tvrtke", predlozio: "Claude" }]);
  expect((await zovi("na_provjeri"))[tvrtkaId]).toBeGreaterThan(0);
  const p = await pregled(izmjenaId);
  expect(p).toMatchObject({ razlog: "Glavni račun je u drugoj banci", zapreka: null, polja: [{ put: "konta.banka", vrsta: "konto", sada: prije.konta.banka, bit: drugi }] });
  await odobri(izmjenaId);
  expect(await k.postavke()).toMatchObject({ ...prije, konta: { ...prije.konta, banka: drugi } });
  expect(((await zovi("prijedlozi_modula")) as NaProvjeri).izmjene).toEqual([]);
  expect(await claude("izmjene_popis")).toMatchObject([{ izmjenaId, stanje: "odobreno" }]);
  const { zapisi } = await zovi("povijest", { tvrtkaId, vrsta: "prijedlog" });
  expect(zapisi[0]).toMatchObject({ radnja: "izmjena_predlozi", ekran: `izmjena/${izmjenaId}` });
});

test("nepotpune postavke čekaju da ih osoba dopuni", async () => {
  const nova = await ured.dodajTvrtku({ naziv: "Nova d.o.o." });
  await ured.dajPristup(osoba, nova);
  await ured.dajPristup(agent, nova, "predlaze");
  const u = { tvrtkaId: nova }, knjige = await ured.knjige(osoba, nova);
  const plan = await predlozi("kontni_plan_ucitaj", { plan: "poduzetnici" }, u);
  expect((await zovi("izmjena_pregledaj", { ...u, izmjenaId: plan.izmjenaId })).upozorenja[0]).toMatch(/Novih konta: \d{3}/);
  const izvedi = async (id: string, polja = {}) => zovi("izmjena_odobri", { ...u, izmjenaId: id, polja, verzija: (await zovi("izmjena_pregledaj", { ...u, izmjenaId: id })).verzija });
  await izvedi(plan.izmjenaId);
  expect((await knjige.konta()).length).toBeGreaterThan(100);

  const o = await predlozi("place_postavke_spremi", { podnositelj: { oznaka: 1, mjesto: "Zagreb" } }, u);
  expect(o.nedostaje).toEqual(["podnositelj.ulica", "podnositelj.kucniBroj", "podnositelj.email"]);
  await expect(izvedi(o.izmjenaId)).rejects.toThrow();
  const druga = await predlozi("place_postavke_spremi", { podnositelj: { ulica: "Ilica" } }, { ...u, izmjenaId: o.izmjenaId });
  expect(druga).toMatchObject({ izmjenaId: o.izmjenaId, nedostaje: ["podnositelj.kucniBroj", "podnositelj.email"] });
  await izvedi(o.izmjenaId, { "podnositelj.kucniBroj": "1", "podnositelj.email": "ana@primjer.hr" });
  expect(await knjige.postavkePlaca()).toMatchObject({ konta: { bruto: "4200" }, podnositelj: { mjesto: "Zagreb", ulica: "Ilica", kucniBroj: "1" } });

  const t = await predlozi("postavke_spremi", { uSustavuPdv: true, mjesto: "Zagreb", postanskiBroj: "10000" }, u);
  expect(t.nedostaje).toEqual(["oib", "adresa", "iban"]);
});

test("iznosi idu u eurima, a spremaju se u centima", async () => {
  const oblik = await claude("izmjena_oblik", { radnja: "putni_postavke_spremi" });
  expect(oblik.ulaz.properties.dnevnica).toMatchObject({ type: "number", maximum: 30 });
  expect(oblik.ulaz.required).toBeUndefined();
  const { izmjenaId } = await predlozi("putni_postavke_spremi", { dnevnica: 25.5, kilometar: 0.4 });
  expect((await pregled(izmjenaId)).polja).toEqual(expect.arrayContaining([expect.objectContaining({ put: "dnevnica", vrsta: "iznos", decimala: 2, bit: 2550 })]));
  await odobri(izmjenaId, { kilometar: 45 });
  expect(await k.postavkePutnih()).toMatchObject({ dnevnica: 2550, kilometar: 45 });
  await expect(predlozi("putni_postavke_spremi", { dnevnica: 25.555 })).rejects.toThrow("previše decimala");
});

test("odbijeno se ne izvodi, a Claude vidi razlog", async () => {
  const prije = await k.postavke(), { izmjenaId } = await predlozi("postavke_spremi", { rokPlacanja: 30 });
  await zovi("izmjena_odbij", { izmjenaId, komentar: "Ostaje 15 dana" });
  expect(await k.postavke()).toEqual(prije);
  expect(await claude("izmjene_popis")).toMatchObject([{ stanje: "odbijeno", komentar: "Ostaje 15 dana" }]);
  await expect(odobri(izmjenaId)).rejects.toThrow("ne postoji");
  const drugi = await predlozi("postavke_spremi", { rokPlacanja: 45 });
  await claude("izmjena_povuci", { izmjenaId: drugi.izmjenaId });
  expect(await k.izmjene()).toEqual([]);
});

test("odobrava se samo ono što je osoba vidjela, i samo jednom", async () => {
  const { izmjenaId } = await predlozi("postavke_spremi", { rokPlacanja: 30 }), { verzija } = await pregled(izmjenaId);
  await k.spremiPostavke({ ...(await k.postavke())!, rokPlacanja: 20 });
  await expect(zovi("izmjena_odobri", { izmjenaId, verzija })).rejects.toThrow("u međuvremenu promijenili");
  const nova = (await pregled(izmjenaId)).verzija, ishodi = await Promise.allSettled([zovi("izmjena_odobri", { izmjenaId, verzija: nova }), zovi("izmjena_odobri", { izmjenaId, verzija: nova })]);
  expect(ishodi.map((x) => x.status).sort()).toEqual(["fulfilled", "rejected"]);
});

test("greške Claude dobije odmah, s uputom što dalje", async () => {
  await expect(claude("postavke_spremi", { konta: { banka: "1000" } })).rejects.toThrow("izmjena_predlozi");
  await expect(predlozi("postavke_spremi", { banka: "1000" })).rejects.toThrow("Nepoznat podatak banka");
  await expect(predlozi("postavke_spremi", { konta: { banka: "x" } })).rejects.toThrow("od 3 do 8 znamenki");
  await expect(predlozi("postavke_spremi", { rokPlacanja: (await k.postavke())!.rokPlacanja })).rejects.toThrow("nema što odobriti");
  await expect(predlozi("kontni_plan_ucitaj", { plan: "poduzetnici", samoPregled: true })).rejects.toThrow("samoPregled");
  expect((await predlozi("postavke_spremi", { konta: { banka: "1099999" } })).upozorenja[0]).toContain("1099999");
});

test("module klijenta odobrava administrator, a izmjenu vidi samo tko ima njezin modul", async () => {
  const { izmjenaId } = await predlozi("tvrtka_izmijeni", { iskljuceni: ["proracun", "ulaganja"] });
  expect((await pregled(izmjenaId)).zapreka).toBe("Ovo smije samo administrator");
  await expect(odobri(izmjenaId)).rejects.toThrow("administrator");
  const sef = await ured.dodajKorisnika("Šef", "osoba", { korisnickoIme: "sef", lozinka: "x", administrator: true });
  await ured.dajPristup(sef, tvrtkaId);
  await zovi("izmjena_odobri", { izmjenaId, verzija: (await pregled(izmjenaId)).verzija }, sef);
  const place = await predlozi("place_postavke_spremi", { konta: { bruto: "4209" } });
  await ured.iskljuciModule(osoba, ["place"]);
  await expect(pregled(place.izmjenaId)).rejects.toThrow("ne postoji");
  expect(((await zovi("prijedlozi_modula")) as NaProvjeri).izmjene).toEqual([]);
});

test("Claude u prijavi poreza na dobit sve iznose dobiva u eurima, a obrazac i datoteka nose iste", async () => {
  const unos = async (gubici: { godina: number; iznos: number }[], povecanje = 0) => {
    await k.spremiUnosPd(2026, { ...PRAZAN_PD, sifraDjelatnosti: "74120", brojZaposlenih: 1, iznosi: { 25: povecanje }, gubici }, osoba);
    const d = await prijavaPd(k, 2026, "2026-12-20"), p = (await k.postavke())!, pdf = await getDocument({ data: await obrazacPd(d, p, false), verbosity: 0 }).promise;
    const list = (await (await pdf.getPage(4)).getTextContent()).items.map((x) => ("str" in x ? x.str : "")).join("|");
    return { d, claude: await claude("pd_prijava", { godina: 2026 }), xml: pdXml(d, p, { id: "11111111-1111-4111-8111-111111111111", vrijeme: "2026-12-20T10:00:00", autor: "Ana" }), list };
  };
  const { redci } = await prijavaPd(k, 2026, "2026-12-20"), rezultat = redci["3"]! - redci["4"]!;
  const a = await unos([{ godina: 2021, iznos: 5_000 }, { godina: 2024, iznos: 12_000 }], -rezultat);
  const red = (g: number) => a.claude.gubici.find((x: { godina: number }) => x.godina === g);
  expect(red(2024)).toEqual({ godina: 2024, preneseni: 120, dobit: 0, gubitak: 0, prestaje: 0, zaPrijenos: 120 });
  expect(red(2021)).toEqual({ godina: 2021, preneseni: 50, dobit: 0, gubitak: 0, prestaje: 50, zaPrijenos: 0 });
  expect(a.claude.unos.gubici).toEqual([{ godina: 2021, iznos: 50 }, { godina: 2024, iznos: 120 }]);
  expect(a.xml).toMatch(/<Godina02>2024<\/Godina02>\s*<PodatakPG02>120\.00</);
  expect(a.xml).toContain("<PodatakGP02>120.00<");
  expect(a.list).toContain("120,00");
  expect(a.list).not.toContain("12.000,00");
  expect((await unos([], 12_000 - rezultat)).claude.gubici.at(-1)).toMatchObject({ godina: 2026, dobit: 120, gubitak: 0, zaPrijenos: 0 });
  expect((await unos([], -12_000 - rezultat)).claude.gubici.at(-1)).toMatchObject({ godina: 2026, dobit: 0, gubitak: 120, zaPrijenos: 120 });
});

const OBICNI = new Set(["povratnih", "podsjetiPrije", "brojRata", "rokPlacanja", "godina", "broj", "oznaka", "brojZaposlenih", "posto", "stavkaRacuna", "tjedniSati", "djece", "uzdrzavanih", "odmorDana", "prijenos", "zaposlenih", "zaposlenihPrije", "sati", "satiPrije", "neplacenih", "neplacenihPrije", "mjeseciPrije", "domaci", "grad", "zemljaMatice", "kreveti", "pomocni", "danPlacanja", "odMjeseca", "doMjeseca", "hrvi", "podrucjeOd", "podrucjeDo", "invalidnostOd", "invalidnostDo", "udio"]);
test("svaka radnja koja se može predložiti ima naziv, a svako njezino polje naziv i mjernu jedinicu", () => {
  for (const ime of Object.keys(PREDLOZIVO)) {
    const r = radnje.find((x) => x.ime === ime);
    expect(r, ime).toBeDefined();
    expect(NAZIVI_RADNJI[ime], ime).toBeDefined();
    const obidji = (s: any, put: string, kljuc: string, d: number): void => {
      while (s.def.innerType || s.def.in) s = s.def.innerType ?? s.def.in;
      if (s instanceof z.ZodObject) for (const [x, p] of Object.entries(s.shape)) obidji(p, put ? `${put}.${x}` : x, x, djelitelj(x, d));
      else if (s instanceof z.ZodRecord) obidji(s.valueType, `${put}.1`, kljuc, d);
      else if (s instanceof z.ZodArray && !((s.element as any).def.type !== "object")) obidji(s.element, `${put}.0`, kljuc, d);
      else {
        const naziv = nazivPolja(ime, put);
        if (put !== "tvrtkaId" && !(put in (PREDLOZIVO[ime]!.fiksno ?? {})) && !PREDLOZIVO[ime]!.kljuc?.includes(put) && !PREDLOZIVO[ime]!.bez?.includes(put)) expect(naziv, `${ime}: ${put}`).not.toBeNull();
        if (s instanceof z.ZodNumber && d === 1) expect(OBICNI.has(kljuc) || `${ime}: ${put} nema mjernu jedinicu`).toBe(true);
      }
    };
    const shema = z.object(Object.fromEntries(Object.entries(r!.ulaz.shape).filter(([x]) => !PREDLOZIVO[ime]!.bez?.includes(x))) as z.ZodRawShape);
    obidji(shema, "", "", 1);
    expect(() => polja(opustiSve(shema), {}, {}, NAZIVI_IZBORA)).not.toThrow();
  }
  expect(Object.values(NAZIVI_IZBORA).flatMap((x) => Object.values(x)).filter((n) => !/^\d+ %$/.test(n) && !(n in en))).toEqual([]);
  expect([...readFileSync("web/src/poljaIzmjene.ts", "utf8").matchAll(/tr\("([^"]+)"\)/g)].map((m) => m[1]!).filter((n) => !(n in en))).toEqual([]);
});

test("sve što osoba može u sučelju ima put i za Claudea, ili razlog zašto ga nema", () => {
  expect(radnje.map((r) => [r.ime, putevi(r)] as const).filter(([, p]) => p.length !== 1).map(([ime, p]) => `${ime}: ${p.join(" i ") || "nije razvrstana"}`)).toEqual([]);
  const imena = new Set(radnje.map((r) => r.ime)), alati = new Set(radnje.filter((r) => r.alat).map((r) => r.ime));
  expect([...Object.keys(PREDLOZIVO), ...Object.keys(DRUGI_PUT), ...Object.keys(SAMO_OSOBA)].filter((x) => !imena.has(x))).toEqual([]);
  expect(Object.values(DRUGI_PUT).flat().filter((x) => !alati.has(x))).toEqual([]);
});

test("kad nešto nije alat, Claude dozna što može umjesto toga", async () => {
  await expect(claude("racun_izdaj")).rejects.toThrow("Za to koristite: paket_dodaj");
  await expect(claude("partner_izmijeni")).rejects.toThrow("izmjena_predlozi");
  await expect(claude("eracun_posalji")).rejects.toThrow("To radi samo osoba u Aldu: podaci odlaze Poreznoj upravi");
  await expect(claude("nepostojeci")).rejects.toThrow("Taj alat ne postoji");
  const { radnje: moze, samoOsoba } = await claude("izmjena_oblik");
  expect(moze.length).toBe(Object.keys(PREDLOZIVO).length);
  expect(samoOsoba.length).toBeGreaterThan(5);
  for (const { radnja } of moze) expect((await claude("izmjena_oblik", { radnja })).ulaz.type, radnja).toBe("object");
});

test("ispravak temeljnice: Claude pošalje razliku, a osoba vidi staro i novo", async () => {
  const p = { konta: await k.konta(), t: await k.temeljnice({ od: "2020-01-01", do: "2030-01-01" }, { preskoci: 0, koliko: 500 }) };
  const sve = await Promise.all((p.t as any).temeljnice?.map((x: any) => k.temeljnica(x.id)) ?? (p.t as any).map((x: any) => k.temeljnica(x.id))), t = sve.find((x) => x && !x.nastala && !x.storno && !x.storniranaS)!, vezana = sve.find((x) => x?.nastala)!;
  const { izmjenaId } = await predlozi("temeljnica_ispravi", { temeljnicaId: t.id, razlog: "Krivi opis", opis: "Ispravan opis" });
  const v = await pregled(izmjenaId);
  expect(v.predmet).toContain(t.opis);
  expect(v.polja).toEqual([expect.objectContaining({ put: "opis", sada: t.opis, bit: "Ispravan opis" }), expect.objectContaining({ put: "razlog", sada: null, bit: "Krivi opis" }), expect.objectContaining({ put: "nacin", bit: "storno" })]);
  await odobri(izmjenaId);
  expect((await k.temeljnica(t.id))!.storniranaS).not.toBeNull();
  await expect(predlozi("temeljnica_storniraj", { temeljnicaId: vezana.id, razlog: "x", datum: "2026-12-20" })).rejects.toThrow("na drugom ekranu");
  await expect(predlozi("temeljnica_storniraj", { razlog: "x", datum: "2026-12-20" })).rejects.toThrow("Pošaljite temeljnicaId");
});

test("osoba na Provjeri bira hoće li se ispraviti samo iznosi", async () => {
  const godina = new Date().getFullYear(), { id } = await k.proknjizi({ datum: `${godina}-01-15`, opis: "Naknada", isprava: "N-1", predlozioId: osoba, odobrioId: osoba, stavke: [{ konto: "4100", duguje: 500 }, { konto: "1000", potrazuje: 500 }] });
  const { izmjenaId, upozorenja } = await predlozi("temeljnica_ispravi", { temeljnicaId: id, razlog: "Krivi iznos", stavke: [{ konto: "4100", duguje: 6 }, { konto: "1000", potrazuje: 6 }] });
  expect(upozorenja).toBeUndefined();
  await odobri(izmjenaId, { nacin: "iznosi" });
  expect(await k.temeljnica(id)).toMatchObject({ storniranaS: null, ispravci: [{ razlog: "Krivi iznos" }], stavke: [{ duguje: 600 }, { potrazuje: 600 }] });
});

test("osobni podaci stignu do osobe, a Claudeu se ne vraćaju i ne ostaju zapisani", async () => {
  const [r] = await k.radnici(), { izmjenaId } = await predlozi("radnik_spremi", { id: r!.id, telefon: "0911234567", placa: { bruto: 2345.67 } });
  const v = await pregled(izmjenaId);
  expect(v.predmet).toBe(`${r!.ime} ${r!.prezime}`);
  expect(v.polja.map((p) => [p.put, p.bit])).toEqual([["telefon", "0911234567"], ["placa.bruto", 234_567]]);
  const vidi = JSON.stringify([await claude("izmjene_popis"), await claude("izmjena_oblik", { radnja: "radnik_spremi" })]);
  for (const x of [r!.ime, r!.oib, "0911234567"]) expect(vidi).not.toContain(x);
  expect(JSON.stringify((await zovi("povijest", { tvrtkaId })).zapisi)).not.toContain("0911234567");
  await odobri(izmjenaId);
  expect((await k.radnici()).find((x) => x.id === r!.id)).toMatchObject({ ...r, telefon: "0911234567", bruto: 234_567 });
  expect((await k.izmjene(1))[0]!.ulaz).toEqual({});
  await expect(predlozi("radnik_spremi", { telefon: "1" })).rejects.toThrow("radnici_predlozi");
});

test("ostale radnje idu istim putem", async () => {
  const izvedi = async (radnja: string, ulaz: object) => odobri((await predlozi(radnja, ulaz)).izmjenaId);
  const [p] = await k.partneri(), [a] = await k.artikli();
  await izvedi("partner_izmijeni", { partnerId: p!.id, mjesto: "Split", email: null });
  expect((await k.partneri()).find((x) => x.id === p!.id)).toMatchObject({ naziv: p!.naziv, mjesto: "Split" });
  await izvedi("artikl_spremi", { id: a!.id, cijena: 12.3456 });
  expect((await k.artikli()).find((x) => x.id === a!.id)).toMatchObject({ naziv: a!.naziv, cijena: 123_456 });
  await izvedi("artikl_spremi", { naziv: "Novo", jm: "kom", cijena: 5, pdv: "25" });
  expect((await k.artikli()).some((x) => x.naziv === "Novo" && x.aktivan)).toBe(true);
  await izvedi("podsjetnik_spremi", { datum: "2027-01-10", tekst: "Nazvati banku" });
  const { podsjetnici } = await claude("kalendar", { od: "2027-01-01", do: "2027-01-31" });
  await izvedi("podsjetnik_obrisi", { podsjetnikId: podsjetnici[0].id });
  expect(await k.podsjetnici({ od: "2027-01-01", do: "2027-12-31" })).toEqual([]);
  await izvedi("pd_spremi", { godina: 2026, brojZaposlenih: 3, iznosi: { "34.1": 100.5 } });
  expect(await k.unosPd(2026)).toMatchObject({ brojZaposlenih: 3, iznosi: { "34.1": 10_050 } });
  expect((await claude("pd_prijava", { godina: 2026 })).redci["34.1"]).toBe(100.5);
  await izvedi("kalendar_postavke_spremi", { dodatne: [] });
  const [s] = await k.sredstva();
  await izvedi("sredstvo_spremi", { id: s!.id, mjesto: "Skladište" });
  expect((await k.sredstva()).find((x) => x.id === s!.id)).toMatchObject({ mjesto: "Skladište", nabavna: s!.nabavna });
  await izvedi("razdoblje_zakljuci", { doDatuma: "2026-01-31" });
  expect((await k.stanje()).zakljucenoDo).toBe("2026-01-31");
});

test("podatak koji smije biti prazan nije označen kao nedostajući", async () => {
  const p = await predlozi("pd_spremi", { godina: 2025, brojZaposlenih: 2 });
  expect(p.nedostaje).toBeUndefined();
  await odobri(p.izmjenaId);
  expect(await k.unosPd(2025)).toMatchObject({ sifraDjelatnosti: "", brojZaposlenih: 2, darovanja: { priznato: null } });
});

test("amortizacija: osoba odobrava iznos koji je vidjela", async () => {
  const { ukupno } = await claude("amortizacija_pripremi", { mjesec: "2026-12" });
  const { izmjenaId, upozorenja } = await predlozi("amortizacija_proknjizi", { mjesec: "2026-12" });
  expect(upozorenja[0]).toMatch(/^Ukupno se knjiži [\d.,]+ EUR$/);
  expect(ukupno).toBeGreaterThan(0);
  await odobri(izmjenaId);
  await expect(claude("amortizacija_pripremi", { mjesec: "2026-12" })).resolves.toMatchObject({ ukupno: 0 });
});
