import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { dodajIzvod, izdajNalog, type NoviIzvod, type NovaStavkaIzvoda, predloziPonovno, pregledajBlagajnu, pregledajIzvod, proknjiziIzvod, rasporedi, stornirajNalog } from "../src/izvodi.ts";
import type { Knjige, Pravilo } from "../src/knjige.ts";
import { izdajRacun, type Postavke, zaprimiRacun } from "../src/racuni.ts";
import { alatiZa } from "../src/server/alati.ts";
import { SqliteUred } from "../src/sqlite/ured.ts";
import { procitajCamt } from "../src/uvoz/izvod.ts";

const IBAN = "HR1210010051863000160", KUPCEV = "HR1723600001101234565";
const POSTAVKE: Postavke = {
  naziv: "Primjer d.o.o.", oib: "12345678903", adresa: "Ulica 1", postanskiBroj: "10000", mjesto: "Zagreb", iban: IBAN,
  uSustavuPdv: false, poNaplati: false, prostor: "1", uredaj: "1", rokPlacanja: 15, blagajnickiMaksimum: 50_000,
  konta: { kupci: "1201", dobavljaci: "2200", prihod: "7510", banka: "1000", blagajna: "1020" },
};
const GODINA = { od: "2026-01-01", do: "2026-12-31" };

let mapa: string, ured: SqliteUred, k: Knjige, osoba: string, agent: string, tvrtka: string, kupac: string, dobavljac: string, n = 0;
beforeEach(async () => {
  mapa = mkdtempSync(join(tmpdir(), "aldo-"));
  ured = new SqliteUred(mapa);
  [osoba, agent, tvrtka] = [await ured.dodajKorisnika("Ana", "osoba"), await ured.dodajKorisnika("Claude", "agent"), await ured.dodajTvrtku({ naziv: "Primjer d.o.o." })];
  await ured.dajPristup(osoba, tvrtka);
  await ured.dajPristup(agent, tvrtka, "predlaze");
  k = await ured.knjige(osoba, tvrtka);
  await k.dodajKonta(["1000", "1020", "1201", "2200", "4100", "4650", "7510", "9000"].map((broj) => ({ broj, naziv: `Konto ${broj}` })));
  await k.spremiPostavke(POSTAVKE);
  kupac = await k.dodajPartnera({ naziv: "Šumski kupac d.o.o." });
  dobavljac = await k.dodajPartnera({ naziv: "Dobavljač", iban: "HR9423600001101234562" });
});
afterEach(async () => {
  expect(await k.provjeri()).toEqual([]);
  await ured.zatvori();
  rmSync(mapa, { recursive: true });
});

const krsi = (p: Promise<unknown>, code: Pravilo, tekst = "") => expect(p).rejects.toMatchObject({ code, message: expect.stringContaining(tekst) });
const izdaj = async (euri: number, datum = "2026-03-02") => (await k.racun((await izdajRacun(k, osoba, { partnerId: kupac, datum, dospijece: "2026-03-20", stavke: [{ naziv: "Usluga", jm: "kom", kolicina: 1000, cijena: euri * 10_000, pdv: "izvan" }] })).id))!.oznaka + "/2026";
const zaprimi = (iznos: number, oznaka = String(++n)) => zaprimiRacun(k, osoba, { partnerId: dobavljac, oznaka, datum: "2026-03-02", datumKnjizenja: "2026-03-02", dospijece: "2026-03-20", stavke: [{ opis: "Trošak", konto: "4100", osnovica: iznos, pdv: "izvan", pdvIznos: 0, odbitakPosto: 0 }] });
const izvod = (stavke: Partial<NovaStavkaIzvoda>[], x: Partial<NoviIzvod> = {}): NoviIzvod => {
  const s = stavke.map((y) => ({ datum: "2026-03-10", iznos: 100, ...y })), pocetno = x.pocetno ?? 0;
  return { iban: IBAN, broj: String(++n), od: "2026-03-10", do: "2026-03-10", pocetno, zavrsno: pocetno + s.reduce((a, y) => a + y.iznos, 0), stavke: s, ...x };
};
const dodaj = async (stavke: Partial<NovaStavkaIzvoda>[], x: Partial<NoviIzvod> = {}) => dodajIzvod(k, osoba, izvod(stavke, x));
const prijedlozi = async (id: string) => (await k.izvod(id))!.stavke.map((s) => s.raspored && { d: s.raspored.dijelovi.map((d) => [d.konto, d.veza, d.iznos]), provjeri: s.raspored.provjeri });
const otvoreno = async () => Object.fromEntries((await k.otvoreneStavke("2026-12-31")).map((o) => [o.veza, o.saldo]));
const saldo = async (konto: string) => (await k.brutoBilanca(GODINA)).find((r) => r.konto === konto)?.saldo ?? 0;

describe("camt.053", () => {
  const camt = (ntry: string, zavrsno = "1099.50", ccy = "EUR") => new TextEncoder().encode(`<?xml version="1.0" encoding="UTF-8"?>
    <Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.02"><BkToCstmrStmt><Stmt><Id>X1</Id><LglSeqNb>57</LglSeqNb>
    <Acct><Id><IBAN>${IBAN}</IBAN></Id></Acct>
    <Bal><Tp><CdOrPrtry><Cd>OPBD</Cd></CdOrPrtry></Tp><Amt Ccy="EUR">1000.00</Amt><CdtDbtInd>CRDT</CdtDbtInd><Dt><Dt>2026-03-09</Dt></Dt></Bal>
    <Bal><Tp><CdOrPrtry><Cd>CLBD</Cd></CdOrPrtry></Tp><Amt Ccy="${ccy}">${zavrsno}</Amt><CdtDbtInd>CRDT</CdtDbtInd><Dt><Dt>2026-03-10</Dt></Dt></Bal>
    ${ntry}</Stmt></BkToCstmrStmt></Document>`);
  const ntry = (iznos: string, smjer: string, x = "", sts = "BOOK") => `<Ntry><Amt Ccy="EUR">${iznos}</Amt><CdtDbtInd>${smjer}</CdtDbtInd><Sts>${sts}</Sts><BookgDt><Dt>2026-03-10</Dt></BookgDt>${x}</Ntry>`;

  test("uplata, naknada i stavka na čekanju", () => {
    const uplata = `<NtryDtls><TxDtls><Refs><EndToEndId>NOTPROVIDED</EndToEndId><AcctSvcrRef>R9</AcctSvcrRef></Refs><RltdPties><Dbtr><Nm>Kupac &amp; sin</Nm></Dbtr><DbtrAcct><Id><IBAN>${KUPCEV}</IBAN></Id></DbtrAcct><Cdtr><Nm>Mi</Nm></Cdtr></RltdPties>
      <RmtInf><Strd><CdtrRefInf><Ref>HR00 12-1-1</Ref></CdtrRefInf><AddtlRmtInf>Račun 12</AddtlRmtInf></Strd></RmtInf></TxDtls></NtryDtls>`;
    const [i, ...ostali] = procitajCamt(camt(ntry("100.00", "CRDT", uplata) + ntry("0.5", "DBIT", "<AddtlNtryInf>Naknada</AddtlNtryInf>") + ntry("7.00", "DBIT", "", "PDNG")));
    expect(ostali).toEqual([]);
    expect(i).toMatchObject({ iban: IBAN, broj: "57", od: "2026-03-10", do: "2026-03-10", pocetno: 100_000, zavrsno: 109_950 });
    expect(i!.stavke).toEqual([
      { datum: "2026-03-10", iznos: 10_000, partner: "Kupac & sin", iban: KUPCEV, poziv: "HR00 12-1-1", opis: "Račun 12", referenca: "R9" },
      { datum: "2026-03-10", iznos: -50, partner: undefined, iban: undefined, poziv: undefined, opis: "Naknada", referenca: undefined },
    ]);
  });

  test("skupni nalog se razdvaja samo kad se dijelovi slažu sa zbrojem", () => {
    const tx = (c: string, ime: string) => `<TxDtls><AmtDtls><TxAmt><Amt Ccy="EUR">${c}</Amt></TxAmt></AmtDtls><RltdPties><Cdtr><Nm>${ime}</Nm></Cdtr></RltdPties></TxDtls>`;
    const skupno = (a: string, b: string) => procitajCamt(camt(ntry("30.00", "DBIT", `<NtryDtls>${tx(a, "A")}${tx(b, "B")}</NtryDtls>`)))[0]!.stavke.map((s) => [s.partner, s.iznos]);
    expect(skupno("10.00", "20.00")).toEqual([["A", -1000], ["B", -2000]]);
    expect(skupno("10.00", "15.00")).toEqual([["A", -3000]]);
  });

  test("što se ne može pročitati odbija se jasno", () => {
    expect(() => procitajCamt(camt("", "1000.00", "USD"))).toThrow("USD");
    expect(() => procitajCamt(new TextEncoder().encode("<a><b></a>"))).toThrow("camt.053");
    expect(() => procitajCamt(new TextEncoder().encode("%PDF"))).toThrow();
    expect(() => procitajCamt(camt(ntry("1,5", "CRDT")))).toThrow("iznos");
  });
});

describe("prijedlozi", () => {
  test("broj računa, iznos i djelomična uplata", async () => {
    const [a, b, c] = [await izdaj(100), await izdaj(100), await izdaj(250)];
    const broj = b.replace(/\/\d{4}$/, "");
    const id = await dodaj([{ iznos: 10_000, poziv: `HR00 ${broj}` }, { iznos: 10_000, partner: "ŠUMSKI KUPAC" }, { iznos: 5_000, partner: "Sumski kupac d.o.o." }, { iznos: 25_000 }, { iznos: 77_700 }]);
    expect(await prijedlozi(id)).toEqual([
      { d: [["1201", b, 10_000]], provjeri: false }, { d: [["1201", a, 10_000]], provjeri: false }, { d: [["1201", c, 5_000]], provjeri: true },
      null, null,
    ]);
  });

  test("dio broja računa nije broj računa", async () => {
    for (let i = 0; i < 12; i++) await izdaj(10 + i);
    const id = await dodaj([{ iznos: 9_900, opis: "Uplata po računu 11-1-1" }, { iznos: 2_100, opis: "Računi 12-1-1" }]);
    const [prvi, drugi] = await prijedlozi(id);
    expect(prvi).toBeNull();
    expect(drugi!.d).toEqual([["1201", expect.stringMatching(/^12/), 2_100]]);
  });

  test("isti račun ne predlaže se na dva neproknjižena izvoda", async () => {
    await zaprimi(4_000, "U-1");
    const s = { iznos: -4_000, iban: "HR9423600001101234562" };
    expect((await prijedlozi(await dodaj([s])))[0]).toEqual({ d: [["2200", "U-1/2026", -4_000]], provjeri: false });
    expect(await prijedlozi(await dodaj([s]))).toEqual([null]);
  });

  test("ono što je jednom knjiženo prepoznaje se idući put", async () => {
    const s = (o: string, datum = "2026-03-10") => ({ iznos: -450, partner: "Banka", opis: `Naknada ${o}`, datum }), prvi = await dodaj([s("02/2026")]);
    expect(await prijedlozi(prvi)).toEqual([null]);
    await rasporedi(k, prvi, "osoba", [{ rb: 1, dijelovi: [{ konto: "4650", iznos: -450 }] }]);
    await proknjiziIzvod(k, osoba, prvi);
    expect(await prijedlozi(await dodaj([s("03/2026", "2026-04-10")], { od: "2026-04-10", do: "2026-04-10" }))).toEqual([{ d: [["4650", undefined, -450]], provjeri: false }]);
  });

  test("ponovni prijedlog dira samo stavke bez konta", async () => {
    const id = await dodaj([{ iznos: -4_000, partner: "Dobavljač" }, { iznos: -1, opis: "x" }]);
    await rasporedi(k, id, "osoba", [{ rb: 2, dijelovi: [{ konto: "4650", iznos: -1 }] }]);
    await zaprimi(4_000, "U-1");
    expect(await predloziPonovno(k, id)).toBe(1);
    expect(await prijedlozi(id)).toMatchObject([{ d: [["2200", "U-1/2026", -4_000]] }, { d: [["4650", undefined, -1]] }]);
  });
});

describe("izvod", () => {
  test("mora biti potpun, a isti se ne dodaje dvaput", async () => {
    await krsi(dodaj([{ iznos: 100 }], { zavrsno: 200 }), "KN004", "nije potpun");
    await krsi(dodaj([{ datum: "2026-04-01" }]), "KN004", "datumi");
    await krsi(dodaj([{}], { iban: KUPCEV }), "KN004", "nema konto");
    const i = izvod([{}]);
    await dodajIzvod(k, osoba, i);
    await krsi(dodajIzvod(k, osoba, i), "KN008");
  });

  test("raspored mora odgovarati stavci", async () => {
    const id = await dodaj([{ iznos: 100 }]), r = (d: object[]) => rasporedi(k, id, "osoba", [{ rb: 1, dijelovi: d as any }]);
    await krsi(r([{ konto: "7510", iznos: 90 }]), "KN004", "raspoređeno");
    await krsi(r([{ konto: "1000", iznos: 100 }]), "KN004");
    await krsi(r([{ konto: "7777", iznos: 100 }]), "KN007");
    await krsi(r([{ konto: "1201", iznos: 100, veza: "1" }]), "KN004", "partner");
    await krsi(proknjiziIzvod(k, osoba, id), "KN004", "Još nema konta");
  });

  test("knjiži se po danima, poništava kao cjelina i knjiži ponovno", async () => {
    const a = await izdaj(100);
    const id = await dodaj([{ iznos: 10_000, partner: "Šumski kupac", datum: "2026-03-09" }, { iznos: -450 }, { iznos: 5_000 }], { od: "2026-03-09", pocetno: 0 });
    await rasporedi(k, id, "osoba", [{ rb: 2, dijelovi: [{ konto: "4650", iznos: -450 }] }, { rb: 3, dijelovi: [{ konto: "1201", partnerId: kupac, iznos: 5_000 }] }]);
    await proknjiziIzvod(k, osoba, id);
    const i = await pregledajIzvod(k, id);
    expect(i).toMatchObject({ proknjizio: "Ana", uKnjigama: 14_550, zavrsno: 14_550, upozorenja: [], temeljnice: [{ datum: "2026-03-09" }, { datum: "2026-03-10" }] });
    expect(await otvoreno()).toEqual({ [`Bez računa, izvod ${i.broj}/3`]: -5_000 });
    await krsi(proknjiziIzvod(k, osoba, id), "KN004", "više nije otvoren");
    await krsi(k.obrisiIzvod(id), "KN003");
    await krsi(rasporedi(k, id, "osoba", [{ rb: 2, dijelovi: [] }]), "KN003");
    await krsi(k.storniraj({ temeljnicaId: i.temeljnice[0]!.id, datum: "2026-03-10", razlog: "x", odobrioId: osoba }), "KN005", "na samom izvodu");

    await k.ponistiIzvod(id, osoba, "Krivi konto");
    expect(await otvoreno()).toEqual({ [a]: 10_000 });
    expect(await saldo("1000")).toBe(0);
    await krsi(k.obrisiIzvod(id), "KN003");
    await proknjiziIzvod(k, osoba, id);
    expect(await saldo("1000")).toBe(14_550);
    expect((await k.izvod(id))!.temeljnice).toHaveLength(2);
  });

  test("račun koji je u međuvremenu plaćen ne zatvara se dvaput", async () => {
    const veza = await izdaj(100), id = await dodaj([{ iznos: 10_000, partner: "Šumski kupac" }]);
    await izdajNalog(k, osoba, { vrsta: "uplatnica", datum: "2026-03-05", osoba: "Kupac", svrha: "Račun", dijelovi: [{ konto: "1201", partnerId: kupac, veza, iznos: 6_000 }] });
    await krsi(proknjiziIzvod(k, osoba, id), "KN004", "a otvoreno je 40,00");
    expect((await k.izvod(id))!.proknjizeno).toBeNull();
  });

  test("upozorava na izvod koji nedostaje", async () => {
    await dodaj([{ iznos: 100 }]);
    const id = await dodaj([{ iznos: 1, datum: "2026-03-12" }], { od: "2026-03-12", do: "2026-03-12", pocetno: 150 });
    expect((await pregledajIzvod(k, id)).upozorenja).toEqual([expect.stringContaining("nedostaje"), expect.stringContaining("još nije proknjižen")]);
    const drugi = await dodaj([{ iznos: 5, datum: "2026-04-01" }], { od: "2026-04-01", do: "2026-04-01", broj: "110", pocetno: 107 }), prvi = await dodaj([{ iznos: 6, datum: "2026-04-01" }], { od: "2026-04-01", do: "2026-04-01", broj: "109", pocetno: 101 });
    expect((await pregledajIzvod(k, drugi)).upozorenja).toHaveLength(1);
    expect((await pregledajIzvod(k, prvi)).upozorenja[0]).toContain("1,51");
  });

  test("agent dodaje i raspoređuje, a knjižiti ne može", async () => {
    const a = alatiZa(ured, { id: agent, ime: "Claude", vrsta: "agent", administrator: false } as any), zovi = async (ime: string, u: object) => (await a.pozovi(ime, { tvrtkaId: tvrtka, ...u })) as any;
    const popis = (await a.popis()).map((x) => x.name);
    expect(popis).toEqual(expect.arrayContaining(["izvod_dodaj", "izvod_rasporedi", "blagajna_pregled"]));
    for (const ime of ["izvod_proknjizi", "izvod_ponisti", "izvod_obrisi", "nalog_izdaj"]) {
      expect(popis).not.toContain(ime);
      await expect(zovi(ime, {})).rejects.toThrow(/osoba/);
    }
    const tijelo = { iban: IBAN, broj: "5", od: "2026-03-10", do: "2026-03-10", pocetno: 10, zavrsno: 5.5, stavke: [{ datum: "2026-03-10", iznos: -4.5, opis: "Naknada" }] };
    const { dodani: [i] } = await zovi("izvod_dodaj", tijelo);
    expect(i).toMatchObject({ broj: "5", bezKonta: 1 });
    expect(await zovi("izvod_dodaj", tijelo)).toEqual({ dodani: [], vecPostoji: 1, trebaKonto: [] });
    expect(await zovi("izvod_rasporedi", { izvodId: i.id, stavke: [{ rb: 1, dijelovi: [{ konto: "4650", iznos: -4.5 }], provjeri: true }] })).toEqual({ bezKonta: 0, zaProvjeru: 1 });
    expect(await zovi("izvod_pregledaj", { izvodId: i.id })).toMatchObject({ pocetno: 10, zavrsno: 5.5, stavke: [{ rb: 1, iznos: -4.5, raspored: { izvor: "agent", dijelovi: [{ iznos: -4.5 }] } }] });
    const drugi = { ...tijelo, iban: "HR1723600001101234565" };
    expect(await zovi("izvod_dodaj", drugi)).toEqual({ dodani: [], vecPostoji: 0, trebaKonto: [drugi.iban] });
    expect(await zovi("izvod_dodaj", { ...drugi, konto: "1020" })).toMatchObject({ dodani: [{ broj: "5" }], trebaKonto: [] });
    expect(await saldo("1000")).toBe(0);
    await expect(proknjiziIzvod(k, agent, i.id)).rejects.toMatchObject({ code: "KN002" });
  });
});

describe("već proknjiženo", () => {
  const temeljnica = async (iznosi: number[], datum = "2026-03-10", uvoz?: { program: string; broj: string }) => {
    const ukupno = iznosi.reduce((a, x) => a + x, 0), strana = (x: number) => (x > 0 ? { duguje: x } : { potrazuje: -x });
    return (await k.proknjizi({ datum, isprava: "Izvod banke", opis: "Ranije proknjiženo", predlozioId: agent, odobrioId: osoba, uvoz, stavke: [...iznosi.map((x) => ({ konto: "1000", ...strana(x) })), { konto: "4650", ...strana(-ukupno) }] })).id;
  };
  const vec = async (id: string) => (await k.izvod(id))!.stavke.map((s) => s.raspored?.temeljnica && { t: s.raspored.temeljnica.id, provjeri: s.raspored.provjeri });
  const nakonte = (id: string, ...rb: number[]) => rasporedi(k, id, "osoba", rb.map((x) => ({ rb: x, dijelovi: [{ konto: "4650", iznos: -1000 }] })));

  test("izvod čiji je sav promet u temeljnicama odmah je gotov i ne knjiži se", async () => {
    const [a, b] = [await temeljnica([-1000], "2026-03-05"), await temeljnica([-1000], "2026-04-05", { program: "iPOS", broj: "20-4" })];
    const id = await dodaj([{ iznos: -1000, datum: "2026-04-05" }, { iznos: -1000, datum: "2026-03-05" }], { od: "2026-03-01", do: "2026-04-30" });
    expect(await vec(id)).toEqual([{ t: b, provjeri: false }, { t: a, provjeri: false }]);
    expect(await pregledajIzvod(k, id)).toMatchObject({ gotov: true, vecProknjizeno: 2, bezKonta: 0, zaProvjeru: 0, proknjizeno: null, prepoznato: [], upozorenja: [], uKnjigama: -2000 });
    await proknjiziIzvod(k, osoba, id);
    expect(await saldo("1000")).toBe(-2000);
    expect((await k.izvod(id))!.temeljnice).toEqual([]);
  });

  test("knjiži se samo ono što nedostaje", async () => {
    const t = await temeljnica([-1000], "2026-03-05"), id = await dodaj([{ iznos: -1000, datum: "2026-03-05" }, { iznos: -1000 }], { od: "2026-03-05" });
    expect(await vec(id)).toEqual([{ t, provjeri: false }, undefined]);
    await nakonte(id, 2);
    await proknjiziIzvod(k, osoba, id);
    expect(await pregledajIzvod(k, id)).toMatchObject({ uKnjigama: -2000, zavrsno: -2000, upozorenja: [], temeljnice: [{ datum: "2026-03-10" }] });
    await k.storniraj({ temeljnicaId: t, datum: "2026-03-05", razlog: "x", odobrioId: osoba });
    await k.ponistiIzvod(id, osoba, "x");
    expect(await vec(id)).toEqual([undefined, undefined]);
  });

  test("proknjiženo nakon učitavanja izvoda zaustavlja knjiženje", async () => {
    const id = await dodaj([{ iznos: -1000 }]);
    await nakonte(id, 1);
    const t = await temeljnica([-1000]);
    expect((await pregledajIzvod(k, id)).prepoznato).toMatchObject([{ rb: 1, temeljnica: { id: t } }]);
    await krsi(proknjiziIzvod(k, osoba, id), "KN004", "Već su u knjigama stavke: 1");
    expect(await predloziPonovno(k, id)).toBe(1);
    expect((await k.izvod(id))!.gotov).toBe(true);
    await k.storniraj({ temeljnicaId: t, datum: "2026-03-10", razlog: "x", odobrioId: osoba });
    expect(await k.izvod(id)).toMatchObject({ gotov: false, bezKonta: 1 });
  });

  test("osoba može odlučiti da je to druga stavka", async () => {
    await temeljnica([-1000]);
    const id = await dodaj([{ iznos: -1000 }]);
    await nakonte(id, 1);
    expect((await pregledajIzvod(k, id)).prepoznato).toEqual([]);
    await proknjiziIzvod(k, osoba, id);
    expect(await saldo("1000")).toBe(-2000);
  });

  test("dvije iste stavke na izvodu, a jedna u knjigama", async () => {
    const t = await temeljnica([-1000]), id = await dodaj([{ iznos: -1000 }, { iznos: -1000 }]);
    expect(await vec(id)).toEqual([{ t, provjeri: true }, undefined]);
    await nakonte(id, 2);
    await proknjiziIzvod(k, osoba, id);
    expect(await saldo("1000")).toBe(-2000);
  });

  test("izvod knjižen zbirno, po danu ili odjednom", async () => {
    const dan = await temeljnica([700, -500]), s = [{ iznos: 300 }, { iznos: 400 }, { iznos: -200 }, { iznos: -300 }];
    expect(await vec(await dodaj(s))).toEqual(s.map(() => ({ t: dan, provjeri: false })));
    const mjesec = await temeljnica([-900], "2026-05-31");
    expect(await vec(await dodaj([{ iznos: -400, datum: "2026-05-03" }, { iznos: -500, datum: "2026-05-20" }], { od: "2026-05-01", do: "2026-05-31" }))).toEqual([{ t: mjesec, provjeri: false }, { t: mjesec, provjeri: false }]);
  });

  test("bliski datum samo se predlaže, a dalji ne", async () => {
    const t = await temeljnica([-1000], "2026-03-07");
    const id = await dodaj([{ iznos: -1000 }]);
    expect(await vec(id)).toEqual([{ t, provjeri: true }]);
    expect((await k.izvod(id))!.gotov).toBe(false);
    await rasporedi(k, id, "osoba", [{ rb: 1, dijelovi: [], temeljnicaId: t }]);
    expect((await k.izvod(id))!.gotov).toBe(true);
    expect(await vec(await dodaj([{ iznos: -1000, datum: "2026-03-20" }], { od: "2026-03-20", do: "2026-03-20" }))).toEqual([undefined]);
  });

  test("izvodi istog računa kojima se razdoblje preklapa", async () => {
    const s = (referenca: string, datum: string) => ({ iznos: -1000, datum, opis: "Naknada", referenca });
    const prvi = await dodaj([s("A", "2026-03-05"), s("B", "2026-03-10")], { od: "2026-03-01" });
    await nakonte(prvi, 1, 2);
    await proknjiziIzvod(k, osoba, prvi);
    const [a, b] = (await k.izvod(prvi))!.temeljnice.map((t) => t.id);
    const drugi = await dodaj([s("C", "2026-03-10"), s("B", "2026-03-10"), s("A", "2026-03-05")], { od: "2026-03-01", do: "2026-03-31" });
    expect(await vec(drugi)).toEqual([undefined, { t: b, provjeri: false }, { t: a, provjeri: false }]);
    expect(await vec(await dodaj([s("A", "2026-03-05"), s("D", "2026-03-05")], { od: "2026-03-05", do: "2026-03-05" }))).toEqual([{ t: a, provjeri: false }, undefined]);
  });

  test("sljedeći izvod istog dana nije isti izvod", async () => {
    const prvi = await dodaj([{ iznos: -1000 }]);
    await nakonte(prvi, 1);
    await proknjiziIzvod(k, osoba, prvi);
    const drugi = await dodaj([{ iznos: -1000 }], { pocetno: -1000 });
    expect(await vec(drugi)).toEqual([undefined]);
    await proknjiziIzvod(k, osoba, drugi);
    expect(await saldo("1000")).toBe(-2000);
  });

  test("na temeljnicu se ne može vezati više nego što je na njoj", async () => {
    const t = await temeljnica([-1000], "2026-01-05"), id = await dodaj([{ iznos: -1000 }, { iznos: -1000 }]), vezi = (...rb: number[]) => rasporedi(k, id, "agent", rb.map((x) => ({ rb: x, dijelovi: [], temeljnicaId: t })));
    await krsi(vezi(1, 2), "KN004", "knjiženo je manje");
    await vezi(1);
    await krsi(vezi(2), "KN004", "knjiženo je manje");
    await krsi(rasporedi(k, id, "agent", [{ rb: 2, dijelovi: [], temeljnicaId: tvrtka }]), "KN004", "nema prometa");
  });
});

describe("blagajna", () => {
  const nalog = (iznos: number, datum = "2026-03-10", konto = "7510") => izdajNalog(k, osoba, { vrsta: iznos > 0 ? "uplatnica" : "isplatnica", datum, osoba: "Ivo", svrha: "Proba", dijelovi: [{ konto, iznos }] });

  test("svaka vrsta ima svoj niz brojeva, a izvještaj saldo", async () => {
    expect([(await nalog(10_000)).broj, (await nalog(-2_000)).broj, (await nalog(45_000, "2026-03-11")).broj]).toEqual([1, 1, 2]);
    const b = await pregledajBlagajnu(k, { od: "2026-03-11", do: "2026-03-31" });
    expect(b).toMatchObject({ pocetni: 8_000, zavrsni: 53_000, redovi: [{ uplata: 45_000, isplata: 0, saldo: 53_000, nalog: { vrsta: "uplatnica", broj: 2, storniran: false } }] });
    expect(b.upozorenja).toEqual([expect.stringContaining("maksimuma (500,00): 11.03.2026")]);
  });

  test("ne može se isplatiti novac kojeg nema, ni unatrag", async () => {
    await nalog(10_000, "2026-03-10");
    await nalog(-8_000, "2026-03-20");
    await krsi(nalog(-3_000, "2026-03-15"), "KN004", "najviše 20,00");
    await krsi(nalog(-100, "2026-03-01"), "KN004", "najviše 0,00");
    const { id } = await nalog(1_000, "2026-03-21");
    await stornirajNalog(k, osoba, id, "2026-03-21", "Pogreška");
    expect((await k.nalog(id))!.storniran).toBe(true);
    expect(await saldo("1020")).toBe(2_000);
    const prvi = (await pregledajBlagajnu(k, GODINA)).redovi[0]!.nalog!;
    await krsi(stornirajNalog(k, osoba, prvi.id, "2026-03-22", "x"), "KN004");
    await krsi(nalog(100, "2026-03-22", "1020"), "KN004", "Protukonto");
  });
});
