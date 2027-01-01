import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import forge from "node-forge";
import { afterEach, beforeAll, beforeEach, expect, test } from "vitest";
import { SignedXml } from "xml-crypto";
import { validateXML } from "xmllint-wasm";
import { kanalRacuna, poveznicaProvjere, rokNapojnice } from "../src/fiskal.ts";
import type { Knjige } from "../src/knjige.ts";
import { type NoviIzlazni, type Postavke, upisiNapojnicu } from "../src/racuni.ts";
import { izvediRadnju } from "../src/server/alati.ts";
import { izracunajZki, porezna, posaljiZaostale, potpisi, procitajCertifikat, uHrvatskoj } from "../src/server/fiskalizacija.ts";
import { radnje } from "../src/server/radnje.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";

const OIB = "12345678903", LOZINKA = "tajna", JIR = "9d6f5bb6-da48-4fcd-a803-4586a025e0e4";
type Par = { kljuc: forge.pki.rsa.PrivateKey; cert: forge.pki.Certificate; pem: string; kljucPem: string };
const godina = new Date().getFullYear();
function izdaj(ime: [string, string][], od?: Par, godina2 = godina + 2): Par {
  const k = forge.pki.rsa.generateKeyPair(2048), c = forge.pki.createCertificate();
  c.publicKey = k.publicKey;
  c.serialNumber = "0a1b2c";
  c.validity.notBefore = new Date(godina - 3, 0, 1);
  c.validity.notAfter = new Date(godina2, 0, 1);
  const dn = ime.map(([shortName, value]) => ({ shortName, value }));
  c.setSubject(dn);
  c.setIssuer(od ? od.cert.subject.attributes : dn);
  c.setExtensions([{ name: "basicConstraints", cA: !od }]);
  c.sign(od?.kljuc ?? k.privateKey, forge.md.sha256.create());
  return { kljuc: k.privateKey, cert: c, pem: forge.pki.certificateToPem(c), kljucPem: forge.pki.privateKeyToPem(k.privateKey) };
}
const uP12 = (p: Par) => Buffer.from(forge.asn1.toDer(forge.pkcs12.toPkcs12Asn1(p.kljuc, [p.cert], LOZINKA, { algorithm: "3des" })).getBytes(), "binary");

let ca: Par, tvrtkin: Par, tudi: Par, istekao: Par, cis: Par, lazni: Par;
beforeAll(() => {
  ca = izdaj([["CN", "Fina Demo CA"], ["C", "HR"]]);
  const za = (oib: string, g?: number) => izdaj([["CN", "FISKAL 1"], ["O", `Primjer d.o.o. HR${oib}`], ["C", "HR"]], ca, g);
  [tvrtkin, tudi, istekao] = [za(OIB), za("11111111119"), za(OIB, godina - 1)];
  cis = izdaj([["CN", "fiskalcistest"], ["C", "HR"]], ca);
  lazni = izdaj([["CN", "fiskalcistest"], ["C", "HR"]]);
});

const POSTAVKE: Postavke = {
  naziv: "Primjer d.o.o.", oib: OIB, adresa: "Ulica 1", postanskiBroj: "10000", mjesto: "Zagreb", iban: "HR1210010051863000160", uSustavuPdv: true, poNaplati: false, prostor: "1", uredaj: "1", rokPlacanja: 15,
  konta: { kupci: "1201", dobavljaci: "2200", prihod: "7510", banka: "1000", pdv: { 25: "2401", 13: "2402", 5: "2403" }, pretporez: { 25: "1401", 13: "1402", 5: "1403" } },
};
const danas = uHrvatskoj(new Date()).slice(0, 10), stvarna = { ...porezna };
let mapa: string, ured: SqliteUred, k: Knjige, osoba: string, agent: string, tvrtkaId: string, kupac: string, firma: string, poslano: string[], odgovori: (tijelo: string) => string | Promise<string>;

beforeEach(async () => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  [osoba, agent, tvrtkaId] = [await ured.dodajKorisnika("Ana", "osoba", { korisnickoIme: "ana", lozinka: "x", administrator: true }), await ured.dodajKorisnika("Claude", "agent"), await ured.dodajTvrtku({ naziv: "Primjer d.o.o." })];
  await ured.dajPristup(osoba, tvrtkaId);
  await ured.dajPristup(agent, tvrtkaId, "predlaze");
  k = await ured.knjige(osoba, tvrtkaId);
  await k.dodajKonta(["1000", "1201", "1401", "1402", "1403", "2200", "2401", "2402", "2403", "7510"].map((broj) => ({ broj, naziv: broj })));
  await k.spremiPostavke(POSTAVKE);
  kupac = await k.dodajPartnera({ naziv: "Ivo Ivić", potrosac: true });
  firma = await k.dodajPartnera({ naziv: "Firma", oib: OIB });
  await ured.izmijeniKorisnika(osoba, { ime: "Ana", korisnickoIme: "ana", administrator: true, oib: OIB });
  poslano = [];
  odgovori = (t) => odgovor(t);
  porezna.posalji = async (_, tijelo) => { poslano.push(tijelo); return odgovori(tijelo); };
  porezna.izdavatelji = { test: [ca.pem], produkcija: [] };
});
afterEach(async () => {
  Object.assign(porezna, stvarna);
  for (const t of poslano) expect(await uredeno(t)).toEqual([]);
  expect(await k.provjeri()).toEqual([]);
  await ured.zatvori();
  rmSync(mapa, { recursive: true });
});

const uredeno = async (omotnica: string) => {
  const shema = (fileName: string) => ({ fileName, contents: readFileSync(join(import.meta.dirname, "sheme/fiskalizacija", fileName), "utf8") });
  const r = await validateXML({ xml: { fileName: "racun.xml", contents: /<tns:(Racun|Napojnica)Zahtjev[\s\S]*<\/tns:\1Zahtjev>/.exec(omotnica)![0] }, schema: shema("FiskalizacijaSchema.xsd"), preload: [shema("xmldsig-core-schema.xsd")] });
  return r.errors.map((e) => e.message);
};
const izReda = (t: string, ime: string) => new RegExp(`<tns:${ime}>([^<]*)<`).exec(t)?.[1];
function odgovor(zahtjev: string, o: { potpisnik?: Par; id?: string; greska?: [string, string] } = {}): string {
  const xml = `<tns:RacunOdgovor xmlns:tns="http://www.apis-it.hr/fin/2012/types/f73" Id="o"><tns:Zaglavlje><tns:IdPoruke>${o.id ?? izReda(zahtjev, "IdPoruke")}</tns:IdPoruke><tns:DatumVrijeme>23.12.2026T12:00:00</tns:DatumVrijeme></tns:Zaglavlje>${
    o.greska ? `<tns:Greske><tns:Greska><tns:SifraGreske>${o.greska[0]}</tns:SifraGreske><tns:PorukaGreske>${o.greska[1]}</tns:PorukaGreske></tns:Greska></tns:Greske>` : `<tns:Jir>${JIR}</tns:Jir>`}</tns:RacunOdgovor>`;
  const napojnica = xml.replaceAll("RacunOdgovor", "NapojnicaOdgovor").replace(/<tns:Jir>.*<\/tns:Jir>/, "<tns:PorukaOdgovora><tns:SifraPoruke>p002</tns:SifraPoruke><tns:Poruka>Uspješna dostava podataka o napojnici.</tns:Poruka></tns:PorukaOdgovora>");
  const p = o.potpisnik ?? cis;
  return `<?xml version="1.0"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body>${potpisi(zahtjev.includes("NapojnicaZahtjev") ? napojnica : xml, { kljuc: p.kljucPem, certifikat: p.pem })}</soap:Body></soap:Envelope>`;
}
const zovi = async (ime: string, u: object = {}, tko = osoba): Promise<any> =>
  izvediRadnju(ured, (await ured.korisnici()).find((x) => x.id === tko)!, radnje.find((r) => r.ime === ime)!, { tvrtkaId, ...u });
const ucitaj = (p: Par = tvrtkin, x = {}) => zovi("certifikat_spremi", { okolina: "test", p12: uP12(p).toString("base64"), lozinka: LOZINKA, ...x });
const izdajRacun = async (x: Partial<NoviIzlazni> = {}) => {
  const { id } = await zovi("racun_izdaj", { partnerId: kupac, datum: danas, dospijece: danas, stavke: [{ naziv: "Šišanje & <boja>", jm: "kom", kolicina: 1000, cijena: 1_000_000, pdv: "25" }], ...x });
  return (await k.racun(id))!;
};

test("put računa: potrošač i gotovina se fiskaliziraju, tuzemnoj tvrtki ide eRačun", () => {
  const p = { drzava: "HR" };
  expect([kanalRacuna({ ...p, potrosac: true }), kanalRacuna({ ...p, oib: OIB }), kanalRacuna({ ...p, oib: OIB }, "K"), kanalRacuna({ drzava: "DE", straniPorezniBroj: "DE1" }), kanalRacuna(p)])
    .toEqual(["fiskalizacija", "eracun", "fiskalizacija", "obican", "nepoznat"]);
});

test("ZKI: MD5 potpisa, do kraja 2026. SHA-1, a od 2027. SHA-256", () => {
  const c = procitajCertifikat(uP12(tvrtkin), LOZINKA), r = { oib: OIB, broj: 7, prostor: "POS1", uredaj: "2", iznos: 123405 };
  const ocekivano = (podaci: string, md: forge.md.MessageDigest) => createHash("md5").update(Buffer.from(tvrtkin.kljuc.sign(md.update(podaci, "utf8")), "binary")).digest("hex");
  expect(izracunajZki(c.kljuc, { ...r, vrijeme: "2026-12-31T23:59:59" })).toBe(ocekivano(`${OIB}31.12.2026 23:59:597POS121234.05`, forge.md.sha1.create()));
  expect(izracunajZki(c.kljuc, { ...r, iznos: -5, vrijeme: "2027-01-01T00:00:00" })).toBe(ocekivano(`${OIB}01.01.2027 00:00:007POS12-0.05`, forge.md.sha256.create()));
  expect(uHrvatskoj("2026-07-01T22:30:00Z")).toBe("2026-07-02T00:30:00");
});

test("certifikat: samo administrator, samo pravi OIB, a ključ se nigdje ne vraća", async () => {
  await expect(ucitaj(tvrtkin, { lozinka: "kriva" })).rejects.toThrow("Provjerite datoteku i lozinku");
  await expect(ucitaj(tvrtkin, { p12: Buffer.from("nije").toString("base64") })).rejects.toThrow("Provjerite datoteku i lozinku");
  await expect(ucitaj(tudi)).rejects.toThrow("glasi na OIB 11111111119");
  await expect(ucitaj(istekao)).rejects.toThrow("istekao");
  await expect(ucitaj(tvrtkin, { okolina: "produkcija" })).rejects.toThrow("Demo certifikat");
  const obican = await ured.dodajKorisnika("Iva", "osoba", { korisnickoIme: "iva", lozinka: "x" });
  await ured.dajPristup(obican, tvrtkaId);
  await expect(zovi("certifikat_ukloni", {}, obican)).rejects.toThrow("samo administrator");
  await ucitaj();
  expect(await zovi("certifikat_pregledaj", {}, obican)).toEqual({ okolina: "test", vlasnik: "FISKAL 1", izdao: "Fina Demo CA", vrijediDo: `${godina + 2}-01-01` });
  expect(radnje.filter((r) => (r.ime.startsWith("certifikat") || r.ime === "racun_fiskaliziraj") && r.alat).map((r) => r.ime)).toEqual(["certifikat_pregledaj"]);
  await zovi("certifikat_ukloni");
  expect((await izdajRacun()).fiskalni).toBeNull();
});

test("račun potrošaču dobiva ZKI i JIR, a poruka je ispravno potpisana", async () => {
  await ucitaj();
  const r = await izdajRacun({ stavke: [
    { naziv: "Šišanje", jm: "kom", kolicina: 1000, cijena: 1_000_000, pdv: "25" }, { naziv: "Knjiga", jm: "kom", kolicina: 1000, cijena: 100_000, pdv: "5" }, { naziv: "Tečaj", jm: "kom", kolicina: 1000, cijena: 200_000, pdv: "oslobodeno", razlog: "čl. 39." }] });
  expect(r).toMatchObject({ fiskalno: "jir", iznos: 15550, fiskalni: { jir: JIR, nacin: "T", operaterOib: OIB, okolina: "test", pokusaja: 1, greska: null } });
  const t = poslano[0]!;
  expect(["Oib", "USustPdv", "OznSlijed", "BrOznRac", "OznPosPr", "OznNapUr", "IznosOslobPdv", "IznosUkupno", "NacinPlac", "OibOper", "ZastKod", "NakDost", "IznosNePodlOpor", "OibPrimateljaRacuna"].map((x) => izReda(t, x)))
    .toEqual([OIB, "true", "N", "1", "1", "1", "20.00", "155.50", "T", OIB, r.fiskalni!.zki, "false", undefined, undefined]);
  expect(t).toContain("<tns:Porez><tns:Stopa>5.00</tns:Stopa><tns:Osnovica>10.00</tns:Osnovica><tns:Iznos>0.50</tns:Iznos></tns:Porez>");
  const potpis = /<Signature[\s\S]*<\/Signature>/.exec(t)![0], s = new SignedXml({ publicCert: tvrtkin.pem, getCertFromKeyInfo: () => null });
  s.loadSignature(potpis);
  expect(s.checkSignature(t)).toBe(true);
  expect(potpis).toMatch(/rsa-sha256[\s\S]*URI="#racun"[\s\S]*enveloped-signature[\s\S]*xml-exc-c14n#[\s\S]*xmlenc#sha256/);
  expect(potpis).toContain("<X509IssuerName>C=HR,CN=Fina Demo CA</X509IssuerName><X509SerialNumber>662316</X509SerialNumber>");
  expect(poveznicaProvjere(r.fiskalni!, r.iznos)).toMatch(new RegExp(`^https://porezna\\.gov\\.hr/rn\\?jir=${JIR}&datv=\\d{8}_\\d{4}&izn=15550$`));
  await zovi("racun_fiskaliziraj", { racunId: r.id });
  await posaljiZaostale(ured);
  expect(poslano).toHaveLength(1);
});

test("bez veze račun je izdan, a JIR stigne naknadnom dostavom", async () => {
  await ucitaj();
  odgovori = () => { throw new Error("ECONNREFUSED"); };
  const r = await izdajRacun();
  expect(r).toMatchObject({ oznaka: "1-1-1", fiskalno: "ceka", fiskalni: { jir: null, greska: expect.stringContaining("ECONNREFUSED"), trajna: false } });
  expect(poveznicaProvjere(r.fiskalni!, r.iznos)).toContain(`?zki=${r.fiskalni!.zki}&`);
  odgovori = (t) => odgovor(t);
  await posaljiZaostale(ured);
  expect(izReda(poslano[1]!, "NakDost")).toBe("true");
  expect(izReda(poslano[1]!, "ZastKod")).toBe(r.fiskalni!.zki);
  expect(await k.racun(r.id)).toMatchObject({ fiskalno: "jir", fiskalni: { jir: JIR, pokusaja: 2, greska: null } });
});

test("odgovor bez ispravnog potpisa Porezne uprave ne daje JIR", async () => {
  await ucitaj();
  for (const o of [(t: string) => odgovor(t, { potpisnik: lazni }), (t: string) => odgovor(t, { potpisnik: tvrtkin }), (t: string) => odgovor(t, { id: "11111111-1111-4111-8111-111111111111" }),
    (t: string) => odgovor(t).replace(JIR, JIR.replace("9d6f", "0000")), (t: string) => odgovor(t).replace(/<Signature[\s\S]*<\/Signature>/, "")]) {
    odgovori = o;
    expect((await izdajRacun()).fiskalni).toMatchObject({ jir: null, greska: expect.stringContaining("Potpis Porezne uprave"), trajna: false });
  }
});

test("greška u podacima čeka osobu, a ne šalje se stalno iznova", async () => {
  await ucitaj();
  odgovori = (t) => odgovor(t, { greska: ["s005", "OIB nije jednak"] });
  const r = await izdajRacun();
  expect(r).toMatchObject({ fiskalno: "greska", fiskalni: { greska: "s005 OIB nije jednak", trajna: true } });
  await posaljiZaostale(ured);
  expect(poslano).toHaveLength(1);
  expect(await zovi("racuni_bez_jira")).toMatchObject([{ id: r.id, trajna: true }]);
  odgovori = (t) => odgovor(t);
  expect(await zovi("racun_fiskaliziraj", { racunId: r.id })).toMatchObject({ jir: JIR });
});

test("tvrtki se fiskalizira samo gotovina i kartica, a gotovine smije biti do 700 eura", async () => {
  await ucitaj();
  expect((await izdajRacun({ partnerId: firma })).fiskalni).toBeNull();
  expect((await izdajRacun({ partnerId: firma, nacinPlacanja: "K" })).fiskalni).toMatchObject({ nacin: "K", oibPrimatelja: OIB });
  expect(izReda(poslano[0]!, "OibPrimateljaRacuna")).toBe(OIB);
  const skupo = [{ naziv: "Stroj", jm: "kom", kolicina: 1000, cijena: 6_000_000, pdv: "25" as const }];
  await expect(izdajRacun({ partnerId: firma, nacinPlacanja: "G", stavke: skupo })).rejects.toThrow("najviše 700,00 eura");
  await izdajRacun({ nacinPlacanja: "G", stavke: skupo });
});

test("što za fiskalizaciju nedostaje javlja se prije izdavanja, pa broj nije potrošen", async () => {
  await ucitaj();
  await expect(izdajRacun({ datum: "2026-01-02", dospijece: danas })).rejects.toThrow("današnji datum");
  const nepoznat = await k.dodajPartnera({ naziv: "Netko" });
  await expect(izdajRacun({ partnerId: nepoznat })).rejects.toThrow("upišite OIB ili označite da je potrošač");
  await ured.izmijeniKorisnika(osoba, { ime: "Ana", korisnickoIme: "ana", administrator: true });
  await expect(izdajRacun()).rejects.toThrow("OIB osobe koja izdaje račun");
  await ured.izmijeniKorisnika(osoba, { ime: "Ana", korisnickoIme: "ana", administrator: true, oib: OIB });
  expect((await izdajRacun()).oznaka).toBe("1-1-1");
});

test("agent predlaže račun potrošaču, a fiskalizira ga odobrenje osobe", async () => {
  await ucitaj();
  const { paketId } = await zovi("paket_otvori", { naziv: "Računi" }, agent);
  await zovi("paket_dodaj", { paketId, partneri: [{ oznaka: "P1", naziv: "Mara", potrosac: true }], izlazniRacuni: [{ partner: "P1", datum: danas, dospijece: danas, nacinPlacanja: "K", stavke: [{ naziv: "Savjet", jm: "sat", kolicina: 1, cijena: 40, pdv: "25" }] }] }, agent);
  await zovi("paket_predaj", { paketId }, agent);
  expect(poslano).toEqual([]);
  await zovi("paket_odobri", { paketId });
  expect(await k.racuni("izlazni", { od: danas, do: danas })).toMatchObject([{ partner: "Mara", fiskalno: "jir" }]);
});

test("predujam: Poreznoj upravi idu i storno i račun za cijelu isporuku", async () => {
  await ucitaj();
  await k.dodajKonta([{ broj: "2230", naziv: "Predujmovi kupaca u zemlji" }]);
  const predujam = [{ naziv: "Predujam", jm: "kom", kolicina: 1000, cijena: 500_000, pdv: "25" as const }];
  const a = await izdajRacun({ predujam: true, nacinPlacanja: "K", stavke: predujam }), f = await izdajRacun({ predujmovi: [{ racunId: a.id }] });
  expect(poslano.map((t) => ["BrOznRac", "IznosUkupno", "NacinPlac"].map((x) => izReda(t, x)))).toEqual([["1", "50.00", "K"], ["2", "-50.00", "K"], ["3", "125.00", "T"]]);
  expect(poslano[1]).toContain("<tns:Osnovica>-40.00</tns:Osnovica><tns:Iznos>-10.00</tns:Iznos>");
  expect([f.fiskalno, f.otvoreno]).toEqual(["jir", 7_500]);
  const b = await izdajRacun({ partnerId: firma, predujam: true, nacinPlacanja: "K", stavke: [{ ...predujam[0]!, cijena: 5_000_000 }] });
  await izdajRacun({ partnerId: firma, nacinPlacanja: "G", stavke: [{ ...predujam[0]!, cijena: 9_000_000 }], predujmovi: [{ racunId: b.id }] });
});

test("porez na potrošnju i povratna naknada imaju svoje mjesto u poruci", async () => {
  await ucitaj();
  await k.dodajKonta([{ broj: "2460", naziv: "Porez na potrošnju" }, { broj: "2474", naziv: "Naknade za ambalažu" }]);
  await k.spremiPostavke({ ...POSTAVKE, porezNaPotrosnju: 300, povratnaNaknada: 10 });
  await izdajRacun({ nacinPlacanja: "G", stavke: [{ naziv: "Pivo", jm: "kom", kolicina: 2000, cijena: 500_000, pdv: "25", pnp: true, povratnih: 1 }] });
  expect(poslano[0]).toContain("</tns:Pdv><tns:Pnp><tns:Porez><tns:Stopa>3.00</tns:Stopa><tns:Osnovica>100.00</tns:Osnovica><tns:Iznos>3.00</tns:Iznos></tns:Porez></tns:Pnp>");
  expect(poslano[0]).toContain("<tns:Naknade><tns:Naknada><tns:NazivN>Povratna naknada</tns:NazivN><tns:IznosN>0.20</tns:IznosN></tns:Naknada></tns:Naknade><tns:IznosUkupno>128.20</tns:IznosUkupno>");
});

test("napojnica se knjiži kao obveza i prijavljuje zasebnom porukom, tek kad račun ima JIR", async () => {
  await ucitaj();
  await k.dodajKonta([{ broj: "2329", naziv: "Ostale obveze prema zaposlenicima" }]);
  const saldo = async (konto: string) => (await k.brutoBilanca({ od: danas, do: danas })).find((r) => r.konto === konto)?.saldo ?? 0;
  odgovori = () => { throw new Error("ECONNREFUSED"); };
  const { id } = await izdajRacun({ nacinPlacanja: "G" }), upisi = (iznos: number, nacin = "G") => zovi("napojnica_upisi", { racunId: id, iznos, nacin });
  expect(await upisi(1_000)).toMatchObject({ iznos: 1_000, poslano: null, greska: null });
  expect(poslano).toHaveLength(1);
  expect(await zovi("napojnice_stanje")).toMatchObject({ primljeno: 1_000, neprijavljeno: 1_000, zaIsplatu: 1_000 });
  odgovori = (t) => odgovor(t);
  await posaljiZaostale(ured);
  expect(poslano).toHaveLength(3);
  const tijelo = (t: string) => /<tns:Racun>([\s\S]*?)(<tns:Napojnica>|<\/tns:Racun>)/.exec(t)![1];
  expect(tijelo(poslano[2]!)).toBe(tijelo(poslano[1]!));
  expect(izReda(poslano[2]!, "NakDost")).toBe("true");
  expect(poslano[2]).toContain("<tns:Napojnica><tns:iznosNapojnice>10.00</tns:iznosNapojnice><tns:nacinPlacanjaNapojnice>G</tns:nacinPlacanjaNapojnice></tns:Napojnica>");
  expect(await k.racun(id)).toMatchObject({ iznos: 12_500, otvoreno: 13_500, napojnica: { iznos: 1_000, poslano: expect.any(String) } });

  expect(await upisi(400, "K")).toMatchObject({ iznos: 400, nacin: "K", poslano: expect.any(String) });
  expect([await saldo("1201"), await saldo("2329")]).toEqual([12_900, -400]);
  expect(await zovi("napojnice_stanje")).toMatchObject({ primljeno: 400, neprijavljeno: 0, isplaceno: 0, zaIsplatu: 400 });
  const [t] = (await k.dnevnik({ od: danas, do: danas })).filter((x) => x.opis.startsWith("Napojnica"));
  await expect(k.storniraj({ temeljnicaId: t!.id, datum: danas, razlog: "Greška", odobrioId: osoba })).rejects.toThrow("Napojnica se mijenja na računu");
  await posaljiZaostale(ured);
  expect(poslano).toHaveLength(4);

  odgovori = (z) => odgovor(z, { greska: ["s010", "Podaci se razlikuju"] });
  expect(await upisi(0)).toMatchObject({ iznos: 0, greska: "s010 Podaci se razlikuju", trajna: true });
  expect(await saldo("2329")).toBe(0);
  odgovori = (z) => odgovor(z, { potpisnik: lazni });
  expect(await upisi(0)).toMatchObject({ poslano: null, greska: expect.stringContaining("Potpis Porezne uprave") });
});

test("napojnica ne ide uz ispravak, nefiskaliziran račun ni nakon roka", async () => {
  await k.dodajKonta([{ broj: "2329", naziv: "Ostale obveze prema zaposlenicima" }]);
  const bez = await izdajRacun(), upisi = (racunId: string, iznos = 100) => zovi("napojnica_upisi", { racunId, iznos, nacin: "G" });
  await expect(upisi(bez.id)).rejects.toThrow("fiskaliziran iz Alda");
  await ucitaj();
  const r = await izdajRacun(), i = await izdajRacun({ ispravlja: r.id, stavke: [{ naziv: "Šišanje", jm: "kom", kolicina: -500, cijena: 1_000_000, pdv: "25" }] });
  await expect(upisi(i.id)).rejects.toThrow("ne ide uz ispravak");
  await expect(upisi(r.id, 0)).rejects.toThrow("Upišite iznos napojnice");
  expect([rokNapojnice("2026-12-30"), rokNapojnice("2026-02-27")]).toEqual(["2027-01-01", "2026-03-01"]);
  await expect(upisiNapojnicu(k, osoba, { racunId: r.id, iznos: 100, nacin: "G" }, "2099-01-01", rokNapojnice)).rejects.toThrow("najkasnije dva dana");
});
