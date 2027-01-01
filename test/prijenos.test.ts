import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { SqliteUred } from "../src/sqlite/ured.ts";
import { procitajIpos, type IposGodina, type IposPodaci } from "../src/uvoz/programi/ipos/izvor.ts";
import { Nx1Greska, procitajTablicu, type Zapis } from "../src/uvoz/nexusdb.ts";
import { uvezi, type PlanUvoza } from "../src/uvoz/prijenos.ts";
import { PROGRAMI } from "../src/uvoz/programi/index.ts";
import { pripremiUvoz } from "../src/uvoz/programi/ipos/uvoz.ts";
import { okolina } from "./postgres.ts";

let mapa: string;
beforeEach(() => { mapa = mkdtempSync(join(tmpdir(), "ipos-")); });
afterEach(() => rmSync(mapa, { recursive: true }));

function nx1(polja: [naziv: string, tip: "Int32" | "Double" | "Date" | "ShortString", opis?: string][], redovi: (string | number | null)[][]): Buffer {
  const BLOK = 4096, VELICINA = { Int32: 4, Double: 8, Date: 4, ShortString: 21 };
  const tekst = (s: string) => Buffer.concat([Buffer.from([6, s.length]), Buffer.from(s, "latin1")]);
  const prazno = Buffer.from([0x12, 0, 0, 0, 0]);
  const pomaci: number[] = [];
  let pomak = 0;
  const rjecnik = Buffer.concat([Buffer.from("DICT\0\0\0\0FieldsDescriptor"), ...polja.flatMap(([naziv, tip, opis]) => {
    pomaci.push(pomak);
    const dio = [tekst(naziv), opis ? tekst(opis) : prazno, tekst(`nxt${tip}`), Buffer.from([2, tip === "ShortString" ? 20 : 0]), prazno,
      Buffer.from([2, 3, 3, pomak & 255, pomak >> 8, 2, VELICINA[tip]])];
    pomak += VELICINA[tip];
    return dio;
  }), Buffer.from("\x11IndicesDescriptor")]);
  const d = Buffer.alloc(3 * BLOK);
  d.write("NX!2");
  d.writeUInt32LE(BLOK - 4, 0x14);
  d.write("NXSH", BLOK);
  d.writeUInt32LE(0xffffffff, BLOK + 16);
  d.write("DICT", BLOK + 20);
  d.writeUInt32LE(rjecnik.length, BLOK + 24);
  rjecnik.copy(d, BLOK + 32);

  const na4 = (n: number) => Math.ceil(n / 4) * 4;
  const korak = na4(na4(pomak) + Math.ceil(polja.length / 8));
  let mjesta = Math.floor((BLOK - 36) / korak);
  while (32 + Math.ceil(mjesta / 8) + mjesta * korak > BLOK - 4) mjesta--;
  const b = d.subarray(2 * BLOK);
  b.write("NXDH");
  b.writeUInt16LE(redovi.length, 30);
  redovi.forEach((red, i) => {
    const mjesto = 2 * i + 1;
    b[32 + (mjesto >> 3)]! |= 1 << (mjesto & 7);
    const od = BLOK - 4 - (mjesta - mjesto) * korak;
    red.forEach((v, j) => {
      const p = od + pomaci[j]!;
      if (v === null) b[od + na4(pomak) + (j >> 3)]! |= 1 << (j & 7);
      else if (polja[j]![1] === "Double") b.writeDoubleLE(v as number, p);
      else if (polja[j]![1] === "ShortString") { b[p] = (v as string).length; b.write(v as string, p + 1, "latin1"); }
      else b.writeInt32LE(v as number, p);
    });
  });
  return d;
}

describe("čitač .nx1", () => {
  const POLJA = [["Knjizenje", "Int32"], ["Datum", "Date", "Datum dokumenta"], ["Iznos", "Double"], ["Opis", "ShortString"]] as const;
  const upisi = (naziv: string, d: Buffer) => { const p = join(mapa, naziv); writeFileSync(p, d); return p; };

  test("čita vrste polja, prazna polja i naša slova, a obrisana mjesta preskače", () => {
    const p = upisi("a.nx1", nx1(POLJA.map((x) => [...x]) as any, [[1, 738521, -12.5, "Ra\xe8un \x8a"], [2, null, null, null]]));
    expect(procitajTablicu(p)).toEqual([
      { Knjizenje: 1, Datum: "2023-01-01", Iznos: -12.5, Opis: "Račun Š" },
      { Knjizenje: 2, Datum: null, Iznos: null, Opis: null },
    ]);
  });

  test("prazna tablica nema zapisa", () => {
    expect(procitajTablicu(upisi("a.nx1", nx1([["A", "Int32"]], [])))).toEqual([]);
  });

  test("odbija lozinke, tuđe i oštećene datoteke umjesto da vrati pogrešne podatke", () => {
    const d = nx1([["A", "Int32"]], [[1]]);
    expect(() => procitajTablicu(upisi("korisnici.nx1", d))).toThrow(Nx1Greska);
    expect(() => procitajTablicu(upisi("a.nx1", Buffer.from("nije baza")))).toThrow(Nx1Greska);
    expect(() => procitajTablicu(upisi("a.nx1", d.subarray(0, 4100)))).toThrow(Nx1Greska);
    d.writeUInt16LE(5, 2 * 4096 + 30);
    expect(() => procitajTablicu(upisi("a.nx1", d))).toThrow(/raspored/);
  });

  test("kad više rasporeda odgovara zapisima, ne pogađa", () => {
    const polja = Array.from({ length: 26 }, (_, i) => [`T${i}`, "ShortString"]) as any;
    expect(() => procitajTablicu(upisi("a.nx1", nx1(polja, [polja.map(() => "")])))).toThrow(/jednoznačan/);
  });

  test("nalazi godine tvrtke i kad se velika i mala slova razlikuju", () => {
    const prazna = nx1([["A", "Int32"]], []);
    for (const [m, t] of [["SKUPNE", ["konta", "Partneri", "vri_sif"]], ["PARTNER7/godina2024", ["DneGK", "stavgk", "dnekup", "temkup", "zatkup", "dnedob", "temdob", "zatdob"]]] as const) {
      mkdirSync(join(mapa, m), { recursive: true });
      for (const x of t) writeFileSync(join(mapa, m, `${x}.nx1`), prazna);
    }
    expect(procitajIpos(mapa, "partner7").godine.map((g) => g.godina)).toEqual([2024]);
    expect(() => procitajIpos(mapa, "partner8")).toThrow(/partner8/);
  });
});

const glava = (Knjizenje: number, Dokument: number, Broj: number, Datum: string, OpisKnj = ""): Zapis => ({ Knjizenje, Dokument, Broj, Datum, OpisKnj });
const stavka = (Knjizenje: number, Konto: string, iznos: number, vise: Zapis = {}): Zapis =>
  ({ Knjizenje, Konto, Duguje: iznos > 0 ? iznos : 0, Potrazuje: iznos < 0 ? -iznos : 0, ...vise });
const dok = (Knjizenje: number, Dokument: number, Godina: number, Broj: number, Datum: string, Partner: number, Iznos: number, vise: Zapis = {}): Zapis =>
  ({ Knjizenje, Dokument, Godina, Broj, Datum, Partner, Iznos, ...vise });
const T1 = { DokumTem: 53, BrojTemeljnice: 1 };
const prazni = () => ({ dokumenti: [], stavke: [], zatvaranja: [] });

function primjer(): IposPodaci {
  const g2024: IposGodina = {
    godina: 2024,
    temeljnice: [glava(1, 1, 1, "2024-01-01"), glava(2, 53, 1, "2024-01-31"), glava(3, 11, 1, "2024-02-10", "Izvod 1")],
    stavke: [
      stavka(1, "1000", 1000), stavka(1, "2200", -100), stavka(1, "9000", -900),
      stavka(2, "4000", 120), stavka(2, "2200", -120),
      stavka(3, "2200", 130, { Kd_tip: 2, Kd_partner: 8 }), stavka(3, "1000", -130),
    ],
    kupci: prazni(),
    dobavljaci: {
      dokumenti: [
        dok(1, 1, 2023, 9, "2023-12-15", 8, 100, { BrojOdDob: "STARI", DatumDosp: "2024-01-15" }),
        dok(2, 1, 2024, 1, "2024-01-10", 8, 50, { BrojOdDob: "A", DokumTem: 53, BrojTemeljnice: 1 }),
        dok(3, 1, 2024, 2, "2024-01-12", 9, 70, { BrojOdDob: "B", DatumDosp: "2024-02-12", DokumTem: 53, BrojTemeljnice: 4 }),
        dok(4, 3, 2024, 1, "2024-02-10", 8, 130, { NacinPlacanja: 11, BrojIzvoda: 1, DokumTem: 54, BrojTemeljnice: 1 }),
      ],
      stavke: [stavka(2, "2200", -50, T1), stavka(2, "4000", 50, T1), stavka(3, "2200", -70, T1), stavka(3, "4000", 70, T1)],
      zatvaranja: [{ KnjizenjePl: 4, KnjizenjeRn: 1, Iznos: 100 }, { KnjizenjePl: 4, KnjizenjeRn: 2, Iznos: 30 }],
    },
  };
  const g2025: IposGodina = {
    godina: 2025,
    temeljnice: [glava(1, 1, 1, "2025-01-01"), glava(2, 11, 1, "2025-01-20")],
    stavke: [
      stavka(1, "1000", 870), stavka(1, "2200", -90), stavka(1, "4000", 120), stavka(1, "9000", -900),
      stavka(2, "2200", 70, { Kd_tip: 2, Kd_partner: 9 }), stavka(2, "1000", -70),
    ],
    kupci: prazni(),
    dobavljaci: {
      dokumenti: [
        dok(1, 1, 2024, 1, "2024-01-10", 8, 20, { BrojOdDob: "A" }),
        dok(2, 1, 2024, 2, "2024-01-12", 9, 70, { BrojOdDob: "B" }),
        dok(3, 3, 2025, 1, "2025-01-20", 9, 70, { NacinPlacanja: 11, BrojIzvoda: 1 }),
      ],
      stavke: [], zatvaranja: [{ KnjizenjePl: 3, KnjizenjeRn: 2, Iznos: 70 }],
    },
  };
  return {
    konta: ["1000", "2200", "4000", "9000"].map((Konto) => ({ Konto, Naziv: `Konto ${Konto}`, Sintetika_analitika: "A" })).concat({ Konto: "22", Naziv: "Skupina", Sintetika_analitika: "S" }),
    partneri: [{ Sifra: 7, Naziv: "Tuđi" }, { Sifra: 8, Naziv: "Osmi", OIB: "12345678901" }, { Sifra: 9, Naziv: "Deveti", OIB: "123", VAT: "SI123" }],
    vrste: new Map([[1, "Početno stanje"], [11, "Izvod"], [53, "Ulazni računi"]]),
    godine: [g2024, g2025],
  };
}

describe("uvoz iz iPOS-a", () => {
  async function uvoz(p: IposPodaci) {
    const plan = pripremiUvoz(p);
    const ured = new SqliteUred(join(mapa, "aldo"));
    try {
      const osoba = await ured.dodajKorisnika("Računovođa", "osoba");
      const tvrtka = await ured.dodajTvrtku({ naziv: "Primjer d.o.o." });
      await ured.dajPristup(osoba, tvrtka);
      const k = await ured.knjige(osoba, tvrtka);
      const razlike = await uvezi(k, plan, osoba);
      const otvoreno = async (dan: string) => (await k.otvoreneStavke(dan)).map((s) => [s.partner, s.veza, s.saldo, s.datumRacuna, s.dospijece]);
      return { plan, razlike, dnevnik: await k.dnevnik({ od: "2000-01-01", do: "2099-12-31" }), o2024: await otvoreno("2024-12-31"), o2025: await otvoreno("2025-12-31") };
    } finally {
      await ured.zatvori();
    }
  }

  test("spaja godine u jedan niz i zadržava otvorene račune", async () => {
    const r = await uvoz(primjer());
    expect(r.razlike).toEqual([]);
    expect(r.plan.temeljnice.map((x) => [x.datum, x.broj, x.opis])).toEqual([
      ["2024-01-01", "1-1/2024", "Početno stanje 1/2024"], ["2024-01-31", "53-1/2024", "Ulazni računi 1/2024"],
      ["2024-02-10", "11-1/2024", "Izvod 1"], ["2025-01-20", "11-1/2025", "Izvod 1/2025"],
    ]);
    expect(r.o2024).toEqual([["Osmi", "A", -2000, "2024-01-10", null], ["Deveti", "B", -7000, "2024-01-12", "2024-02-12"]]);
    expect(r.o2025).toEqual([["Osmi", "A", -2000, "2024-01-10", null]]);
  });

  test("prenosi samo analitička konta i partnere tvrtke, a neispravan OIB prijavljuje", () => {
    const plan = pripremiUvoz(primjer());
    expect(plan.konta.map((k) => k.broj)).toEqual(["1000", "2200", "4000", "9000"]);
    expect(plan.partneri).toEqual([
      { oznaka: "8", naziv: "Osmi", oib: "12345678901", straniPorezniBroj: undefined },
      { oznaka: "9", naziv: "Deveti", oib: undefined, straniPorezniBroj: "SI123" },
    ]);
    expect(plan.napomene.join()).toContain("Partner 9: OIB");
  });

  test("odbija godine kojima se početno i završno stanje ne slažu", () => {
    const p = primjer();
    p.godine[1]!.stavke[0]!.Duguje = 871;
    expect(() => pripremiUvoz(p)).toThrow(/Početno stanje 2025.*1000/);
  });

  test("bez početnog stanja nove godine nastavlja od završnog", async () => {
    const p = primjer(), g = p.godine[1]!;
    g.temeljnice.shift();
    g.stavke = g.stavke.filter((s) => s.Knjizenje !== 1);
    const r = await uvoz(p);
    expect(r.razlike).toEqual([]);
    expect(r.plan.napomene.join()).toContain("nema početno stanje");
  });

  test("ako se računi ne slažu s glavnom knjigom, ostaje zbroj i to se kaže", async () => {
    const p = primjer();
    p.godine[0]!.dobavljaci.stavke[0]!.Potrazuje = 49;
    p.godine[0]!.dobavljaci.dokumenti[1]!.Iznos = 49;
    const r = await uvoz(p);
    expect(r.razlike).toEqual([]);
    expect(r.dnevnik.filter((s) => s.isprava === "Ulazni računi 1/2024" && s.konto === "2200").map((s) => s.potrazuje)).toEqual([12000]);
    expect(r.plan.napomene.join()).toContain("Dobavljači 2024.: 2 dokumenata nije povezano s glavnom knjigom");
  });

  test("iznose s više decimala zaokružuje tako da temeljnica ostane u ravnoteži", async () => {
    const p = primjer(), g = p.godine[0]!;
    p.godine = [g];
    g.temeljnice.push(glava(4, 2, 1, "2024-03-01"));
    g.stavke.push(stavka(4, "4000", 10 / 3), stavka(4, "4000", 10 / 3), stavka(4, "4000", 10 / 3), stavka(4, "1000", -10));
    const r = await uvoz(p);
    expect(r.razlike).toEqual([]);
    expect(r.plan.napomene.join()).toContain("Zaokruženi");
  });

  test("odbija temeljnicu koja ni u iPOS-u nije u ravnoteži", () => {
    const p = primjer();
    p.godine[1]!.stavke.at(-1)!.Potrazuje = 60;
    expect(() => pripremiUvoz(p)).toThrow(/nije u ravnoteži/);
  });

  test("prijavljuje knjige koje se nakon upisa razlikuju od iPOS-a", async () => {
    const plan = pripremiUvoz(primjer());
    plan.temeljnice.pop();
    const ured = new SqliteUred(join(mapa, "aldo"));
    try {
      const osoba = await ured.dodajKorisnika("Računovođa", "osoba");
      const tvrtka = await ured.dodajTvrtku({ naziv: "Primjer d.o.o." });
      await ured.dajPristup(osoba, tvrtka);
      const razlike = await uvezi(await ured.knjige(osoba, tvrtka), plan, osoba);
      expect(razlike.join()).toMatch(/Konto 2200 na dan 31\.12\.2025.*Račun B partnera 9/);
    } finally {
      await ured.zatvori();
    }
  });
});

describe("prijenos iz tablica", () => {
  const OPIS = {
    program: "Stari program",
    tablice: [
      { datoteka: "konta.csv", vrsta: "konta", stupci: { broj: "Konto", naziv: "Naziv" } },
      { datoteka: "partneri.csv", vrsta: "partneri", stupci: { oznaka: "Šifra", naziv: "Naziv", oib: "OIB" } },
      { datoteka: "dnevnik.csv", vrsta: "temeljnice", stupci: { datum: "Datum", izvorniBroj: "Nalog", konto: "Konto", duguje: "Duguje", potrazuje: "Potražuje", opis: "Opis", partner: "Partner", veza: "Račun" }, preskoci: [{ stupac: "Konto", je: "prazno" }] },
      { datoteka: "bilanca.csv", vrsta: "salda", naDan: "2025-12-31", stupci: { konto: "Konto", saldo: "Saldo" } },
    ],
  };
  const DATOTEKE: Record<string, string> = {
    "konta.csv": "Konto;Naziv\n1000;Žiro račun\n1200;Kupci\n7500;Prihodi\n",
    "partneri.csv": "Šifra;Naziv;OIB\nK1;Kupac d.o.o.;12345678903\nK2;Drugi d.o.o.;12345678901\n",
    "dnevnik.csv": "Datum;Nalog;Konto;Duguje;Potražuje;Opis;Partner;Račun\n05.02.2025;2;1000;400,00;;Uplata;;\n05.02.2025;2;1200;;400,00;Uplata;K1;7-1-1\n10.01.2025;1;1200;1.000,00;;Račun;K1;7-1-1\n10.01.2025;1;7500;;1.000,00;Račun;;\n;;;1.400,00;1.400,00;Ukupno;;\n",
    "bilanca.csv": "Konto;Saldo\n1000;400,00\n1200;600,00\n7500;-1.000,00\n",
  };
  const pripremi = (izmjene: Record<string, string> = {}, opis: object = OPIS) => {
    for (const [f, t] of Object.entries({ ...DATOTEKE, "uvoz.json": JSON.stringify(opis), ...izmjene })) writeFileSync(join(mapa, f), t);
    return PROGRAMI.tablice!.pripremi(mapa, "", "") as Promise<PlanUvoza>;
  };

  test("čita glavnu knjigu, konta, partnere i salda", async () => {
    const plan = await pripremi();
    expect(plan.temeljnice.map((x) => [x.datum, x.broj, x.stavke.length])).toEqual([["2025-01-10", "1", 2], ["2025-02-05", "2", 2]]);
    expect(plan.partneri.map((p) => [p.oznaka, p.oib])).toEqual([["K1", "12345678903"], ["K2", undefined]]);
    expect(plan.napomene).toEqual(["Partner K2: OIB nije ispravan i nije prenesen.", "dnevnik.csv: preskočeno je 1 od 5 redaka."]);
  });

  test("uzima datum dokumenta kad ga tablica ima i kad je jedan za cijelu temeljnicu", async () => {
    const [zaglavlje, ...redci] = DATOTEKE["dnevnik.csv"]!.trimEnd().split("\n"), dokument = ["03.02.2025", "04.02.2025", "", "07.01.2025", ""];
    const [konta, partneri, dnevnik, bilanca] = OPIS.tablice;
    const plan = await pripremi({ "dnevnik.csv": [`${zaglavlje};Dokument`, ...redci.map((r, i) => `${r};${dokument[i]}`)].join("\n") }, { ...OPIS, tablice: [konta, partneri, { ...dnevnik, stupci: { ...dnevnik!.stupci, datumDokumenta: "Dokument" } }, bilanca] });
    expect(plan.temeljnice.map((x) => [x.datum, x.datumDokumenta])).toEqual([["2025-01-10", "2025-01-07"], ["2025-02-05", undefined]]);
  });

  test("ne prenosi ništa kad redak nije ispravan, kad nema salda ili kad datoteka nije u mapi", async () => {
    await expect(pripremi({ "dnevnik.csv": DATOTEKE["dnevnik.csv"]!.replace("05.02.2025", "31.02.2025") })).rejects.toThrow(/dnevnik.csv, redak 2: Datum/);
    await expect(pripremi({}, { ...OPIS, tablice: OPIS.tablice.slice(0, 3) })).rejects.toThrow(/Nema tablice sa saldima/);
    await expect(pripremi({}, { ...OPIS, tablice: [{ ...OPIS.tablice[0], datoteka: "../konta.csv" }] })).rejects.toThrow(/iz iste mape/);
  });

  test("naredba dodaje tvrtku samo kad se salda slažu", async () => {
    const podaci = join(mapa, "podaci"), tvrtke = async () => {
      const u = new SqliteUred(podaci);
      try { return (await u.sveTvrtke()).map((t) => t.naziv); } finally { await u.zatvori(); }
    };
    const u = new SqliteUred(podaci);
    await u.dodajKorisnika("Ana", "osoba", { korisnickoIme: "ana", lozinka: "sazetak", administrator: true });
    await u.zatvori();
    const naredba = () => execFileSync(process.execPath, ["src/uvoz/cli.ts", "--program", "tablice", "--mapa", mapa, "--naziv", "Prenesena d.o.o.", "--korisnik", "ana"], { env: { ...process.env, ALDO_PODACI: podaci, ...okolina(podaci) }, encoding: "utf8", stdio: "pipe" });
    await pripremi({ "bilanca.csv": DATOTEKE["bilanca.csv"]!.replace("600,00", "601,00") });
    expect(naredba).toThrow(/Konto 1200 na dan 31\.12\.2025[\s\S]*ništa nije spremljeno/);
    expect(await tvrtke()).toEqual([]);
    await pripremi();
    expect(naredba()).toContain("Prijenos se slaže sa starim programom");
    expect(await tvrtke()).toEqual(["Prenesena d.o.o."]);
  });
});
